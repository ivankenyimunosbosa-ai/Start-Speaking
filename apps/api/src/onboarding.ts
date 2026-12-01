import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Identity, OnboardingUpdate } from '@start/types';
import { requireCompany, requirePlatformAdmin } from './access';
import { config } from './config';
import { Database } from './database';
import { assertSeat } from './company-seats';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class Onboarding {
  constructor(@Inject(Database) private readonly db: Database) {}

  async read(userId: string) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: {
      name: true, timezone: true, onboardingStep: true, profile: true, schedule: true,
      memberships: { where: { company: { active: true } }, select: {
        companyId: true, alias: true, rankingOptIn: true, company: { select: { name: true } },
        team: { select: { name: true } },
      } },
      companyRequests: { orderBy: { createdAt: 'desc' }, take: 1, select: { name: true, status: true } },
    } });
    return user;
  }

  async update(userId: string, input: OnboardingUpdate) {
    await this.db.$transaction(async (db) => {
      if (input.step === 1 && input.data) {
        const { name, ...profile } = input.data;
        await db.user.update({ where: { id: userId }, data: { name } });
        await db.employeeProfile.upsert({ where: { userId }, update: profile,
          create: { userId, technicalInterests: [], everydayInterests: [], goals: [], ...profile } });
      }
      if (input.step === 2 && input.data) await this.updateCompany(db, userId, input.data);
      if (input.step === 3 && input.data) {
        const interests = input.data;
        await db.employeeProfile.upsert({ where: { userId }, update: interests, create: { userId, ...interests } });
      }
      if (input.step === 4 && input.data) {
        const data = { ...input.data, days: [...new Set(input.data.days)], slots: [...new Set(input.data.slots)] };
        await db.schedule.upsert({ where: { userId }, update: data, create: { userId, ...data } });
        await db.user.update({ where: { id: userId }, data: { timezone: data.timezone } });
      }
      await db.user.updateMany({
        where: { id: userId, onboardingStep: input.step }, data: { onboardingStep: input.step + 1 },
      });
    });
    return this.read(userId);
  }

  private async updateCompany(db: Prisma.TransactionClient, userId: string, data: NonNullable<Extract<OnboardingUpdate, { step: 2 }>['data']>) {
    let companyId = data.companyId;
    if (data.inviteToken) {
      const invite = await db.invite.findUnique({ where: { tokenHash: hash(data.inviteToken) }, include: { company: true } });
      const now = new Date();
      if (!invite?.company.active || invite.consumedAt || invite.expiresAt <= now) throw new NotFoundException();
      const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
      if (invite.email && (invite.email !== user.email || !user.emailVerifiedAt)) throw new ForbiddenException();
      if (invite.roles.includes('EMPLOYEE')) await assertSeat(db, invite.companyId, userId);
      const claimed = await db.invite.updateMany({
        where: { id: invite.id, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now },
      });
      if (!claimed.count) throw new ConflictException();
      const current = await db.membership.findUnique({ where: { userId_companyId: { userId, companyId: invite.companyId } } });
      const roles = [...new Set([...(current?.roles ?? []), ...invite.roles])];
      await db.membership.upsert({
        where: { userId_companyId: { userId, companyId: invite.companyId } },
        update: { roles, teamId: invite.teamId ?? current?.teamId },
        create: { userId, companyId: invite.companyId, teamId: invite.teamId, roles },
      });
      companyId = invite.companyId;
    }
    if (companyId) {
      const updated = await db.membership.updateMany({
        where: { userId, companyId, company: { active: true } },
        data: { alias: data.alias ?? null, rankingOptIn: data.rankingOptIn },
      });
      if (!updated.count) throw new ForbiddenException();
    }
    if (data.companyName) {
      await db.$executeRaw`
        INSERT INTO "CompanyRequest" ("id", "userId", "name")
        VALUES (${randomUUID()}::uuid, ${userId}::uuid, ${data.companyName})
        ON CONFLICT ("userId") WHERE "status" = 'PENDING' DO NOTHING
      `;
    }
  }

  async issueInvite(identity: Identity, companyId: string, input: { email?: string; teamId?: string }) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);
    await this.db.$transaction(async (db) => {
      if (input.teamId && !await db.team.findUnique({ where: { id_companyId: { id: input.teamId, companyId } } })) {
        throw new NotFoundException();
      }
      await db.invite.create({ data: { companyId, ...input, expiresAt, tokenHash: hash(token), roles: ['EMPLOYEE'] } });
      await db.auditLog.create({ data: { actorId: identity.id, companyId, action: 'INVITE_CREATED' } });
    });
    const url = new URL('/invitacion', config.PUBLIC_WEB_URL);
    url.hash = token;
    return { url: url.toString(), expiresAt };
  }

  requests(identity: Identity) {
    requirePlatformAdmin(identity);
    return this.db.companyRequest.findMany({ orderBy: { createdAt: 'asc' }, where: { status: 'PENDING' }, take: 100 });
  }

  async review(identity: Identity, requestId: string, decision: 'APPROVED' | 'REJECTED') {
    requirePlatformAdmin(identity);
    return this.db.$transaction(async (db) => {
      const request = await db.companyRequest.findUnique({ where: { id: requestId } });
      if (!request) throw new NotFoundException();
      const change = await db.companyRequest.updateMany({
        where: { id: requestId, status: 'PENDING' }, data: { status: decision, reviewedAt: new Date() },
      });
      if (!change.count) throw new ConflictException();
      let companyId: string | undefined;
      if (decision === 'APPROVED') {
        const company = await db.company.create({ data: { name: request.name, domains: [] } });
        companyId = company.id;
        await db.membership.create({ data: { userId: request.userId, companyId, roles: ['EMPLOYEE'] } });
      }
      await db.auditLog.create({ data: { actorId: identity.id, companyId, action: 'COMPANY_REQUEST_' + decision, targetId: requestId } });
      return { status: decision };
    });
  }
}
