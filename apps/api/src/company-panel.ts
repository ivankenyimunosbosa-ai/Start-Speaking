import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Injectable,
  NotFoundException, Param, Patch, Post, Query, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { assignEmployee, bulkInvite, employeeFilter, teamForm, uuidSchema, type CompanyEmployee,
  type CompanyPanel, type Identity } from '@start/types';
import nodemailer from 'nodemailer';
import type { ZodType, z } from 'zod';
import { requireCompany } from './access';
import { Auth } from './auth';
import { currentStreak, localDate, rankingPeriod } from './calendar';
import { employeeCsv } from './company-csv';
import { config } from './config';
import { Database } from './database';
import { Onboarding } from './onboarding';

type Filter = z.infer<typeof employeeFilter>;
type Metric = { userId: string; kind: string; quantity: number; occurredAt: Date };
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const validated = schema.safeParse(input);
  if (!validated.success) throw new BadRequestException();
  return validated.data;
}

const total = (events: Metric[], kind: string) => events.reduce((sum, item) => item.kind === kind ? sum + item.quantity : sum, 0);
const duration = (events: Metric[]) => Math.floor(total(events, 'SESSION_SECONDS') / 60);
const activeCount = (events: Metric[]) => new Set(events.map(({ userId }) => userId)).size;

@Injectable()
export class CompanyPanels {
  constructor(@Inject(Database) private readonly db: Database,
    @Inject(Onboarding) private readonly onboarding: Onboarding) {}

