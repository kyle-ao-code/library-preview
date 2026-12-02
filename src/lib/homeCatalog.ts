// 首页左边缘目录。只读现有数据，不新开页面。
// 顺序：文摘、馆藏、晨报、官方消息、关于本馆。某一栏没有数据就不出现。
// 不看 PREVIEW：晨报、官方消息、关于本馆在正式站首页也有，预览构建里只要数据在就放进目录。
// 文摘按人名分组。标签 Naval Ravikant 和「纳瓦尔」合成一组，组名用「纳瓦尔」。
// 人名按该名下最新一篇排；同一天则看 digest.json 里更靠前的那篇。组内新的在前，同一天保持文件顺序。
// 馆藏沿用 featured.json 的分类顺序，组内按发布时间新的在前，链到原帖。不按纯文字 / 图片 / 视频分。
import digest from '../data/digest.json';
import featured from '../data/featured.json';
import home from '../data/home.json';
import { announcements, md, morning, morningIssues, morningMeta } from '../data';

export type CatalogLink = { title: string; href: string; external?: boolean };
export type CatalogGroup = { label: string; links: CatalogLink[] };
export type CatalogSection = { id: string; label: string; groups: CatalogGroup[] };

const PERSON_LABEL: Record<string, string> = {
  'Dan Koe': 'Dan Koe',
  'Addy Osmani': 'Addy Osmani',
  'Naval Ravikant': '纳瓦尔',
  '纳瓦尔': '纳瓦尔',
  '土豆姐 (poteto)': '土豆姐 (poteto)',
};

type Essay = { index: number; date: string; title: string; slug: string; person: string };

function line(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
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
  (digest.items as { slug: string; title: string; date: string; tags?: string[] }[]).forEach((item, index) => {
    const person = personOf(item.tags || []);
    const title = line(item.title || '');
    if (person && title) essays.push({ index, date: item.date, title, slug: item.slug, person });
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
        links: [...rows].sort(byNewest).map((r) => ({ title: r.title, href: `${b}digest/${r.slug}/` })),
      })),
    });
  }

  const topics = ((featured as { topics?: { name: string }[] }).topics) || [];
  const posts = [...((featured as { items?: { topic?: string; text?: string; url?: string; created_at?: string }[] }).items || [])]
    .sort((a, c) => String(c.created_at || '').localeCompare(String(a.created_at || '')));
  const featuredGroups = topics
    .map((t) => ({
      label: t.name,
      links: posts
        .filter((p) => p.topic === t.name && p.url && line(p.text || ''))
        .map((p) => ({ title: line(p.text || ''), href: p.url as string, external: true })),
    }))
    .filter((g) => g.links.length > 0);
  if (featuredGroups.length) sections.push({ id: 'featured', label: '馆藏', groups: featuredGroups });

  const dates: string[] = morning.dates || [];
  const morningGroups = dates
    .map((date) => {
      const issue = morningIssues[date];
      const meta = morningMeta(date);
      const items = (issue?.items || []) as { title?: string }[];
      const no = meta?.issue_no;
      return {
        label: no != null ? `${md(date)} · 第 ${no} 期` : md(date),
        links: items
          .map((it, i) => ({ title: line(it.title || ''), href: `${b}morning/${date}/#i${String(i + 1).padStart(2, '0')}` }))
          .filter((l) => l.title),
      };
    })
    .filter((g) => g.links.length > 0);
  if (morningGroups.length) sections.push({ id: 'morning', label: '晨报', groups: morningGroups });

  const ann = ((announcements as { items?: { id: string; title_zh?: string; title_en?: string }[] }).items) || [];
  const annLinks = ann
    .map((a) => ({ title: line(a.title_zh || a.title_en || ''), href: `${b}announce/#${String(a.id).replace(':', '-')}` }))
    .filter((l) => l.title);
  if (annLinks.length) sections.push({ id: 'announce', label: '官方消息', groups: [{ label: '', links: annLinks }] });

  // 关于本馆在首页 #about，没有 /about/。previewOnly 不拿来隐藏这一条。
  const about = (home.sections as { type?: string; id?: string; enabled?: boolean; nav?: string; title?: string }[])
    .find((s) => s.type === 'about' && s.enabled !== false && s.id);
  if (about?.id) {
    const title = about.nav || about.title || '关于本馆';
    sections.push({ id: 'about', label: title, groups: [{ label: '', links: [{ title, href: `#${about.id}` }] }] });
  }

  return sections;
}
