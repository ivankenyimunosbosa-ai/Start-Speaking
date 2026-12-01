import 'reflect-metadata';
import {
  BadRequestException, Body, Controller, Get, Headers, HttpCode, Inject,
  Module, Param, Post, ServiceUnavailableException,
} from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  credentialsSchema, magicRequestSchema, magicVerifySchema, refreshSchema, registerSchema, uuidSchema,
} from '@start/types';
import helmet from 'helmet';
import pino from 'pino';
import type { ZodType } from 'zod';
import { requireCompany, requirePlatformAdmin } from './access';
import { Auth } from './auth';
import { config } from './config';
import { Database } from './database';

const logger = pino();
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException();
  return result.data;
}

@Controller()
class Routes {
  constructor(@Inject(Auth) private readonly auth: Auth, @Inject(Database) private readonly db: Database) {}

  @Get('health')
  async health() {
    try { await this.db.$queryRaw`SELECT 1`; }
    catch { throw new ServiceUnavailableException(); }
    return { status: 'ok' };
  }

  @Post('auth/register')
  @HttpCode(204)
  async register(@Body() body: unknown) {
    const { email, name, password } = parse(registerSchema, body);
    await this.auth.register(email, name, password);
  }

  @Post('auth/login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    const { email, password, totp } = parse(credentialsSchema, body);
    return this.auth.login(email, password, totp);
  }

  @Post('auth/magic')
  @HttpCode(202)
  magic(@Body() body: unknown) {
    return this.auth.requestMagic(parse(magicRequestSchema, body).email);
  }

  @Post('auth/magic/verify')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const { token, totp } = parse(magicVerifySchema, body);
    return this.auth.verifyMagic(token, totp);
  }

  @Post('auth/refresh')
  @HttpCode(200)
  refresh(@Body() body: unknown) {
    return this.auth.refresh(parse(refreshSchema, body).refreshToken);
  }

  @Post('auth/logout')
  @HttpCode(204)
  logout(@Body() body: unknown) {
    return this.auth.logout(parse(refreshSchema, body).refreshToken);
  }

  @Get('me')
  me(@Headers('authorization') authorization?: string) { return this.auth.identity(authorization); }

  @Get('companies/:companyId/overview')
  async company(@Param('companyId') rawCompanyId: string, @Headers('authorization') authorization?: string) {
    const companyId = parse(uuidSchema, rawCompanyId);
    requireCompany(await this.auth.identity(authorization), companyId, 'COMPANY_ADMIN');
    const employees = await this.db.membership.count({ where: { companyId, roles: { has: 'EMPLOYEE' } } });
    return { employees };
  }

  @Get('admin/overview')
  async admin(@Headers('authorization') authorization?: string) {
    requirePlatformAdmin(await this.auth.identity(authorization));
    return { companies: await this.db.company.count() };
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }])],
  controllers: [Routes],
  providers: [Auth, Database, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

async function start() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.enableShutdownHooks();
  app.use(helmet());
  app.enableCors({ origin: [new URL(config.PUBLIC_WEB_URL).origin] });
  await app.listen(config.PORT, '0.0.0.0');
  logger.info({ port: config.PORT }, 'API listening');
}
void start().catch((error: unknown) => { logger.fatal(error, 'Startup failed'); process.exitCode = 1; });
