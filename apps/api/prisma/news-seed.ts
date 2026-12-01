import type { PrismaClient } from '@prisma/client';
import type { ArticleAdaptation } from '@start/types';

const examples: { field: string; english: string; word: string; translation: string; summary: string; detailed: string }[] = [
  { field: 'civil', english: 'A new way to monitor bridges', word: 'strain gauge', translation: 'galga extensométrica',
    summary: 'A team tests small sensors on a model bridge. The sensors show how the bridge moves under a load.',
    detailed: 'In this fictional project, engineers attach strain gauges to a model bridge to compare measured deformation with their predictions.' },
  { field: 'mechanical', english: 'A workshop reduces heat loss', word: 'heat exchanger', translation: 'intercambiador de calor',
    summary: 'A workshop tests a system that collects heat from warm air. It uses this heat to warm incoming air.',
    detailed: 'In this fictional example, a heat exchanger recovers energy from exhaust air and transfers it to fresh air without mixing the streams.' },
  { field: 'software', english: 'A team tests its recovery plan', word: 'rollback', translation: 'reversión',
    summary: 'A software team makes a test change. It then returns to the previous version and checks that the service works.',
    detailed: 'In this fictional exercise, developers rehearse a rollback and measure how quickly they can restore the service after a release problem.' },
];

export async function seedNews(db: PrismaClient) {
  for (const [index, story] of examples.entries()) {
    const url = 'https://engineering-news.example.test/' + story.field;
    const source = await db.newsSource.upsert({
      where: { url: url + '/feed' }, update: {}, create: {
        name: 'Fuente de demostración · ' + story.field, kind: 'RSS', url: url + '/feed', example: true, enabled: false,
      },
    });
    const adaptation: ArticleAdaptation = {
      b1: { title: story.english, summary: story.summary },
      b2: { title: story.english, summary: story.detailed },
      glossary: [{ word: story.word, translation: story.translation }],
      specialties: [story.field], tags: [story.field],
    };
    await db.newsArticle.upsert({ where: { url }, update: {}, create: {
      url, sourceId: source.id, publishedAt: new Date(Date.UTC(2026, 10, 28 + index)), adaptation,
    } });
  }
}
