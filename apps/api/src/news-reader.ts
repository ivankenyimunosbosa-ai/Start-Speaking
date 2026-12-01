import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { createRequire } from 'node:module';
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { config } from './config';

const requireModule = createRequire(__filename);
const xml = requireModule('xml2js') as {
  parseStringPromise(input: string, options: { explicitArray: boolean; strict: boolean }): Promise<unknown>;
};
const asList = (value: unknown): unknown[] => Array.isArray(value) ? value : value === undefined ? [] : [value];
const clean = (value: unknown) => typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';

const item = z.object({
  title: z.unknown(), link: z.unknown(), description: z.unknown().optional(),
  summary: z.unknown().optional(), pubDate: z.unknown().optional(), published: z.unknown().optional(),
  publishedAt: z.unknown().optional(),
});
export type NewsItem = { title: string; url: string; excerpt: string; publishedAt: Date };

function allowedAddress(address: string) {
  const [a, b, c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 168 || (b === 0 && c <= 2)))
    || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
    || (a === 203 && b === 0 && c === 113));
}

export function sourceURL(input: string) {
  let url: URL;
  try { url = new URL(input); }
  catch { throw new BadRequestException('Invalid source URL'); }
  const allowed = config.NEWS_ALLOWED_HOSTS.split(',').map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed.includes(url.hostname)) {
    throw new BadRequestException('Source host is not configured');
  }
  return url;
}

async function download(url: URL) {
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  if (!addresses.length || addresses.some(({ address }) => !allowedAddress(address))) throw new Error('Unsafe address');
  const target = addresses[0].address;
  const limit = 512 * 1024;
  return new Promise<string>((resolve, reject) => {
    const request = get(url, { agent: false, family: 4, lookup: (_name, _options, callback) => callback(null, target, 4),
      signal: AbortSignal.timeout(7000), headers: { Accept: 'application/rss+xml, application/atom+xml, application/json, application/xml, text/xml' },
    }, (response) => {
      if (response.statusCode !== 200 || Number(response.headers['content-length'] ?? 0) > limit) {
        response.destroy();
        reject(new Error('Invalid source response'));
        return;
      }
      let length = 0;
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => {
        length += chunk.length;
        if (length > limit) { request.destroy(new Error('Source response is too large')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      response.on('error', reject);
    });
    request.on('error', reject);
  });
}

function link(raw: unknown) {
  const candidate = z.union([z.string(), z.object({ $: z.object({ href: z.string(), rel: z.string().optional() }) })]);
  const links = asList(raw).flatMap((value) => {
    const parsed = candidate.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
  const primary = links.find((value) => typeof value === 'object' && value.$.rel === 'alternate') ?? links[0];
  const direct = typeof primary === 'string' ? primary : primary?.$.href;
  if (typeof direct !== 'string') return undefined;
  try {
    const url = new URL(direct);
    if (url.protocol !== 'https:' || url.username || url.password || url.toString().length > 1500) return undefined;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
    return url.toString();
  } catch { return undefined; }
}

export async function readSource(value: string, kind: 'RSS' | 'JSON') {
  const source = sourceURL(value);
  const content = await download(source);
  if (kind === 'RSS' && /<!\s*DOCTYPE/i.test(content)) throw new Error('XML document types are disabled');
  const data = (kind === 'RSS' ? await xml.parseStringPromise(content, { explicitArray: false, strict: true })
    : JSON.parse(content)) as { rss?: { channel?: { item?: unknown } }; feed?: { entry?: unknown }; items?: unknown } | unknown[];
  const items = asList(Array.isArray(data) ? data : data.rss?.channel?.item ?? data.feed?.entry ?? data.items);
  return items.slice(0, 25).flatMap((row): NewsItem[] => {
    const parsed = item.safeParse(row);
    if (!parsed.success) return [];
    const { title, link: rawLink, description, summary, pubDate, published, publishedAt } = parsed.data;
    const url = link(rawLink);
    const heading = clean(title).slice(0, 240);
    const excerpt = clean(description ?? summary).slice(0, 600);
    if (!url || !heading || !excerpt) return [];
    const date = new Date(String(pubDate ?? published ?? publishedAt ?? ''));
    return [{ title: heading, url, excerpt, publishedAt: Number.isFinite(date.getTime()) ? date : new Date() }];
  });
}
