import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Injectable,
  NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { alertTemplate, notificationKind, platformCompany, platformMembership, platformScenario,
  platformSearch, platformUserBlock, scoringRules, uuidSchema, type Identity, type PlatformCompany, type PlatformScenario } from '@start/types';
import { z, type ZodType } from 'zod';
import { config } from './config';
import { requirePlatformAdmin } from './access';
import { Auth } from './auth';
import { CompanyPanels } from './company-panel';
import { assertSeat } from './company-seats';
import { Database } from './database';
import { PlatformMetrics } from './platform-metrics';
import { exampleRules } from './points-rules';
import { examples } from './notifications';

function parse<T>(schema: ZodType<T>, input: unknown): T {
  const validated = schema.safeParse(input);
  if (!validated.success) throw new BadRequestException();
  return validated.data;
}

@Injectable()
export class PlatformAdministration {
  constructor(@Inject(Database) private readonly db: Database,
    @Inject(CompanyPanels) private readonly company: CompanyPanels) {}

  companies(actor: Identity) {
    requirePlatformAdmin(actor);
    return this.db.company.findMany({ orderBy: { name: 'asc' }, take: 100, include: { _count: { select: { memberships: true } } } });
  }

  updateCompany(actor: Identity, data: PlatformCompany, id?: string) {
    requirePlatformAdmin(actor);
    return this.db.$transaction(async (db) => {
      const company = id ? await db.company.update({ where: { id }, data }) : await db.company.create({ data });
      await db.auditLog.create({ data: { actorId: actor.id, targetId: company.id, companyId: company.id,
        action: id ? 'PLATFORM_COMPANY_UPDATED' : 'PLATFORM_COMPANY_CREATED' } });
      return company;
    });
  }

  async support(actor: Identity, companyId: string) {
    requirePlatformAdmin(actor);
    const company = await this.db.company.findFirst({ where: { id: companyId, active: true } });
    if (!company) throw new NotFoundException();
    await this.db.auditLog.create({ data: { actorId: actor.id, companyId, targetId: companyId, action: 'PLATFORM_SUPPORT_VIEW' } });
    return this.company.panel({ ...actor, memberships: [{ companyId, roles: ['COMPANY_ADMIN'] }] }, companyId, { offset: 0 });
  }

  users(actor: Identity, search?: string) {
    requirePlatformAdmin(actor);
    return this.db.user.findMany({ where: search ? { OR: [
      { name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } },
    ] } : {}, take: 100, orderBy: { email: 'asc' }, select: {
      id: true, email: true, name: true, superAdmin: true, disabled: true,
      memberships: { select: { companyId: true, roles: true, company: { select: { name: true } } } },
    } });
  }

  async block(actor: Identity, id: string, disabled: boolean) {
    requirePlatformAdmin(actor);
    await this.db.$transaction(async (db) => {
      const target = await db.user.findFirst({ where: { id, superAdmin: false }, select: { id: true } });
      if (!target) throw new NotFoundException();
      await db.user.update({ where: { id }, data: { disabled } });
      if (disabled) await db.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await db.auditLog.create({ data: { actorId: actor.id, targetId: id, action: disabled ? 'PLATFORM_USER_BLOCKED' : 'PLATFORM_USER_UNBLOCKED' } });
    });
  }

  async remove(actor: Identity, id: string) {
    requirePlatformAdmin(actor);
    await this.db.$transaction(async (db) => {
      const removed = await db.user.deleteMany({ where: { id, superAdmin: false } });
      if (!removed.count) throw new NotFoundException();
      await db.auditLog.deleteMany({ where: { OR: [{ actorId: id }, { targetId: id }] } });
      await db.auditLog.create({ data: { actorId: actor.id, action: 'PLATFORM_USER_DELETED' } });
    });
  }

  async membership(actor: Identity, userId: string, input: z.infer<typeof platformMembership>) {
    requirePlatformAdmin(actor);
    const roles = [...new Set(input.roles)];
    await this.db.$transaction(async (db) => {
      const { companyId } = input;
      if (roles.includes('EMPLOYEE')) await assertSeat(db, companyId, userId);
      const key = { userId, companyId };
      if (roles.length) await db.membership.upsert({
        where: { userId_companyId: key }, create: { ...key, roles }, update: { roles },
      });
      else await db.membership.deleteMany({ where: key });
      await db.auditLog.create({ data: { actorId: actor.id, companyId, targetId: userId, action: 'PLATFORM_ROLES_CHANGED' } });
    });
  }

  scenarios(actor: Identity) {
    requirePlatformAdmin(actor);
    return this.db.scenario.findMany({ orderBy: { title: 'asc' }, take: 100 });
  }

  saveScenario(actor: Identity, data: PlatformScenario, id?: string) {
    requirePlatformAdmin(actor);
    return this.db.$transaction(async (db) => {
      const scenario = id ? await db.scenario.update({ where: { id }, data }) : await db.scenario.create({ data });
      await db.auditLog.create({ data: { actorId: actor.id, targetId: scenario.id,
        action: id ? 'PLATFORM_SCENARIO_UPDATED' : 'PLATFORM_SCENARIO_CREATED' } });
      return scenario;
    });
  }

  async templates(actor: Identity) {
    requirePlatformAdmin(actor);
    const rows = await this.db.notificationTemplate.findMany();
    return Object.entries(examples).map(([kind, template]) => rows.find((row) => row.kind === kind) ??
      { kind, title: template.title, body: template.body, enabled: true, example: true });
  }

  async saveTemplate(actor: Identity, kind: string, data: z.infer<typeof alertTemplate>) {
    requirePlatformAdmin(actor);
    await this.db.$transaction(async (db) => {
      await db.notificationTemplate.upsert({ where: { kind }, create: { kind, ...data, example: false }, update: { ...data, example: false } });
      await db.auditLog.create({ data: { actorId: actor.id, targetId: kind, action: 'PLATFORM_NOTIFICATION_TEMPLATE_CHANGED' } });
    });
  }

  async rules(actor: Identity) {
    requirePlatformAdmin(actor);
    return await this.db.scoringConfig.findUnique({ where: { id: 'active' } }) ?? { rules: exampleRules, example: true };
  }

  async saveRules(actor: Identity, rules: z.infer<typeof scoringRules>) {
    requirePlatformAdmin(actor);
    await this.db.$transaction(async (db) => {
      await db.scoringConfig.upsert({ where: { id: 'active' }, update: { rules, example: false }, create: { id: 'active', rules, example: false } });
      await db.auditLog.create({ data: { actorId: actor.id, action: 'PLATFORM_SCORING_CHANGED' } });
    });
  }

  async policy(actor: Identity) {
    requirePlatformAdmin(actor);
    return await this.db.notificationPolicy.findUnique({ where: { id: 'active' } }) ?? { dailyCap: config.NOTIFICATION_DAILY_CAP };
  }

  async savePolicy(actor: Identity, dailyCap: number) {
    requirePlatformAdmin(actor);
    await this.db.$transaction(async (db) => {
      await db.notificationPolicy.upsert({ where: { id: 'active' },
        create: { id: 'active', dailyCap }, update: { dailyCap } });
      await db.auditLog.create({ data: { actorId: actor.id, action: 'PLATFORM_NOTIFICATION_POLICY_CHANGED' } });
    });
  }

  audit(actor: Identity) {
    requirePlatformAdmin(actor);
    return this.db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }
}

