import type { Prisma } from '@prisma/client';

export async function mapActivityToCompanies(db: Prisma.TransactionClient, event: {
  id: string; userId: string; kind: string; quantity: number; occurredAt: Date;
}, membership?: { companyId: string }[]) {
  const members = membership ?? await db.membership.findMany({
    where: { userId: event.userId, roles: { has: 'EMPLOYEE' }, company: { active: true } }, select: { companyId: true },
  });
  if (!members.length) return;
  await db.companyActivity.createMany({ skipDuplicates: true, data: members.map(({ companyId }) => ({
    eventId: event.id, companyId, userId: event.userId, kind: event.kind, quantity: event.quantity, occurredAt: event.occurredAt,
  })) });
}

export async function recordCompanyMetric(db: Prisma.TransactionClient, metric: {
  userId: string; sourceKey: string; kind: 'SESSION_TOTAL' | 'SESSION_SECONDS' | 'QUIZ_COMPLETE'; quantity: number;
}) {
  const event = await db.activityEvent.upsert({
    where: { userId_sourceKey: { userId: metric.userId, sourceKey: metric.sourceKey } },
    update: {}, create: metric,
  });
  await mapActivityToCompanies(db, event);
}
