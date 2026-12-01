import {
  BadRequestException, Body, Controller, Get, Headers, HttpCode, Inject, Injectable,
  NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Query,
} from '@nestjs/common';
import type { NewsArticle, NewsSource } from '@prisma/client';
import { articleAdaptation, newsAction, newsLevel, sourceInput, uuidSchema, type Identity,
  type NewsAction, type NewsArticleView, type NewsLevel, type SourceInput } from '@start/types';
import type { ZodType } from 'zod';
import { requirePlatformAdmin } from './access';
import { OpenAiProvider } from './ai';
import { Auth } from './auth';
import { config } from './config';
import { Database } from './database';
import { readSource, sourceURL } from './news-reader';
import { relevance } from './news-ranking';

type Related = NewsArticle & { source: NewsSource };
function parse<T>(schema: ZodType<T>, input: unknown): T {
  const validated = schema.safeParse(input);
  if (!validated.success) throw new BadRequestException();
  return validated.data;
}

@Injectable()
export class News implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly working = new Set<string>();

  constructor(@Inject(Database) private readonly db: Database,
    @Inject(OpenAiProvider) private readonly ai: OpenAiProvider) {}

  onModuleInit() {
    if (!config.NEWS_ALLOWED_HOSTS || !config.OPENAI_API_KEY) return;
    this.timer = setInterval(() => { void this.refresh().catch(() => {}); }, config.NEWS_REFRESH_MINUTES * 60_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async refresh() {
    const sources = await this.db.newsSource.findMany({ where: { enabled: true, example: false }, take: 100 });
    for (const source of sources) await this.ingest(source);
  }

  private async ingest(source: NewsSource) {
    if (this.working.has(source.id)) return { inserted: 0 };
    this.working.add(source.id);
    let inserted = 0;
    let lastError: string | null = null;
    try {
      const feed = await readSource(source.url, source.kind);
      for (const item of feed.slice(0, 12)) {
        const exists = await this.db.newsArticle.findUnique({ where: { url: item.url }, select: { id: true } });
        if (exists) continue;
        const adaptation = await this.ai.adaptNews(item.title, item.excerpt);
        const result = await this.db.newsArticle.createMany({ skipDuplicates: true, data: [{
          sourceId: source.id, url: item.url, publishedAt: item.publishedAt, adaptation,
        }] });
        inserted += result.count;
      }
    } catch { lastError = 'Could not load or adapt feed'; }
    finally {
      this.working.delete(source.id);
      await this.db.newsSource.updateMany({ where: { id: source.id }, data: { lastChecked: new Date(), lastError } });
    }
    return { inserted, error: lastError };
  }

  sources(identity: Identity) {
    requirePlatformAdmin(identity);
    return this.db.newsSource.findMany({ orderBy: { name: 'asc' }, take: 100 });
  }

  source(identity: Identity, data: SourceInput, id?: string) {
    requirePlatformAdmin(identity);
    const url = sourceURL(data.url).toString();
    if (id) return this.db.newsSource.update({ where: { id, example: false }, data: { ...data, url } });
    return this.db.newsSource.create({ data: { ...data, url } });
  }

  async checkSource(identity: Identity, id: string) {
    requirePlatformAdmin(identity);
    const source = await this.db.newsSource.findFirst({ where: { id, example: false } });
    if (!source) throw new NotFoundException();
    return this.ingest(source);
  }

  private async get(id: string) {
    const found = await this.db.newsArticle.findFirst({
      where: { id, source: { OR: [{ example: true }, { enabled: true }] } },
      include: { source: true },
    });
    if (!found) throw new NotFoundException();
    return found;
  }

  private teams(userId: string) {
    return this.db.membership.findMany({ where: { userId, teamId: { not: null }, company: { active: true } },
      select: { teamId: true } }).then((results) => results.flatMap(({ teamId }) => teamId ? [teamId] : []));
  }

  private async readingLevel(userId: string, level?: NewsLevel): Promise<NewsLevel> {
    if (level) return level;
    const profile = await this.db.employeeProfile.findUnique({ where: { userId }, select: { selfLevel: true, estimatedLevel: true } });
    return ['B2', 'C1'].includes(profile?.estimatedLevel ?? profile?.selfLevel ?? '') ? 'B2' : 'B1';
  }

  private view(article: Related, level: NewsLevel, saved: boolean, shared: boolean): NewsArticleView {
    const content = articleAdaptation.parse(article.adaptation);
    return { id: article.id, url: article.url, source: article.source.name,
      publishedAt: article.publishedAt.toISOString(), reading: level === 'B1' ? content.b1 : content.b2,
      glossary: content.glossary, level, saved, shared, example: article.source.example };
  }

  async feed(userId: string, onlySaved: boolean, selected?: NewsLevel) {
    const [profile, all, history, teams, level] = await Promise.all([
      this.db.employeeProfile.findUnique({ where: { userId } }),
      this.db.newsArticle.findMany({ where: {
        source: { OR: [{ example: true }, { enabled: true }] },
        ...(onlySaved ? { interactions: { some: { userId, kind: 'SAVE' } } } : {}),
      }, orderBy: { publishedAt: 'desc' }, include: { source: true }, take: 60 }),
      this.db.newsInteraction.findMany({ where: { userId, kind: { in: ['SAVE', 'VIEW'] } },
        orderBy: { createdAt: 'desc' }, include: { article: true }, take: 100 }),
      this.teams(userId), this.readingLevel(userId, selected),
    ]);
    const shares = await this.db.newsShare.findMany({ where: { teamId: { in: teams }, articleId: { in: all.map(({ id }) => id) } } });
    const saved = new Set(history.filter(({ kind }) => kind === 'SAVE').map(({ articleId }) => articleId));
    const seen = new Set(history.filter(({ kind }) => kind === 'VIEW').map(({ articleId }) => articleId));
    const shared = new Set(shares.map(({ articleId }) => articleId));
    const inferred = history.slice(0, 12).flatMap(({ article }) => {
      const result = articleAdaptation.safeParse(article.adaptation);
      return result.success ? result.data.tags.slice(0, 3) : [];
    });
    const interests = [...new Set([...(profile?.technicalInterests ?? []), ...(profile?.sector ? [profile.sector] : []), ...inferred])];
    return all.map((article) => ({ article, score: relevance(articleAdaptation.parse(article.adaptation),
      profile?.specialty, interests, seen.has(article.id)) + (shared.has(article.id) ? 2 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 30)
      .map(({ article }) => this.view(article, level, onlySaved || saved.has(article.id), shared.has(article.id)));
  }

  async detail(userId: string, id: string, selected?: NewsLevel) {
    const [article, level, teams, save] = await Promise.all([
      this.get(id), this.readingLevel(userId, selected), this.teams(userId),
      this.db.newsInteraction.findUnique({ where: { userId_articleId_kind: { userId, articleId: id, kind: 'SAVE' } } }),
    ]);
    const share = await this.db.newsShare.findFirst({ where: { teamId: { in: teams }, articleId: id } });
    return this.view(article, level, !!save, !!share);
  }

  async action(userId: string, articleId: string, input: NewsAction) {
    const article = await this.get(articleId);
    if (input.action === 'UNSAVE') {
      await this.db.newsInteraction.deleteMany({ where: { userId, articleId, kind: 'SAVE' } });
      return;
    }
    if (input.action === 'SHARE') {
      const teams = await this.teams(userId);
      if (!teams.length) throw new BadRequestException('Team membership is required');
      await this.db.newsShare.createMany({ skipDuplicates: true, data: teams.map((teamId) => ({ articleId, teamId })) });
    }
    if (input.action === 'TERM') {
      const entry = articleAdaptation.parse(article.adaptation).glossary.find(({ word }) => word === input.word);
      if (!entry) throw new NotFoundException();
      const word = entry.word.toLowerCase();
      await this.db.$transaction(async (db) => {
        const term = await db.term.upsert({ where: { ownerId_word: { ownerId: userId, word } }, update: {},
          create: { ownerId: userId, word, translation: entry.translation } });
        await db.userTerm.upsert({ where: { userId_termId: { userId, termId: term.id } }, update: {}, create: { userId, termId: term.id } });
      });
    }
    await this.db.newsInteraction.upsert({
      where: { userId_articleId_kind: { userId, articleId, kind: input.action } }, update: {},
      create: { userId, articleId, kind: input.action },
    });
  }

  async audio(userId: string, id: string, selected?: NewsLevel) {
    const [article, level] = await Promise.all([this.get(id), this.readingLevel(userId, selected)]);
    const cache = await this.db.newsAudio.findUnique({ where: { articleId_level: { articleId: id, level } } });
    if (cache) return { audio: Buffer.from(cache.bytes).toString('base64'), contentType: cache.contentType };
    const adaptation = articleAdaptation.parse(article.adaptation);
    const result = await this.ai.speak(level === 'B1' ? adaptation.b1.summary : adaptation.b2.summary);
    await this.db.newsAudio.upsert({ where: { articleId_level: { articleId: id, level } },
      update: {}, create: { articleId: id, level, bytes: Buffer.from(result.audio, 'base64'), contentType: result.contentType } });
    return result;
  }
}

@Controller('news')
export class NewsRoutes {
  constructor(@Inject(News) private readonly news: News, @Inject(Auth) private readonly auth: Auth) {}

  @Get()
  async feed(@Query('saved') saved: string, @Query('level') level: string | undefined, @Headers('authorization') access?: string) {
    return this.news.feed((await this.auth.identity(access)).id, saved === '1', level === undefined ? undefined : parse(newsLevel, level));
  }

  @Get('sources')
  async sources(@Headers('authorization') access?: string) {
    return this.news.sources(await this.auth.identity(access));
  }

  @Post('sources')
  async newSource(@Body() body: unknown, @Headers('authorization') access?: string) {
    return this.news.source(await this.auth.identity(access), parse(sourceInput, body));
  }

  @Patch('sources/:id')
  async editSource(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    return this.news.source(await this.auth.identity(access), parse(sourceInput, body), parse(uuidSchema, id));
  }

  @Post('sources/:id/check')
  async refresh(@Param('id') id: string, @Headers('authorization') access?: string) {
    return this.news.checkSource(await this.auth.identity(access), parse(uuidSchema, id));
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Query('level') level: string | undefined, @Headers('authorization') access?: string) {
    return this.news.detail((await this.auth.identity(access)).id, parse(uuidSchema, id), level === undefined ? undefined : parse(newsLevel, level));
  }

  @Post(':id/action')
  @HttpCode(204)
  async action(@Param('id') id: string, @Body() body: unknown, @Headers('authorization') access?: string) {
    await this.news.action((await this.auth.identity(access)).id, parse(uuidSchema, id), parse(newsAction, body));
  }

  @Post(':id/audio')
  @HttpCode(200)
  async audio(@Param('id') id: string, @Body('level') level: unknown, @Headers('authorization') access?: string) {
    return this.news.audio((await this.auth.identity(access)).id, parse(uuidSchema, id), level === undefined ? undefined : parse(newsLevel, level));
  }
}
