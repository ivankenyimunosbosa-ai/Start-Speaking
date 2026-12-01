import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { config } from './config';
import { Database } from './database';
const dayMs = 86_400_000;

@Injectable()
export class PlatformMetrics {
  constructor(@Inject(Database) private readonly db: Database) {}
  async overview(now = new Date()) {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const cohortSince = new Date(today - 90 * dayMs);
    const [companies, usage, engagement, alerts, cohorts, practice] = await Promise.all([
      this.db.company.findMany({ select: { id: true, name: true, active: true, _count: { select: { memberships: true } } } }),
      this.db.aiUsage.groupBy({ by: ['operation', 'userId'], where: { occurredAt: { gte: month } }, _sum: { quantity: true } }),
      this.db.companyActivity.groupBy({ by: ['companyId'], where: { kind: 'SESSION_SECONDS', occurredAt: { gte: month } }, _sum: { quantity: true } }),
      this.db.scheduledNotification.findMany({ where: { sentAt: { gte: month } }, select: { openedAt: true, convertedAt: true } }),
      this.db.user.findMany({ where: { createdAt: { gte: cohortSince }, superAdmin: false }, select: { id: true, createdAt: true } }),
      this.db.activityEvent.findMany({ where: { kind: { in: ['STREAK_DAY', 'SESSION_TOTAL', 'QUIZ_COMPLETE'] }, occurredAt: { gte: cohortSince } }, select: { userId: true, occurredAt: true } }),
    ]);
    const active = new Map<string, Set<number>>();
    for (const event of practice) {
      const current = active.get(event.userId) ?? new Set<number>();
      current.add(Math.floor(event.occurredAt.getTime() / dayMs));
      active.set(event.userId, current);
    }
    const retention = [1, 7, 30].map((days) => {
      const enough = cohorts.filter((user) => Math.floor(user.createdAt.getTime() / dayMs) + days < Math.floor(today / dayMs));
      const retained = enough.filter((user) => active.get(user.id)?.has(Math.floor(user.createdAt.getTime() / dayMs) + days)).length;
      return { days, eligible: enough.length, percent: enough.length ? Math.round(retained * 100 / enough.length) : null };
    });
    let rate: Record<string, number> | null = null;
    if (config.AI_UNIT_COSTS) {
      try { rate = z.record(z.string(), z.number().min(0)).parse(JSON.parse(config.AI_UNIT_COSTS)); }
      catch { rate = null; }
    }
    const attributable = usage.filter((row) => row.userId);
    const rated = rate && usage.length && usage.every(({ operation }) => rate && Object.hasOwn(rate, operation));
    const sum = (rows: typeof usage) => rows.reduce((amount, row) => amount + (row._sum.quantity ?? 0) * (rate?.[row.operation] ?? 0), 0);
    const people = new Set(attributable.map((row) => row.userId)).size;
    const aiCostsByUser = [...new Set(attributable.map(({ userId }) => userId as string))].map((userId) => ({
      userId, amount: rated ? sum(attributable.filter((row) => row.userId === userId)) : null,
    }));
    return {
      companies: companies.map((company) => ({ id: company.id, name: company.name, active: company.active,
        members: company._count.memberships,
        minutes: Math.floor((engagement.find(({ companyId }) => companyId === company.id)?._sum.quantity ?? 0) / 60) })),
      retention,
      alerts: { sent: alerts.length, opened: alerts.filter((item) => item.openedAt).length,
        converted: alerts.filter((item) => item.convertedAt).length },
      ai: { period: month.toISOString(), currency: config.AI_COST_CURRENCY,
        overall: rated ? sum(usage) : null, averagePerUser: rated && people ? sum(attributable) / people : null, users: aiCostsByUser,
        measures: [...new Set(usage.map(({ operation }) => operation))] },
    };
  }
}
