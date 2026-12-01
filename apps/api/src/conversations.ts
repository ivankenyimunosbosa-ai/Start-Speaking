import { createHash } from 'node:crypto';
import {
  BadRequestException, UnauthorizedException, Body, ConflictException, Controller, Get, Headers, HttpCode, Inject,
  Injectable, NotFoundException, Param, Post, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { ConversationSession } from '@prisma/client';
import { conversationTurn, finishSession, privateFeedback, sessionStart, turnLanguage, uuidSchema,
  type ConversationTurn, type SessionStart, type VoiceLanguage } from '@start/types';
import { z, type ZodType } from 'zod';
import { RealtimeEvidence } from './realtime-evidence';
import { OpenAiProvider, type AiProvider } from './ai';
import { Auth } from './auth';
import { config } from './config';
import { conversationPrompt, promptVersion } from './conversation-prompt';
import { Database } from './database';
import { recordActivity } from './points';
import { recordCompanyMetric } from './company-metrics';

type AudioFile = { buffer: Buffer; mimetype: string; originalname: string };
const sampleTopics = { ENGINEER: 'Give an update in a project meeting', EVERYDAY: 'Talk about plans for the weekend' };
const detectLanguage = (text: string, preferred: VoiceLanguage) =>
  /[¿¡]|cómo se dice|en español|no entiendo|puedes traducir/i.test(text) ? 'es' : preferred;
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const validated = schema.safeParse(input);
  if (!validated.success) throw new BadRequestException();
  return validated.data;
}

@Injectable()
export class Conversations {
  constructor(@Inject(Database) private readonly db: Database,
    @Inject(OpenAiProvider) private readonly provider: AiProvider,
    @Inject(RealtimeEvidence) private readonly evidence: RealtimeEvidence) {}

  async start(userId: string, input: SessionStart) {
    const profile = await this.db.employeeProfile.findUnique({ where: { userId } });
    const scenario = input.mode === 'ENGINEER' && await this.db.scenario.findFirst({
      where: { active: true, OR: [{ specialty: profile?.specialty ?? '' }, { specialty: null }] },
      orderBy: { title: 'asc' },
    });
    const session = await this.db.conversationSession.create({ data: {
      userId, scenarioId: scenario ? scenario.id : null, mode: input.mode, topic: input.topic,
      consentedAt: new Date(), minutes: input.minutes, origin: input.origin,
    } });
    return { id: session.id, topic: session.topic, minutes: session.minutes };
  }

  private async owned(userId: string, id: string) {
    const session = await this.db.conversationSession.findFirst({ where: { userId, id } });
    if (!session) throw new NotFoundException();
    return session;
  }

  private checkActive(session: ConversationSession) {
    const maxTime = session.startedAt.getTime() + (session.minutes + 3) * 60_000;
    if (session.status !== 'ACTIVE' || maxTime < Date.now()) throw new ConflictException();
  }

  private async prompt(session: ConversationSession) {
    const [profile, scenario, recent] = await Promise.all([
      this.db.employeeProfile.findUnique({ where: { userId: session.userId } }),
      session.scenarioId ? this.db.scenario.findUnique({ where: { id: session.scenarioId } }) : null,
      this.db.sessionFeedback.findMany({ where: { session: { userId: session.userId } },
        orderBy: { createdAt: 'desc' }, take: 2, select: { details: true } }),
    ]);
    const corrections = recent.flatMap(({ details }) => {
      const result = privateFeedback.safeParse(details);
      return result.success ? result.data.corrections.map(({ better }) => better.slice(0, 100)) : [];
    });
    return conversationPrompt({ version: promptVersion, mode: session.mode, topic: session.topic,
      specialty: profile?.specialty, level: profile?.estimatedLevel ?? profile?.selfLevel,
      goals: profile?.goals, scenario: scenario && {
        title: scenario.title, context: scenario.context, role: scenario.assistantRole,
        objectives: scenario.objectives, terms: scenario.terms,
      }, recentImprovedPhrases: corrections });
  }

  async connect(userId: string, id: string) {
    const session = await this.owned(userId, id);
    this.checkActive(session);
    const grant = await this.provider.realtime(await this.prompt(session), userId);
    const rtGrantHash = createHash('sha256').update(grant.secret).digest('hex');
    const saved = await this.db.conversationSession.updateMany({ where: { id, userId, status: 'ACTIVE' },
      data: { rtGrantHash, rtGrantUntil: new Date(grant.expiresAt * 1000) } });
    if (!saved.count) throw new ConflictException();
    return grant;
  }

