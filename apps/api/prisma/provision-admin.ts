import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hash } from 'argon2';
import { emailSchema } from '@start/types';
import { z } from 'zod';

const db = new PrismaClient();
async function provision() {
  const values = z.object({
    ADMIN_EMAIL: emailSchema,
    ADMIN_PASSWORD: z.string().min(16).max(128),
    ADMIN_TOTP_SECRET: z.string().trim().toUpperCase().regex(/^[A-Z2-7]{16,128}$/),
    ADMIN_NAME: z.string().trim().min(1).max(100).default('Administración'),
  }).parse(process.env);
  const passwordHash = await hash(values.ADMIN_PASSWORD);
  await db.$transaction(async (transaction) => {
    const data = { name: values.ADMIN_NAME, passwordHash, superAdmin: true,
      disabled: false, totpSecret: values.ADMIN_TOTP_SECRET, lastTotpStep: null };
    const user = await transaction.user.upsert({ where: { email: values.ADMIN_EMAIL },
      update: data, create: { email: values.ADMIN_EMAIL, ...data } });
    await transaction.authSession.updateMany({ where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() } });
  });
  console.log('Platform administrator provisioned.');
}
void provision().catch((error: unknown) => {
  console.error(error instanceof z.ZodError ? 'Check administrator environment variables.' : 'Administrator provisioning failed.');
  process.exitCode = 1;
}).finally(() => db.$disconnect());
