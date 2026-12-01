import type { Prisma } from '@prisma/client';
import { scoringRules, type PointKind } from '@start/types';
import { localDate } from './calendar';
import { mapActivityToCompanies } from './company-metrics';
import { exampleRules, pointsFor } from './points-rules';

export async function recordActivity(db: Prisma.TransactionClient, input: {
  userId: string; kind: PointKind; quantity: number; sourceKey: string; occurredAt?: Date;
}) {
  if (input.quantity <= 0) return;
  await db.$queryRaw`SELECT id FROM "User" WHERE id = ${input.userId}::uuid FOR UPDATE`;
  const occurredAt = input.occurredAt ?? new Date();
  const [user, configuration] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: input.userId }, include: { memberships: {
      where: { roles: { has: 'EMPLOYEE' }, company: { active: true } }, include: { company: true },
    } } }),
    db.scoringConfig.findUnique({ where: { id: 'active' } }),
  ]);
  const rules = scoringRules.safeParse(configuration?.rules);
  const weights = rules.success ? rules.data : exampleRules;

  async function entry(kind: PointKind, quantity: number, sourceKey: string) {
    const inserted = await db.activityEvent.createMany({ skipDuplicates: true, data: [{
      userId: user.id, kind, quantity, occurredAt, sourceKey,
    }] });
    if (!inserted.count) return;
    const event = await db.activityEvent.findUniqueOrThrow({ where: { userId_sourceKey: { userId: user.id, sourceKey } } });
    await mapActivityToCompanies(db, event, user.memberships);
    for (const membership of user.memberships) {
      const companyId = membership.companyId;
      const dayKey = localDate(occurredAt, membership.company.timezone).snap;
      const prior = await db.pointsLedger.aggregate({
        where: { userId: user.id, companyId, dayKey, kind }, _sum: { points: true },
      });
      const points = pointsFor(quantity, weights[kind], prior._sum.points ?? 0);
      if (points) await db.pointsLedger.create({ data: {
        eventId: event.id, companyId, teamId: membership.teamId, userId: user.id, kind, points, dayKey, occurredAt,
      } });
    }
  }

  await entry(input.kind, input.quantity, input.sourceKey);
  const links: Record<PointKind, string[]> = {
    PRACTICE_MINUTE: ['PLAN', 'STREAK'], CONVERSATION_COMPLETE: ['PLAN', 'STREAK'],
    QUIZ_CORRECT: ['REVIEW'], NEWS_ACTION: ['NEWS'], STREAK_DAY: [],
  };
  if (links[input.kind].length) {
    await db.scheduledNotification.updateMany({ where: {
      userId: user.id, kind: { in: links[input.kind] }, convertedAt: null,
      openedAt: { gte: new Date(occurredAt.getTime() - 3_600_000), lte: occurredAt },
    }, data: { convertedAt: occurredAt } });
  }
  if (input.kind !== 'STREAK_DAY') await entry('STREAK_DAY', 1, 'streak:' + localDate(occurredAt, user.timezone).snap);
}