  async negotiate(userId: string, id: string, input: { secret: string; offer: string }) {
    const session = await this.owned(userId, id);
    this.checkActive(session);
    const rtGrantHash = createHash('sha256').update(input.secret).digest('hex');
    const claimed = await this.db.conversationSession.updateMany({
      where: { id, userId, status: 'ACTIVE', rtGrantHash, rtGrantUntil: { gt: new Date() } },
      data: { rtGrantHash: null, rtGrantUntil: null },
    });
    if (!claimed.count) throw new UnauthorizedException();
    const result = await this.provider.answerSdp(input.secret, input.offer);
    if (result.callId) await this.evidence.attach(id, result.callId, (session.minutes + 3) * 60);
    return { answer: result.answer };
  }

  private async turns(sessionId: string, take = 50): Promise<ConversationTurn[]> {
    const since = new Date(Date.now() - config.TRANSCRIPT_RETENTION_DAYS * 86_400_000);
    const turns = await this.db.conversationTurn.findMany({ where: { sessionId, createdAt: { gte: since } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take });
    return turns.reverse().map((turn) => conversationTurn.parse(turn));
  }

  async turn(userId: string, id: string, preferred: VoiceLanguage, file: AudioFile) {
    const session = await this.owned(userId, id);
    this.checkActive(session);
    if (!file || !/^audio\/(ogg|webm|mp4|mpeg|wav|x-wav|m4a|x-m4a)(;|$)/i.test(file.mimetype)) {
      throw new BadRequestException();
    }
    const { text, seconds } = await this.provider.transcribe(file, userId);
    if (!text) throw new BadRequestException('No speech was transcribed');
    const language = detectLanguage(text, preferred);
    const turn = { role: 'user' as const, text, language };
    const previous = await this.turns(id, 12);
    const prompt = await this.prompt(session);
    const reply = (await this.provider.reply(prompt + (language === 'es'
      ? '\nReply in Spanish for this turn and guide the learner back to English.'
      : '\nReply in English for this turn.'), [...previous, turn], userId)).trim().slice(0, 1500);
    const audio = await this.provider.speak(reply, false, userId);
    const assistant = { role: 'assistant' as const, text: reply, language };
    await this.db.$transaction(async (db) => {
      const accepted = await db.conversationSession.updateMany({ where: { id, userId, status: 'ACTIVE' },
        data: { verifiedSpeechSeconds: { increment: seconds }, spanishSwitches: { increment: language === 'es' && previous.at(-1)?.language !== 'es' ? 1 : 0 } } });
      if (!accepted.count) throw new ConflictException();
      const now = new Date();
      await db.conversationTurn.createMany({ data: [
        { ...turn, sessionId: id, createdAt: now },
        { ...assistant, sessionId: id, createdAt: new Date(now.getTime() + 1) },
      ] });
    });
    return { turns: [turn, assistant], ...audio };
  }

  async repeat(userId: string, id: string) {
    const session = await this.owned(userId, id);
    this.checkActive(session);
    const last = (await this.turns(id, 8)).reverse().find(({ role }) => role === 'assistant');
    if (!last) throw new NotFoundException();
    return this.provider.speak(last.text, true, userId);
  }

  async finish(userId: string, id: string, incoming: ConversationTurn[]) {
    const session = await this.owned(userId, id);
    if (session.status === 'COMPLETED') return this.detail(userId, id);
    const now = new Date();
    const claim = await this.db.conversationSession.updateMany({
      where: { id, userId, OR: [{ status: 'ACTIVE' },
        { status: 'FINISHING', endedAt: { lt: new Date(now.getTime() - 120_000) } }] },
      data: { status: 'FINISHING', endedAt: now },
    });
    if (!claim.count) throw new ConflictException();
    this.evidence.stop(id);
    try {
      const stored = await this.turns(id);
      const turns = [...stored, ...incoming].slice(-60);
      const details = await this.provider.feedback(turns, userId);
      const elapsedSeconds = Math.max(0, Math.min(session.minutes * 60, Math.round((now.getTime() - session.startedAt.getTime()) / 1000)));
      const switches = incoming.filter((item, index) => item.role === 'user' && item.language === 'es'
        && incoming[index - 1]?.language !== 'es').length;
      await this.db.$transaction(async (db) => {
        const updated = await db.conversationSession.updateMany({ where: { id, userId, status: 'FINISHING', endedAt: now },
          data: { status: 'COMPLETED', effectiveSeconds: elapsedSeconds, spanishSwitches: { increment: switches } } });
        if (!updated.count) throw new ConflictException();
        if (turns.some(({ role }) => role === 'user')) {
          await recordCompanyMetric(db, { userId, kind: 'SESSION_TOTAL', quantity: 1, sourceKey: 'session-total:' + id });
          await recordCompanyMetric(db, { userId, kind: 'SESSION_SECONDS', quantity: elapsedSeconds, sourceKey: 'session-seconds:' + id });
        }
        const completed = await db.conversationSession.findUniqueOrThrow({ where: { id }, select: { verifiedSpeechSeconds: true } });
        const minutes = Math.floor(Math.min(completed.verifiedSpeechSeconds, elapsedSeconds) / 60);
        if (minutes > 0) {
          await recordActivity(db, { userId, kind: 'PRACTICE_MINUTE', quantity: minutes, sourceKey: 'voice-minutes:' + id });
          await recordActivity(db, { userId, kind: 'CONVERSATION_COMPLETE', quantity: 1, sourceKey: 'voice-complete:' + id });
        }
        if (incoming.length) await db.conversationTurn.createMany({
          data: incoming.map((turn, index) => ({ sessionId: id, ...turn, createdAt: new Date(now.getTime() + index) })),
        });
        await db.sessionFeedback.create({ data: { sessionId: id, details } });
        for (const vocabulary of details.terms) {
          const word = vocabulary.word.trim().toLowerCase();
          if (!word) continue;
          const term = await db.term.upsert({ where: { ownerId_word: { ownerId: userId, word } }, update: {},
            create: { ownerId: userId, word, translation: vocabulary.translation } });
          await db.userTerm.upsert({ where: { userId_termId: { userId, termId: term.id } }, update: {},
            create: { userId, termId: term.id, area: session.mode === 'EVERYDAY' ? 'EVERYDAY' : 'TECHNICAL' } });
        }
      });
      return this.detail(userId, id);
    } catch (error) {
      await this.db.conversationSession.updateMany({ where: { id, status: 'FINISHING', endedAt: now },
        data: { status: 'ACTIVE', endedAt: null } });
      throw error;
    }
  }

  history(userId: string) {
    return this.db.conversationSession.findMany({ where: { userId, status: 'COMPLETED' },
      orderBy: { startedAt: 'desc' }, take: 30,
      select: { id: true, topic: true, mode: true, startedAt: true, effectiveSeconds: true } });
  }

  async detail(userId: string, id: string) {
    const session = await this.owned(userId, id);
    const [turns, feedback] = await Promise.all([
      this.turns(id),
      this.db.sessionFeedback.findUnique({ where: { sessionId: id }, select: { details: true } }),
    ]);
    const { id: sessionId, topic, mode, startedAt, endedAt, effectiveSeconds, spanishSwitches, status } = session;
    return { id: sessionId, topic, mode, startedAt, endedAt, effectiveSeconds, spanishSwitches, status, turns, feedback: feedback?.details ?? null };
  }

  topics() { return sampleTopics; }
}

@Controller('conversations')
export class ConversationRoutes {
  constructor(@Inject(Conversations) private readonly conversations: Conversations, @Inject(Auth) private readonly auth: Auth) {}

