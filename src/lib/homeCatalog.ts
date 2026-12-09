// 全站左边缘目录。只读现有数据，不新开页面。
// 只留三组：知识库、X 精选、关于本馆。晨报和官方消息不进目录。
// 不看 PREVIEW：关于本馆在正式站首页也有，预览构建里只要数据在就放进目录。
// 文摘按人名分组。标签 Naval Ravikant 和「纳瓦尔」合成一组，组名用「纳瓦尔」。
// 人名按该名下最新一篇排；同一天则看 digest.json 里更靠前的那篇。组内新的在前，同一天保持文件顺序。
// 中英对照标题写成「中文 / English」。目录里只显示中文；英文仍放进搜索串，打英文也能找到，但不会跟在中文后面显示。
// X 精选下先是「X 复盘」（一篇，用 home.json 的 reviewSlug 去全部 digest.items 里找，listed: false 也算），再是「精选推文」。
// 知识库分组跳过 listed: false。复盘文可以只留在「X 复盘」，不进知识库。
// 精选推文只列到主题，顺序沿用 featured.json。点主题打开首页 #tweets，并用现有 ?topic= 选中该主题。不列单条推文。
// 关于本馆链到首页 #about，这样从别的页面也能回去。没有 /about/。
import digest from '../data/digest.json';
import featured from '../data/featured.json';
import home from '../data/home.json';
import { listedDigest } from './digest';

export type CatalogLink = { title: string; href: string; find: string; external?: boolean };
export type CatalogGroup = { label: string; links: CatalogLink[]; unit?: string };
export type CatalogSection = { id: string; label: string; href?: string; groups: CatalogGroup[] };

const PERSON_LABEL: Record<string, string> = {
  'Dan Koe': 'Dan Koe',
  'Addy Osmani': 'Addy Osmani',
  'Greg Isenberg': 'Greg Isenberg',
  'Naval Ravikant': '纳瓦尔',
  '纳瓦尔': '纳瓦尔',
  '土豆姐 (poteto)': '土豆姐 (poteto)',
  '凯尔': '凯尔',
};

type Essay = { index: number; date: string; title: string; find: string; slug: string; person: string };

function line(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

// 「中文 / English」取斜杠前的中文。没有这道分隔符的标题（如「如何致富（不靠运气）」）原样留下。
export function catalogTitle(raw: string): { title: string; find: string } {
  const full = line(raw);
  const m = full.match(/^(.*?)\s\/\s(.*)$/);
  if (!m) return { title: full, find: full.toLowerCase() };
  const title = m[1].trim();
  const en = m[2].trim();
  if (!title) return { title: full, find: full.toLowerCase() };
  return { title, find: `${title} ${en}`.toLowerCase() };
}

function personOf(tags: string[]): string | null {
  for (const tag of tags) {
    const label = PERSON_LABEL[tag];
    if (label) return label;
  }
  return null;
}

// 新的在前；同一天保持 digest.json 的先后（文件里更靠前的 index 更小）。
function byNewest(a: Essay, b: Essay): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.index - b.index;
}

function latest(rows: Essay[]): Essay {
  return rows.reduce((m, r) => (byNewest(r, m) < 0 ? r : m));
}

function withSlash(base: string): string {
  return base.endsWith('/') ? base : `${base}/`;
}

export function homeCatalog(base: string): CatalogSection[] {
  const b = withSlash(base);
  const sections: CatalogSection[] = [];

  const essays: Essay[] = [];
  (digest.items as { slug: string; title: string; date: string; tags?: string[]; listed?: boolean }[]).forEach((item, index) => {
    if (!listedDigest(item)) return;
    const person = personOf(item.tags || []);
    const titled = catalogTitle(item.title || '');
    if (person && titled.title) essays.push({ index, date: item.date, title: titled.title, find: titled.find, slug: item.slug, person });
  });
  const byPerson = new Map<string, Essay[]>();
  for (const row of essays) {
    const list = byPerson.get(row.person) || [];
    list.push(row);
    byPerson.set(row.person, list);
  }
  const people = [...byPerson.entries()].sort((a, c) => byNewest(latest(a[1]), latest(c[1])));
  if (people.length) {
    sections.push({
      id: 'digest',
      label: '知识库',
      groups: people.map(([label, rows]) => ({
        label,
        links: [...rows].sort(byNewest).map((r) => ({ title: r.title, find: r.find, href: `${b}digest/${r.slug}/` })),
      })),
    });
  }

  const featuredSec = (home.sections as {
    type?: string;
    id?: string;
    nav?: string;
    title?: string;
    reviewTitle?: string;
    reviewSlug?: string;
    tweetsTitle?: string;
    tweetsId?: string;
  }[]).find((s) => s.type === 'grid' && s.id === 'featured');
  const topics = ((featured as { topics?: { name: string; slug: string }[] }).topics) || [];
  const usedTopics = new Set(((featured as { items?: { topic?: string }[] }).items || []).map((p) => p.topic));
  const tweetsId = featuredSec?.tweetsId || 'tweets';
  const featuredGroups: CatalogGroup[] = [];
  const reviewItem = featuredSec?.reviewSlug
    ? (digest.items as { slug: string; title: string }[]).find((item) => item.slug === featuredSec.reviewSlug)
    : undefined;
  if (reviewItem) {
    const titled = catalogTitle(reviewItem.title || '');
    if (titled.title) {
      featuredGroups.push({
        label: featuredSec?.reviewTitle || 'X 复盘',
        links: [{ title: titled.title, find: titled.find, href: `${b}digest/${reviewItem.slug}/` }],
      });
    }
  }
  const featuredLinks = topics
    .filter((t) => t.name && t.slug && usedTopics.has(t.name))
    .map((t) => ({ title: t.name, find: t.name.toLowerCase(), href: `${b}?topic=${encodeURIComponent(t.slug)}#${tweetsId}` }));
  if (featuredLinks.length) featuredGroups.push({ label: featuredSec?.tweetsTitle || '精选推文', unit: '个主题', links: featuredLinks });
  if (featuredGroups.length) sections.push({ id: 'featured', label: featuredSec?.nav || featuredSec?.title || 'X 精选', groups: featuredGroups });

  // 关于本馆在首页 #about。组名本身就是链接，不再套一行重复的字。
  const about = (home.sections as { type?: string; id?: string; enabled?: boolean; nav?: string; title?: string }[])
    .find((s) => s.type === 'about' && s.enabled !== false && s.id);
  if (about?.id) {
    const title = about.nav || about.title || '关于本馆';
    sections.push({ id: 'about', label: title, href: `${b}#${about.id}`, groups: [] });
  }

  return sections;
}
