import { createHash, randomBytes } from 'node:crypto';
import { ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { User } from '@prisma/client';
import type { Identity } from '@start/types';
import * as argon2 from 'argon2';
import { jwtVerify, SignJWT } from 'jose';
import nodemailer from 'nodemailer';
import { authenticator } from 'otplib';
import { config } from './config';
import { Database } from './database';
import { assertSeat } from './company-seats';

const issuer = 'start-speaking-api';
const audience = 'start-speaking-clients';
const key = new TextEncoder().encode(config.JWT_SECRET);
const minutes = 60_000;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const opaque = () => randomBytes(32).toString('hex');

@Injectable()
export class Auth {
  private readonly dummyPassword = argon2.hash(opaque());

  constructor(@Inject(Database) private readonly db: Database) {}

  async register(email: string, name: string, password: string) {
    const passwordHash = await argon2.hash(password);
    try {
      await this.db.user.create({ data: { email, name, passwordHash } });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
        throw new ConflictException();
      }
      throw error;
    }
  }

  private async secondFactor(user: User, code?: string) {
    if (!user.superAdmin) return;
    if (!code || !user.totpSecret) throw new UnauthorizedException();
    const step = BigInt(Math.floor(Date.now() / 30_000));
    if (authenticator.generate(user.totpSecret) !== code) throw new UnauthorizedException();
    const { count } = await this.db.user.updateMany({
      where: { id: user.id, OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }] },
      data: { lastTotpStep: step },
    });
    if (!count) throw new UnauthorizedException();
  }

  async login(email: string, password: string, totp?: string) {
    const user = await this.db.user.findUnique({ where: { email } });
    const valid = await argon2.verify(user?.passwordHash ?? await this.dummyPassword, password);
    if (!user || user.disabled || !user.passwordHash || !valid) throw new UnauthorizedException();
    await this.secondFactor(user, totp);
    return this.newSession(user.id);
  }

  async requestMagic(email: string) {
    if (!config.SMTP_URL || !config.SMTP_FROM) return;
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user || user.disabled) return;
    const token = opaque();
    await this.db.magicLink.create({ data: {
      tokenHash: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 15 * minutes),
    } });
    const url = new URL('/acceso', config.PUBLIC_WEB_URL);
    url.hash = token;
    await nodemailer.createTransport(config.SMTP_URL).sendMail({
      from: config.SMTP_FROM, to: email, subject: 'Tu enlace de acceso',
      text: `Abre este enlace para iniciar sesión. Caduca en 15 minutos.\n${url}`,
    });
  }

  async verifyMagic(token: string, totp?: string) {
    const tokenHash = digest(token);
    const link = await this.db.magicLink.findUnique({ where: { tokenHash }, include: { user: true } });
    if (!link || link.user.disabled || link.usedAt || link.expiresAt <= new Date()) {
      throw new UnauthorizedException();
    }
    await this.secondFactor(link.user, totp);
    await this.db.$transaction(async (db) => {
      const now = new Date();
      const { count } = await db.magicLink.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!count) throw new UnauthorizedException();
      const verified = await db.user.updateMany({
        where: { id: link.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now, ...(link.user.superAdmin ? {} : { passwordHash: null }) },
      });
      if (verified.count && !link.user.superAdmin) {
        await db.authSession.updateMany({ where: { userId: link.userId, revokedAt: null }, data: { revokedAt: now } });
        const domain = link.user.email.split('@').at(-1);
        if (!domain) return;
        const companies = await db.company.findMany({ where: { active: true, domains: { has: domain } }, take: 2 });
        if (companies.length !== 1) return;
        const companyId = companies[0].id;
        try { await assertSeat(db, companyId, link.userId); }
        catch (error) {
          if (error instanceof ConflictException) return;
          throw error;
        }
        await db.membership.upsert({
          where: { userId_companyId: { userId: link.userId, companyId } }, update: {},
          create: { userId: link.userId, companyId, roles: ['EMPLOYEE'] },
        });
      }
    });
    return this.newSession(link.user.id);
  }

  private async newSession(userId: string) {
    const refreshToken = opaque();
    const session = await this.db.authSession.create({ data: {
      userId, refreshHash: digest(refreshToken), expiresAt: new Date(Date.now() + 30 * 24 * 60 * minutes),
    } });
    return this.tokens(session.id, userId, refreshToken);
  }

  private async tokens(sessionId: string, userId: string, refreshToken: string) {
    const accessToken = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' }).setIssuer(issuer).setAudience(audience)
      .setSubject(userId).setIssuedAt().setExpirationTime('10m').sign(key);
    return { accessToken, refreshToken };
  }

  async refresh(oldToken: string) {
    const refreshHash = digest(oldToken);
    const session = await this.db.authSession.findUnique({ where: { refreshHash }, include: { user: true } });
    if (!session || session.user.disabled) throw new UnauthorizedException();
    const refreshToken = opaque();
    const { count } = await this.db.authSession.updateMany({
      where: { id: session.id, refreshHash, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { refreshHash: digest(refreshToken) },
    });
    if (!count) throw new UnauthorizedException();
    return this.tokens(session.id, session.userId, refreshToken);
  }

  async logout(token: string) {
    await this.db.authSession.updateMany({
      where: { refreshHash: digest(token), revokedAt: null }, data: { revokedAt: new Date() },
    });
  }

  async identity(authorization?: string): Promise<Identity> {
    if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException();
    const payload = await jwtVerify(authorization.slice(7), key, {
      issuer, audience, algorithms: ['HS256'],
    }).then(({ payload }) => payload).catch(() => { throw new UnauthorizedException(); });
    if (typeof payload.sid !== 'string' || typeof payload.sub !== 'string') throw new UnauthorizedException();
    const session = await this.db.authSession.findFirst({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: { include: { memberships: { where: { company: { active: true } } } } } },
    });
    if (!session || session.user.disabled) throw new UnauthorizedException();
    const { id, name, superAdmin, memberships } = session.user;
    return { id, name, superAdmin, memberships: memberships.map(({ companyId, roles }) => ({ companyId, roles })) };
  }
}
