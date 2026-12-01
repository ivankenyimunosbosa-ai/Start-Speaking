import 'reflect-metadata';
import {
  BadRequestException, Body, Controller, Get, Headers, HttpCode, Inject,
  Module, Param, Patch, Post, ServiceUnavailableException, UseInterceptors, UploadedFile,
} from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  credentialsSchema, magicRequestSchema, magicVerifySchema, refreshSchema, registerSchema, uuidSchema,
  companyRequestReview, inviteCreate, onboardingUpdate,
} from '@start/types';
import helmet from 'helmet';
import pino from 'pino';
import type { ZodType } from 'zod';
import { requireCompany, requirePlatformAdmin } from './access';
import { Auth } from './auth';
import { AccountRoutes, Accounts } from './accounts';
import { RealtimeEvidence } from './realtime-evidence';
import { OpenAiProvider } from './ai';
import { ConversationRoutes, Conversations } from './conversations';
import { config } from './config';
import { Database } from './database';
import { Onboarding } from './onboarding';
import { News, NewsRoutes } from './news';
import { Quizzes, QuizRoutes } from './quizzes';
import { Notifications, NotificationRoutes } from './notifications';
import { Rankings, RankingRoutes } from './rankings';
import { Push } from './push';
import { CompanyPanels, CompanyPanelRoutes } from './company-panel';
import { PlatformAdministration, PlatformRoutes } from './platform';
import { PlatformMetrics } from './platform-metrics';
import { TranscriptRetention } from './transcript-retention';

const logger = pino();
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException();
  return result.data;
}

@Controller()
class Routes {
  constructor(@Inject(Auth) private readonly auth: Auth, @Inject(Database) private readonly db: Database,
    @Inject(Onboarding) private readonly onboarding: Onboarding,
    @Inject(OpenAiProvider) private readonly ai: OpenAiProvider) {}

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

  @Get('onboarding')
  async profile(@Headers('authorization') authorization?: string) {
    return this.onboarding.read((await this.auth.identity(authorization)).id);
  }

  @Patch('onboarding')
  async saveProfile(@Body() body: unknown, @Headers('authorization') authorization?: string) {
    return this.onboarding.update((await this.auth.identity(authorization)).id, parse(onboardingUpdate, body));
  }

  @Post('onboarding/voice-level')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 1 } }))
  async voiceLevel(@UploadedFile() file: { buffer: Buffer; mimetype: string; originalname: string },
    @Body('consent') consent: unknown, @Headers('authorization') authorization?: string) {
    const { id } = await this.auth.identity(authorization);
    if (consent !== 'true' || !file || !/^audio\/(ogg|webm|mp4|mpeg|wav|x-wav|m4a|x-m4a)(;|$)/i.test(file.mimetype)) {
      throw new BadRequestException();
    }
    const { text } = await this.ai.transcribe(file, id);
    if ((text.match(/\p{L}{2,}/gu)?.length ?? 0) < 8) throw new BadRequestException();
    const level = await this.ai.assessLevel(text, id);
    await this.db.employeeProfile.upsert({ where: { userId: id }, update: { estimatedLevel: level },
      create: { userId: id, estimatedLevel: level, technicalInterests: [], everydayInterests: [], goals: [] } });
    return { level };
  }

  @Post('companies/:companyId/invitations')
  async invite(@Body() body: unknown, @Param('companyId') companyId: string, @Headers('authorization') authorization?: string) {
    return this.onboarding.issueInvite(await this.auth.identity(authorization), parse(uuidSchema, companyId), parse(inviteCreate, body));
  }

  @Get('admin/company-requests')
  async requests(@Headers('authorization') authorization?: string) {
    return this.onboarding.requests(await this.auth.identity(authorization));
  }

  @Patch('admin/company-requests/:requestId')
  async review(@Body() body: unknown, @Param('requestId') requestId: string, @Headers('authorization') authorization?: string) {
    return this.onboarding.review(await this.auth.identity(authorization), parse(uuidSchema, requestId),
      parse(companyRequestReview, body).decision);
  }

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
  controllers: [Routes, ConversationRoutes, NewsRoutes, QuizRoutes, NotificationRoutes, RankingRoutes, CompanyPanelRoutes, PlatformRoutes, AccountRoutes],
  providers: [Auth, Database, Onboarding, Conversations, OpenAiProvider, TranscriptRetention, News, Quizzes, Push, Rankings, Notifications, CompanyPanels, PlatformAdministration, PlatformMetrics, Accounts, RealtimeEvidence, { provide: APP_GUARD, useClass: ThrottlerGuard }],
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
