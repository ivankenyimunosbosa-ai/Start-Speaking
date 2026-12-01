import { randomInt } from 'node:crypto';
import {
  BadRequestException, Body, Controller, Get, Headers, HttpCode, Inject, Injectable, NotFoundException, Param, Post,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { quizAnswer, quizKind, quizStart, uuidSchema, type QuizAnswerInput, type QuizKind, type QuizStart,
  type QuizView } from '@start/types';
import type { ZodType } from 'zod';
import { OpenAiProvider } from './ai';
import { Auth } from './auth';
import { config } from './config';
import { Conversations } from './conversations';
import { Database } from './database';
import { News } from './news';
import { nextReview } from './review';
import { recordActivity } from './points';
import { recordCompanyMetric } from './company-metrics';

type Vocabulary = { termId: string; word: string; translation: string; area: string };
type Draft = { kind: QuizKind; prompt: string; options: string[]; correct: number; explanation: string };
const genericWords = ['weather forecast', 'meeting room', 'departure time', 'office chair', 'bus stop'];
const genericSpanish = ['previsión meteorológica', 'sala de reuniones', 'hora de salida', 'silla de oficina', 'parada de autobús'];
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const validated = schema.safeParse(input);
  if (!validated.success) throw new BadRequestException();
  return validated.data;
}

function deterministic(terms: Vocabulary[], index: number, kind: QuizKind): Draft {
  const item = terms[index % terms.length];
  const direction = kind === 'LISTEN' || kind === 'USAGE' || index % 2 === 0;
  const word = direction ? item.translation : item.word;
  const others = [...new Set([...terms.map((entry) => direction ? entry.translation : entry.word),
    ...(direction ? genericSpanish : genericWords)])].filter((choice) => choice.toLowerCase() !== word.toLowerCase()).slice(0, 3);
  const position = randomInt(4);
  others.splice(position, 0, word);
  return {
    kind: kind === 'LISTEN' ? kind : 'MEANING',
    prompt: kind === 'LISTEN' ? 'Escucha y elige su significado.' : direction
      ? '¿Qué significa «' + item.word + '»?' : '¿Cómo se dice «' + item.translation + '» en inglés?',
    options: others,
    correct: position,
    explanation: '«' + item.word + '» significa «' + item.translation + '».',
  };
}

const quizInclude = {
  attempt: { include: { answers: true } },
  questions: { orderBy: { position: 'asc' }, include: { term: { select: { word: true } } } },
} satisfies Prisma.QuizInclude;

@Injectable()
export class Quizzes {
  constructor(@Inject(Database) private readonly db: Database,
    @Inject(OpenAiProvider) private readonly ai: OpenAiProvider,
    @Inject(News) private readonly news: News,
    @Inject(Conversations) private readonly conversations: Conversations) {}

