import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Headers,
  HttpCode, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Auth } from './auth';
import { config } from './config';
import { Database } from './database';

export async function eraseAccount(db: Prisma.TransactionClient, id: string) {
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(73114019)`;
  const account = await db.user.findFirst({ where: { id, superAdmin: false }, select: { email: true } });
  if (!account) throw new NotFoundException();
  await db.invite.deleteMany({ where: { email: account.email } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: id }, { targetId: id }] } });
  await db.$executeRaw`
    UPDATE "LeaderboardSnapshot" AS snapshot
    SET placements = COALESCE((
      SELECT jsonb_agg(entry)
      FROM jsonb_array_elements(snapshot.placements) AS entry
      WHERE entry->>'userId' <> ${id}
    ), '[]'::jsonb)
    WHERE snapshot.placements @> jsonb_build_array(jsonb_build_object('userId', ${id}::text))
  `;
  await db.user.delete({ where: { id } });
}

@Injectable()
export class Accounts {
  constructor(@Inject(Database) private readonly db: Database) {}

  async export(id: string) {
    const cutoff = new Date(Date.now() - config.TRANSCRIPT_RETENTION_DAYS * 86_400_000);
    const account = await this.db.user.findUniqueOrThrow({ where: { id }, select: {
      id: true, name: true, email: true, locale: true, timezone: true, createdAt: true, emailVerifiedAt: true, profile: true, schedule: true,
      memberships: { select: { roles: true, alias: true, rankingOptIn: true, company: { select: { name: true } }, team: { select: { name: true } } } },
      companyRequests: true,
      conversations: { select: {
        id: true, mode: true, topic: true, origin: true, status: true, startedAt: true, consentedAt: true, endedAt: true, effectiveSeconds: true,
        turns: { where: { createdAt: { gte: cutoff } }, select: { role: true, text: true, language: true, createdAt: true } },
        feedback: { select: { details: true, createdAt: true } },
      } },
      terms: { include: { term: { select: { word: true, translation: true } } } },
      newsInteractions: { select: { kind: true, createdAt: true, article: { select: { url: true } } } },
      quizzes: { include: { attempt: { include: { answers: true } }, questions: { select: { id: true, kind: true, prompt: true, options: true } } } },
      activity: { select: { kind: true, quantity: true, occurredAt: true } },
      notifications: { select: { kind: true, state: true, sentAt: true, openedAt: true, convertedAt: true } },
    } });
    return { exportedAt: new Date().toISOString(), ...account,
      conversations: account.conversations.map(({ feedback, ...session }) => ({
        ...session, feedback: feedback && feedback.createdAt >= cutoff ? feedback.details : null,
      })),
    };
  }

  erase(id: string) {
    return this.db.$transaction((db) => eraseAccount(db, id));
  }
}

@Controller('account')
export class AccountRoutes {
  constructor(@Inject(Accounts) private readonly accounts: Accounts, @Inject(Auth) private readonly auth: Auth) {}

  @Get('export')
  async export(@Headers('authorization') access?: string) {
    return this.accounts.export((await this.auth.identity(access)).id);
  }

  @Delete()
  @HttpCode(204)
  async erase(@Body() body: unknown, @Headers('authorization') access?: string) {
    if (!z.object({ confirmation: z.literal('DELETE') }).safeParse(body).success) throw new BadRequestException();
    const identity = await this.auth.identity(access);
    if (identity.superAdmin) throw new ForbiddenException();
    await this.accounts.erase(identity.id);
  }
}