  @Get()
  async history(@Headers('authorization') authorization?: string) {
    return this.conversations.history((await this.auth.identity(authorization)).id);
  }

  @Get('topics')
  async topics(@Headers('authorization') authorization?: string) {
    await this.auth.identity(authorization);
    return this.conversations.topics();
  }

  @Post()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async start(@Body() body: unknown, @Headers('authorization') authorization?: string) {
    return this.conversations.start((await this.auth.identity(authorization)).id, parse(sessionStart, body));
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    return this.conversations.detail((await this.auth.identity(authorization)).id, parse(uuidSchema, id));
  }

  @Post(':id/connect')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async connect(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    return this.conversations.connect((await this.auth.identity(authorization)).id, parse(uuidSchema, id));
  }

  @Post(':id/negotiate')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async negotiate(@Param('id') id: string, @Body() input: unknown, @Headers('authorization') authorization?: string) {
    const body = parse(z.object({
      secret: z.string().regex(/^[A-Za-z0-9._-]{8,512}$/), offer: z.string().startsWith('v=0').max(64000),
    }), input);
    return this.conversations.negotiate((await this.auth.identity(authorization)).id, parse(uuidSchema, id), body);
  }

  @Post(':id/turn')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 1 } }))
  async turn(@Param('id') id: string, @Body('language') language: unknown, @UploadedFile() file: AudioFile,
    @Headers('authorization') authorization?: string) {
    return this.conversations.turn((await this.auth.identity(authorization)).id, parse(uuidSchema, id),
      parse(turnLanguage, language), file);
  }

  @Post(':id/repeat')
  @HttpCode(200)
  async repeat(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    return this.conversations.repeat((await this.auth.identity(authorization)).id, parse(uuidSchema, id));
  }

  @Post(':id/finish')
  @HttpCode(200)
  async finish(@Param('id') id: string, @Body() input: unknown, @Headers('authorization') authorization?: string) {
    const { realtimeTurns } = parse(finishSession, input);
    return this.conversations.finish((await this.auth.identity(authorization)).id, parse(uuidSchema, id), realtimeTurns ?? []);
  }
}