@Controller('admin')
export class PlatformRoutes {
  constructor(@Inject(PlatformAdministration) private readonly platform: PlatformAdministration,
    @Inject(PlatformMetrics) private readonly metrics: PlatformMetrics, @Inject(Auth) private readonly auth: Auth) {}

  @Get('companies')
  async companies(@Headers('authorization') access?: string) { return this.platform.companies(await this.auth.identity(access)); }

  @Post('companies')
  async newCompany(@Body() body: unknown, @Headers('authorization') access?: string) {
    return this.platform.updateCompany(await this.auth.identity(access), parse(platformCompany, body));
  }

  @Patch('companies/:id')
  async editCompany(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.platform.updateCompany(await this.auth.identity(access), parse(platformCompany, body), parse(uuidSchema, id));
  }

  @Get('companies/:id/support')
  async support(@Param('id') id: string, @Headers('authorization') access?: string) {
    return this.platform.support(await this.auth.identity(access), parse(uuidSchema, id));
  }

  @Get('users')
  async users(@Query() raw: unknown, @Headers('authorization') access?: string) {
    return this.platform.users(await this.auth.identity(access), parse(platformSearch, raw).search);
  }

  @Patch('users/:id/block')
  @HttpCode(204)
  async block(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    await this.platform.block(await this.auth.identity(access), parse(uuidSchema, id), parse(platformUserBlock, body).disabled);
  }

  @Delete('users/:id')
  @HttpCode(204)
  async delete(@Param('id') id: string, @Headers('authorization') access?: string) {
    await this.platform.remove(await this.auth.identity(access), parse(uuidSchema, id));
  }

  @Patch('users/:id/roles')
  @HttpCode(204)
  async roles(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    await this.platform.membership(await this.auth.identity(access), parse(uuidSchema, id), parse(platformMembership, body));
  }

  @Get('scenarios')
  async scenarios(@Headers('authorization') access?: string) { return this.platform.scenarios(await this.auth.identity(access)); }

  @Post('scenarios')
  async newScenario(@Body() body: unknown, @Headers('authorization') access?: string) {
    return this.platform.saveScenario(await this.auth.identity(access), parse(platformScenario, body));
  }

  @Patch('scenarios/:id')
  async editScenario(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.platform.saveScenario(await this.auth.identity(access), parse(platformScenario, body), parse(uuidSchema, id));
  }

  @Get('notices')
  async templates(@Headers('authorization') access?: string) { return this.platform.templates(await this.auth.identity(access)); }

  @Patch('notices/:kind')
  @HttpCode(204)
  async template(@Param('kind') kind: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    await this.platform.saveTemplate(await this.auth.identity(access), parse(notificationKind, kind), parse(alertTemplate, body));
  }

  @Get('scoring')
  async rules(@Headers('authorization') access?: string) { return this.platform.rules(await this.auth.identity(access)); }

  @Patch('scoring')
  @HttpCode(204)
  async setRules(@Body() body: unknown, @Headers('authorization') access?: string) {
    await this.platform.saveRules(await this.auth.identity(access), parse(scoringRules, body));
  }

  @Get('notification-policy')
  async policy(@Headers('authorization') access?: string) { return this.platform.policy(await this.auth.identity(access)); }

  @Patch('notification-policy')
  @HttpCode(204)
  async setPolicy(@Body() body: unknown, @Headers('authorization') access?: string) {
    const { dailyCap } = parse(z.object({ dailyCap: z.number().int().min(0).max(10) }), body);
    await this.platform.savePolicy(await this.auth.identity(access), dailyCap);
  }

  @Get('audit')
  async audit(@Headers('authorization') access?: string) { return this.platform.audit(await this.auth.identity(access)); }

  @Get('metrics')
  async overview(@Headers('authorization') access?: string) {
    requirePlatformAdmin(await this.auth.identity(access));
    return this.metrics.overview();
  }
}