  private async context(userId: string, input: QuizStart) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId }, include: { profile: true } });
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: user.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const key = input.context === 'DAILY' ? 'DAILY:' + date : input.context + ':' + input.referenceId;
    return { key, level: user.profile?.estimatedLevel ?? user.profile?.selfLevel ?? 'B1' };
  }

  private async terms(userId: string, input: QuizStart): Promise<Vocabulary[]> {
    if (input.context === 'NEWS' && input.referenceId) {
      const reading = await this.news.detail(userId, input.referenceId);
      return this.db.$transaction(async (db) => {
        const words: Vocabulary[] = [];
        for (const entry of reading.glossary.slice(0, 5)) {
          const word = entry.word.toLowerCase();
          const term = await db.term.upsert({ where: { ownerId_word: { ownerId: userId, word } }, update: {},
            create: { ownerId: userId, word, translation: entry.translation } });
          await db.userTerm.upsert({ where: { userId_termId: { userId, termId: term.id } }, update: {}, create: { userId, termId: term.id } });
          words.push({ termId: term.id, word: term.word, translation: term.translation, area: 'TECHNICAL' });
        }
        return words;
      });
    }
    const session = input.context === 'SESSION' && input.referenceId
      ? await this.conversations.detail(userId, input.referenceId) : null;
    const vocabulary = session?.feedback as { terms?: { word: string }[] } | null | undefined;
    const restricted = session ? { word: { in: (vocabulary?.terms ?? []).map(({ word }) => word.trim().toLowerCase()) } } : {};
    const terms = await this.db.userTerm.findMany({
      where: { userId, term: restricted }, include: { term: true },
      orderBy: [{ nextReview: 'asc' }, { termId: 'asc' }], take: 10,
    });
    return terms.map(({ termId, term, area }) => ({ termId, word: term.word, translation: term.translation, area }));
  }

  async start(userId: string, input: QuizStart) {
    const { key, level } = await this.context(userId, input);
    const earlier = await this.db.quiz.findUnique({ where: { userId_sourceKey: { userId, sourceKey: key } }, select: { id: true } });
    if (earlier) return this.view(userId, earlier.id);
    const terms = await this.terms(userId, input);
    if (!terms.length) throw new NotFoundException('No vocabulary to review');
    const count = input.context === 'NEWS' ? Math.min(5, Math.max(3, terms.length)) : Math.min(10, Math.max(4, terms.length));
    const kinds: QuizKind[] = ['MEANING', 'FILL', 'USAGE', 'LISTEN'];
    const requests = Array.from({ length: count }, (_value, index) => {
      const term = terms[index % terms.length];
      return { index, kind: kinds[index % kinds.length], word: term.word, translation: term.translation, area: term.area };
    });
    const ai = config.OPENAI_API_KEY && config.OPENAI_TEXT_MODEL
      ? await this.ai.buildQuiz(requests, level, userId).catch(() => []) : [];
    const drafts = requests.map((request, index) => {
      const created = ai.find((item) => item.index === index && item.kind === request.kind && new Set(item.options).size === 4);
      const offlineKind = request.kind === 'LISTEN' && !config.OPENAI_TTS_MODEL ? 'MEANING' : request.kind;
      const item = created && (created.kind === 'FILL' || created.kind === 'USAGE')
        ? created : deterministic(terms, index, offlineKind);
      const term = terms[index % terms.length];
      return { termId: term.termId, area: term.area, position: index, kind: item.kind, prompt: item.prompt,
        options: item.options, correct: item.correct, explanation: item.explanation };
    });
    let id: string;
    try {
      const quiz = await this.db.quiz.create({ data: {
        userId, sourceKey: key, context: input.context, questions: { createMany: { data: drafts } }, attempt: { create: {} },
      } });
      id = quiz.id;
    } catch (error) {
      const concurrent = await this.db.quiz.findUnique({ where: { userId_sourceKey: { userId, sourceKey: key } }, select: { id: true } });
      if (!concurrent) throw error;
      id = concurrent.id;
    }
    if (input.context === 'NEWS' && input.referenceId) await this.news.action(userId, input.referenceId, { action: 'QUIZ' });
    return this.view(userId, id);
  }

  async view(userId: string, id: string): Promise<QuizView> {
    const quiz = await this.db.quiz.findFirst({ where: { id, userId }, include: quizInclude });
    if (!quiz?.attempt) throw new NotFoundException();
    const answers = new Map(quiz.attempt.answers.map((answer) => [answer.questionId, answer]));
    const areas = new Map<string, { area: string; correct: number; total: number }>();
    const review = new Set<string>();
    const questions = quiz.questions.map((question) => {
      const answer = answers.get(question.id);
      const area = areas.get(question.area) ?? { area: question.area, correct: 0, total: 0 };
      area.total++;
      if (answer?.correct) area.correct++;
      if (answer && !answer.correct) review.add(question.term.word);
      areas.set(question.area, area);
      return {
        id: question.id, kind: quizKind.parse(question.kind), prompt: question.prompt, options: question.options,
        answer: answer ? { option: answer.option, correct: answer.correct, right: question.correct, explanation: question.explanation } : null,
      };
    });
    return { id, questions, completed: !!quiz.attempt.completedAt,
      correct: quiz.attempt.answers.filter(({ correct }) => correct).length, areas: [...areas.values()], review: [...review] };
  }

  async answer(userId: string, id: string, input: QuizAnswerInput) {
    await this.db.$transaction(async (db) => {
      const quiz = await db.quiz.findFirst({ where: { id, userId }, include: { attempt: true, _count: { select: { questions: true } } } });
      if (!quiz?.attempt) throw new NotFoundException();
      const question = await db.quizQuestion.findFirst({ where: { id: input.questionId, quizId: id } });
      if (!question) throw new NotFoundException();
      const now = new Date();
      await db.quizAttempt.update({ where: { id: quiz.attempt.id }, data: { lastAnswerAt: now } });
      const correct = question.correct === input.option;
      const result = await db.quizAnswer.createMany({ skipDuplicates: true, data: [{
        attemptId: quiz.attempt.id, questionId: question.id, option: input.option, correct,
      }] });
      if (!result.count) return;
      const earlier = await db.quizAnswer.findFirst({ where: {
        attemptId: quiz.attempt.id, questionId: { not: question.id }, question: { termId: question.termId },
      }, select: { questionId: true } });
      if (!correct || !earlier) {
        const word = await db.userTerm.update({ where: { userId_termId: { userId, termId: question.termId } },
          data: { successes: { increment: 0 } } });
        await db.userTerm.update({ where: { userId_termId: { userId, termId: question.termId } },
          data: nextReview(word.successes, correct, now) });
      }
      if (correct) await recordActivity(db, { userId, kind: 'QUIZ_CORRECT', quantity: 1, sourceKey: 'quiz:' + quiz.id + ':' + question.id });
      const answered = await db.quizAnswer.count({ where: { attemptId: quiz.attempt.id } });
      if (answered === quiz._count.questions) {
        await recordCompanyMetric(db, { userId, kind: 'QUIZ_COMPLETE', quantity: 1, sourceKey: 'quiz-complete:' + id });
        await db.quizAttempt.update({ where: { id: quiz.attempt.id }, data: { completedAt: now } });
      }
    });
    return this.view(userId, id);
  }

  async listen(userId: string, id: string, questionId: string) {
    const question = await this.db.quizQuestion.findFirst({ where: { id: questionId, quizId: id, quiz: { userId }, kind: 'LISTEN' },
      include: { term: true } });
    if (!question) throw new NotFoundException();
    return this.ai.speak(question.term.word, true, userId);
  }
}

@Controller('quizzes')
export class QuizRoutes {
  constructor(@Inject(Quizzes) private readonly quizzes: Quizzes, @Inject(Auth) private readonly auth: Auth) {}

  @Post()
  async start(@Body() body: unknown, @Headers('authorization') access?: string) {
    return this.quizzes.start((await this.auth.identity(access)).id, parse(quizStart, body));
  }

  @Get(':id')
  async view(@Param('id') id: string, @Headers('authorization') access?: string) {
    return this.quizzes.view((await this.auth.identity(access)).id, parse(uuidSchema, id));
  }

  @Post(':id/answer')
  @HttpCode(200)
  async answer(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.quizzes.answer((await this.auth.identity(access)).id, parse(uuidSchema, id), parse(quizAnswer, body));
  }

  @Post(':id/listen/:questionId')
  @HttpCode(200)
  async listen(@Param('id') id: string, @Param('questionId') questionId: string, @Headers('authorization') access?: string) {
    return this.quizzes.listen((await this.auth.identity(access)).id, parse(uuidSchema, id), parse(uuidSchema, questionId));
  }
}