  async panel(identity: Identity, companyId: string, filter: Filter, all = false): Promise<CompanyPanel> {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    const company = await this.db.company.findFirst({ where: { id: companyId, active: true } });
    if (!company) throw new NotFoundException();
    const now = new Date();
    const periods = [rankingPeriod(now, company.timezone, 'WEEK')];
    for (let index = 1; index < 8; index++) {
      periods.push(rankingPeriod(new Date(periods[index - 1].start.getTime() - 1), company.timezone, 'WEEK'));
    }
    const lastEight = { gte: periods[7].start, lt: periods[0].end };
    const [members, teams, activity] = await Promise.all([
      this.db.membership.findMany({ where: { companyId, roles: { has: 'EMPLOYEE' }, user: { disabled: false } },
        select: { userId: true, alias: true, team: { select: { id: true, name: true } },
          user: { select: { name: true, profile: { select: { estimatedLevel: true } } } } } }),
      this.db.team.findMany({ where: { companyId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.db.companyActivity.findMany({ where: { companyId, occurredAt: lastEight },
        select: { userId: true, kind: true, quantity: true, occurredAt: true } }),
    ]);
    const activeMembers = new Set(members.map(({ userId }) => userId));
    const valid = activity.filter(({ userId }) => activeMembers.has(userId));
    const byPeriod = periods.map(({ start, end }) => valid.filter(({ occurredAt }) => occurredAt >= start && occurredAt < end));
    const recent = byPeriod[0];
    const byUser = new Map<string, Metric[]>();
    for (const event of valid) {
      const row = byUser.get(event.userId);
      if (row) row.push(event);
      else byUser.set(event.userId, [event]);
    }
    const streaks = members.map(({ userId }) => {
      const dates = new Set((byUser.get(userId) ?? []).filter(({ kind }) => kind === 'STREAK_DAY')
        .map(({ occurredAt }) => localDate(occurredAt, company.timezone).snap));
      return currentStreak(dates, now, company.timezone);
    });
    const query = filter.search?.toLocaleLowerCase('es-ES');
    const filtered = members.filter(({ alias, team, user }) =>
      (!filter.teamId || team?.id === filter.teamId)
      && (!query || user.name.toLocaleLowerCase('es-ES').includes(query) || alias?.toLocaleLowerCase('es-ES').includes(query)));
    const sorted = filtered.sort((a, b) => (a.alias ?? a.user.name).localeCompare(b.alias ?? b.user.name, 'es-ES'));
    const visible = all ? sorted : sorted.slice(filter.offset, filter.offset + 100);
    const employees: CompanyEmployee[] = visible.map(({ userId, alias, team, user }) => {
      const events = byUser.get(userId) ?? [];
      const current = events.filter(({ occurredAt }) => occurredAt >= periods[0].start);
      const previous = events.filter(({ occurredAt }) => occurredAt >= periods[1].start && occurredAt < periods[0].start);
      const newest = events.reduce<number>((latest, item) => Math.max(latest, item.occurredAt.getTime()), 0);
      return { userId, name: alias ?? user.name, team, lastUse: newest ? new Date(newest).toISOString() : null,
        minutes: duration(current), sessions: total(current, 'SESSION_TOTAL'), correct: total(current, 'QUIZ_CORRECT'),
        estimatedLevel: user.profile?.estimatedLevel ?? null, trend: duration(current) - duration(previous),
      };
    });
    return { companyId, company: company.name, employees, teams: teams.map((team) => ({ ...team,
      employees: members.filter((member) => member.team?.id === team.id).length })),
      active: activeCount(recent), minutes: duration(recent), sessions: total(recent, 'SESSION_TOTAL'),
      correct: total(recent, 'QUIZ_CORRECT'), quizzes: total(recent, 'QUIZ_COMPLETE'),
      averageStreak: members.length ? Math.round(streaks.reduce((sum, value) => sum + value, 0) * 10 / members.length) / 10 : 0,
      weeks: periods.map(({ start }, index) => ({ start: start.toISOString(), minutes: duration(byPeriod[index]),
        active: activeCount(byPeriod[index]) })).reverse(),
    };
  }

  async team(identity: Identity, companyId: string, name: string, teamId?: string) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    return this.db.$transaction(async (db) => {
      let team;
      if (teamId) {
        const existing = await db.team.findUnique({ where: { id_companyId: { id: teamId, companyId } } });
        if (!existing) throw new NotFoundException();
        team = await db.team.update({ where: { id: teamId }, data: { name } });
      } else team = await db.team.create({ data: { companyId, name } });
      await db.auditLog.create({ data: { actorId: identity.id, companyId, targetId: team.id,
        action: teamId ? 'TEAM_UPDATED' : 'TEAM_CREATED' } });
      return team;
    });
  }

  async assign(identity: Identity, companyId: string, userId: string, teamId: string | null) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    await this.db.$transaction(async (db) => {
      if (teamId && !await db.team.findUnique({ where: { id_companyId: { id: teamId, companyId } } })) {
        throw new NotFoundException();
      }
      const updated = await db.membership.updateMany({ where: { companyId, userId, roles: { has: 'EMPLOYEE' } }, data: { teamId } });
      if (!updated.count) throw new NotFoundException();
      await db.auditLog.create({ data: { actorId: identity.id, companyId, targetId: userId, action: 'EMPLOYEE_TEAM_CHANGED' } });
    });
  }

  async remove(identity: Identity, companyId: string, userId: string) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    await this.db.$transaction(async (db) => {
      const existing = await db.membership.findUnique({ where: { userId_companyId: { userId, companyId } } });
      if (!existing?.roles.includes('EMPLOYEE')) throw new NotFoundException();
      if (existing.roles.includes('COMPANY_ADMIN')) {
        await db.membership.update({ where: { userId_companyId: { userId, companyId } },
          data: { roles: ['COMPANY_ADMIN'], teamId: null, rankingOptIn: false } });
      } else await db.membership.delete({ where: { userId_companyId: { userId, companyId } } });
      await db.auditLog.create({ data: { actorId: identity.id, companyId, targetId: userId, action: 'EMPLOYEE_REMOVED' } });
    });
  }

