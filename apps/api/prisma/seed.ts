import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hash } from 'argon2';
import { seedNews } from './news-seed';
import { recordActivity } from '../src/points';
import { exampleRules } from '../src/points-rules';
import { recordCompanyMetric } from '../src/company-metrics';

const db = new PrismaClient();
async function seed() {
  const password = process.env.DEMO_PASSWORD;
  const totpSecret = process.env.DEMO_TOTP_SECRET;
  if (process.env.NODE_ENV === 'production' || !password || password.length < 12 || !totpSecret) {
    throw new Error('Set DEMO_PASSWORD and DEMO_TOTP_SECRET in a development environment.');
  }
  await seedNews(db);
  await db.scoringConfig.upsert({ where: { id: 'active' }, update: {}, create: { id: 'active', rules: exampleRules, example: true } });
  const companyId = '93e601bf-424f-4f66-87e7-e681a3185847';
  const company = await db.company.upsert({ where: { id: companyId }, update: {}, create: {
    id: companyId, name: 'Empresa de demostración', domains: [],
  } });
  const teams = await Promise.all(['Proyectos', 'Operaciones'].map((name) =>
    db.team.upsert({ where: { companyId_name: { companyId, name } }, update: {},
      create: { companyId, name } })));
  const passwordHash = await hash(password);
  for (let index = 1; index <= 12; index++) {
    const employee = index <= 10;
    const superAdmin = index === 12;
    const email = employee ? `empleado${index}@example.test` :
      superAdmin ? 'admin@example.test' : 'empresa@example.test';
    const name = employee ? `Empleado ${index}` :
      superAdmin ? 'Administración de demostración' : 'Responsable de demostración';
    const user = await db.user.upsert({ where: { email }, update: {},
      create: { email, name, passwordHash, superAdmin, totpSecret: superAdmin ? totpSecret : null } });
    if (superAdmin) continue;
    await db.membership.upsert({
      where: { userId_companyId: { userId: user.id, companyId: company.id } },
      update: {},
      create: { userId: user.id, companyId, teamId: employee ? teams[index % teams.length].id : null,
        roles: employee ? ['EMPLOYEE'] : ['COMPANY_ADMIN'], alias: employee ? name : null, rankingOptIn: employee },
    });
    if (employee) {
      await db.$transaction((transaction) => recordCompanyMetric(transaction, {
        userId: user.id, kind: 'SESSION_SECONDS', quantity: (index + 4) * 60, sourceKey: 'example-seconds-' + index,
      }));
      await db.$transaction((transaction) => recordActivity(transaction, {
        userId: user.id, kind: 'PRACTICE_MINUTE', quantity: index + 4, sourceKey: 'example-practice-' + index,
      }));
    }
  }
}

void seed().catch((error: unknown) => { console.error(error); process.exitCode = 1; })
  .finally(() => db.$disconnect());
