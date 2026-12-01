import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function assertSeat(db: Prisma.TransactionClient, companyId: string, userId: string) {
  await db.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId}::uuid FOR UPDATE`;
  const company = await db.company.findFirst({ where: { id: companyId, active: true } });
  if (!company) throw new NotFoundException();
  const membership = await db.membership.findUnique({ where: { userId_companyId: { userId, companyId } } });
  if (membership?.roles.includes('EMPLOYEE') || company.licenseLimit === null) return;
  const occupied = await db.membership.count({ where: { companyId, roles: { has: 'EMPLOYEE' } } });
  if (occupied >= company.licenseLimit) throw new ConflictException('Company has no free licenses');
}