  async inviteByEmail(identity: Identity, companyId: string, input: z.infer<typeof bulkInvite>) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    if (!config.SMTP_URL || !config.SMTP_FROM) throw new ServiceUnavailableException('SMTP is not configured');
    const company = await this.db.company.findUniqueOrThrow({ where: { id: companyId } });
    const mail = nodemailer.createTransport(config.SMTP_URL);
    let sent = 0;
    let failed = 0;
    for (const email of [...new Set(input.emails)]) {
      try {
        const invite = await this.onboarding.issueInvite(identity, companyId, { email, teamId: input.teamId });
        await mail.sendMail({ from: config.SMTP_FROM, to: email, subject: 'Invitación para practicar inglés',
          text: company.name + ' te invita a practicar inglés. Abre ' + invite.url + '\n'
            + 'Usa este correo para verificar la cuenta y aceptar la invitación. El enlace caduca en siete días.',
        });
        sent++;
      } catch { failed++; }
    }
    return { sent, failed };
  }

  async revokeInvite(identity: Identity, companyId: string, id: string) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    await this.db.$transaction(async (db) => {
      const updated = await db.invite.updateMany({ where: { id, companyId, consumedAt: null },
        data: { expiresAt: new Date() } });
      if (!updated.count) throw new NotFoundException();
      await db.auditLog.create({ data: { actorId: identity.id, companyId, targetId: id, action: 'INVITE_REVOKED' } });
    });
  }

  invitations(identity: Identity, companyId: string) {
    requireCompany(identity, companyId, 'COMPANY_ADMIN');
    return this.db.invite.findMany({ where: { companyId }, orderBy: { expiresAt: 'desc' }, take: 100,
      select: { id: true, email: true, expiresAt: true, consumedAt: true } });
  }
}

@Controller('companies/:companyId')
export class CompanyPanelRoutes {
  constructor(@Inject(CompanyPanels) private readonly panels: CompanyPanels, @Inject(Auth) private readonly auth: Auth) {}

  @Get('panel')
  async panel(@Param('companyId') companyId: string, @Query() filter: unknown, @Headers('authorization') access?: string) {
    return this.panels.panel(await this.auth.identity(access), parse(uuidSchema, companyId), parse(employeeFilter, filter));
  }

  @Get('reports/employees.csv')
  async report(@Param('companyId') companyId: string, @Query() filter: unknown, @Headers('authorization') access?: string) {
    const data = await this.panels.panel(await this.auth.identity(access), parse(uuidSchema, companyId), parse(employeeFilter, filter), true);
    return new StreamableFile(Buffer.from(employeeCsv(data.employees), 'utf8'), {
      type: 'text/csv; charset=utf-8', disposition: 'attachment; filename="empleados.csv"',
    });
  }

  @Post('teams')
  async team(@Param('companyId') companyId: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.panels.team(await this.auth.identity(access), parse(uuidSchema, companyId), parse(teamForm, body).name);
  }

  @Patch('teams/:teamId')
  async editTeam(@Param('companyId') companyId: string, @Param('teamId') teamId: string,
    @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.panels.team(await this.auth.identity(access), parse(uuidSchema, companyId), parse(teamForm, body).name, parse(uuidSchema, teamId));
  }

  @Patch('employees/:userId/team')
  @HttpCode(204)
  async assign(@Param('companyId') companyId: string, @Param('userId') userId: string,
    @Body() body: unknown, @Headers('authorization') access?: string) {
    await this.panels.assign(await this.auth.identity(access), parse(uuidSchema, companyId), parse(uuidSchema, userId), parse(assignEmployee, body).teamId);
  }

  @Delete('employees/:userId')
  @HttpCode(204)
  async remove(@Param('companyId') companyId: string, @Param('userId') userId: string, @Headers('authorization') access?: string) {
    await this.panels.remove(await this.auth.identity(access), parse(uuidSchema, companyId), parse(uuidSchema, userId));
  }

  @Get('invitations')
  async invites(@Param('companyId') companyId: string, @Headers('authorization') access?: string) {
    return this.panels.invitations(await this.auth.identity(access), parse(uuidSchema, companyId));
  }

  @Post('invitations/email')
  async email(@Param('companyId') companyId: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.panels.inviteByEmail(await this.auth.identity(access), parse(uuidSchema, companyId), parse(bulkInvite, body));
  }

  @Delete('invitations/:id')
  @HttpCode(204)
  async revoke(@Param('companyId') companyId: string, @Param('id') id: string, @Headers('authorization') access?: string) {
    await this.panels.revokeInvite(await this.auth.identity(access), parse(uuidSchema, companyId), parse(uuidSchema, id));
  }
}
