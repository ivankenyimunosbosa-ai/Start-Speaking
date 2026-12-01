import { BadRequestException, Controller, Get, Headers, Inject, Injectable, NotFoundException, Query } from '@nestjs/common';
import type { Company, Prisma } from '@prisma/client';
import { rankQuery, type Identity, type RankQuery, type RankingView } from '@start/types';
import { Auth } from './auth';
import { currentStreak, localDate, rankingPeriod } from './calendar';
import { Database } from './database';

type Placement = { userId: string; position: number; alias: string; points: number };
@Injectable()
export class Rankings {
  constructor(@Inject(Database) private readonly db: Database) {}

  private async compute(company: Company, period: 'WEEK' | 'MONTH', start: Date, end: Date, teamId?: string, save = false,
    transaction?: Prisma.TransactionClient): Promise<Placement[]> {
    if (save && !transaction) return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(73114019)`;
      return this.compute(company, period, start, end, teamId, true, db);
    });
    const db = transaction ?? this.db;
    const range = { gte: start, lt: end };
    const [members, totals] = await Promise.all([
      db.membership.findMany({ where: {
        companyId: company.id, rankingOptIn: true, roles: { has: 'EMPLOYEE' }, user: { disabled: false }, ...(teamId ? { teamId } : {}),
      }, select: { userId: true, alias: true, user: { select: { name: true } } } }),
      db.pointsLedger.groupBy({ by: ['userId'], where: {
        companyId: company.id, occurredAt: range, ...(teamId ? { teamId } : {}),
      }, _sum: { points: true } }),
    ]);
    const score = new Map(totals.map(({ userId, _sum }) => [userId, _sum.points ?? 0]));
    const standings = members.map(({ userId, alias, user }) => ({
      userId, alias: alias ?? user.name, points: score.get(userId) ?? 0,
    })).sort((a, b) => b.points - a.points || a.alias.localeCompare(b.alias, 'es-ES') || a.userId.localeCompare(b.userId));
    let lastRank = 0;
    const placements: Placement[] = standings.map((row, index) => {
      if (!index || row.points !== standings[index - 1].points) lastRank = index + 1;
      return { position: lastRank, ...row };
    });
    const scope = teamId ? 'TEAM:' + teamId : 'COMPANY';
    if (save) await db.leaderboardSnapshot.upsert({ where: {
      companyId_scope_period_startsAt: { companyId: company.id, scope, period, startsAt: start },
    }, create: { companyId: company.id, scope, period, startsAt: start, endsAt: end, placements },
      update: { placements },
    });
    return placements;
  }

  async ranking(identity: Identity, query: RankQuery, now = new Date()): Promise<RankingView> {
    const allowed = identity.memberships.find((membership) => !query.companyId || membership.companyId === query.companyId);
    if (!allowed) throw new NotFoundException();
    const membership = await this.db.membership.findUnique({ where: {
      userId_companyId: { userId: identity.id, companyId: allowed.companyId },
    }, include: { company: true, team: true } });
    if (!membership?.company.active || (query.scope === 'TEAM' && !membership.team)) throw new NotFoundException();
    const group = query.scope === 'TEAM' ? membership.team : null;
    const { start, end } = rankingPeriod(now, membership.company.timezone, query.period);
    const placements = await this.compute(membership.company, query.period, start, end, group?.id);
    const own = placements.find((entry) => entry.userId === identity.id);
    return { companyId: membership.companyId, company: membership.company.name, team: group?.name ?? null,
      start: start.toISOString(), end: end.toISOString(), position: own?.position ?? null, points: own?.points ?? 0,
      entries: placements.slice(0, 100).map(({ userId, ...entry }) => ({ ...entry, own: userId === identity.id })),
    };
  }

  async snapshots(now = new Date()) {
    const companies = await this.db.company.findMany({ where: { active: true }, include: { teams: true } });
    const moved = new Map<string, number>();
    for (const company of companies) {
      for (const period of ['WEEK', 'MONTH'] as const) {
        const window = rankingPeriod(now, company.timezone, period);
        const previous = period === 'WEEK' ? await this.db.leaderboardSnapshot.findUnique({ where: {
          companyId_scope_period_startsAt: { companyId: company.id, scope: 'COMPANY', period, startsAt: window.start },
        } }) : null;
        const placements = await this.compute(company, period, window.start, window.end, undefined, true);
        if (previous?.placements && Array.isArray(previous.placements)) {
          const prior = previous.placements as Prisma.JsonArray;
          for (const row of placements) {
            const baseline = prior.find((item) => item && typeof item === 'object' && !Array.isArray(item) && item.userId === row.userId);
            if (baseline && typeof baseline === 'object' && !Array.isArray(baseline) && typeof baseline.position === 'number' && baseline.position < row.position) {
              moved.set(row.userId, Math.max(moved.get(row.userId) ?? 0, row.position - baseline.position));
            }
          }
        }
        for (const team of company.teams) await this.compute(company, period, window.start, window.end, team.id, true);
      }
    }
    return moved;
  }

  async plan(userId: string) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId }, include: { schedule: true, profile: true } });
    const events = await this.db.activityEvent.findMany({
      where: { userId, kind: { in: ['STREAK_DAY', 'SESSION_TOTAL', 'QUIZ_COMPLETE'] }, occurredAt: { gte: new Date(Date.now() - 180 * 86_400_000) } },
      select: { occurredAt: true },
    });
    const dates = new Set(events.map(({ occurredAt }) => localDate(occurredAt, user.timezone).snap));
    return {
      minutes: user.schedule?.minutes ?? 10, streak: currentStreak(dates, new Date(), user.timezone),
      practicedToday: dates.has(localDate(new Date(), user.timezone).snap),
      topic: user.profile?.goals[0] ?? 'Describe your work and the plan for today',
    };
  }
}

@Controller('ranking')
export class RankingRoutes {
  constructor(@Inject(Rankings) private readonly ranking: Rankings, @Inject(Auth) private readonly auth: Auth) {}

  @Get()
  async list(@Query() raw: unknown, @Headers('authorization') access?: string) {
    const query = rankQuery.safeParse(raw);
    if (!query.success) throw new BadRequestException();
    return this.ranking.ranking(await this.auth.identity(access), query.data);
  }

  @Get('plan')
  async plan(@Headers('authorization') access?: string) {
    return this.ranking.plan((await this.auth.identity(access)).id);
  }
}
