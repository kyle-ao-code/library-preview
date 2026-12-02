// 全站侧边栏的目录。只读现有数据，不新开页面。
// 文摘按人名分组：Naval Ravikant 和「纳瓦尔」合成一组，组名用「纳瓦尔」。
// 人名按该名下最新一篇排（同一天则看 digest.json 里更靠前的那篇）；组内新的在前，同一天保持文件顺序。
// 馆藏沿用 featured.json 的分类顺序，组内按发布时间新的在前。条目链到原帖，站内没有馆藏详情页。
// 晨报、官方消息、关于本馆在首页是 previewOnly，正式构建不渲染。这三栏跟着首页走，避免链到没有的锚点或 404。
import digest from '../data/digest.json';
import featured from '../data/featured.json';
import { announcements, md, morning, morningIssues, morningMeta, sections as homeSections } from '../data';

export type DrawerLink = { title: string; href: string; external?: boolean };
export type DrawerGroup = { label: string; links: DrawerLink[] };
export type DrawerSection = { id: string; label: string; groups: DrawerGroup[] };

const PERSONS: { label: string; tags: string[] }[] = [
  { label: 'Dan Koe', tags: ['Dan Koe'] },
  { label: 'Addy Osmani', tags: ['Addy Osmani'] },
  { label: '纳瓦尔', tags: ['Naval Ravikant', '纳瓦尔'] },
  { label: '土豆姐 (poteto)', tags: ['土豆姐 (poteto)'] },
];

function personOf(tags: string[]): string | null {
  return PERSONS.find((p) => p.tags.some((t) => tags.includes(t)))?.label ?? null;
}

function line(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

type EssayRow = { i: number; date: string; title: string; slug: string; person: string };

function newest(rows: EssayRow[]): EssayRow {
  return rows.reduce((m, r) => (r.date > m.date || (r.date === m.date && r.i < m.i) ? r : m));
}

export function drawerSections(base: string): DrawerSection[] {
  const b = base.endsWith('/') ? base : `${base}/`;
  const sections: DrawerSection[] = [];

  const essays: EssayRow[] = [];
  (digest.items as { slug: string; title: string; date: string; tags: string[] }[]).forEach((item, i) => {
    const person = personOf(item.tags || []);
    if (person) essays.push({ i, date: item.date, title: item.title, slug: item.slug, person });
  });
  const byPerson = new Map<string, EssayRow[]>();
  for (const row of essays) {
    const list = byPerson.get(row.person) || [];
    list.push(row);
    byPerson.set(row.person, list);
  }
  const people = [...byPerson.entries()].sort((a, c) => {
    const an = newest(a[1]);
    const cn = newest(c[1]);
    if (an.date !== cn.date) return an.date < cn.date ? 1 : -1;
    return an.i - cn.i;
  });
  sections.push({
    id: 'digest',
    label: '文摘',
    groups: people.map(([label, rows]) => ({
      label,
      links: [...rows]
        .sort((a, c) => (a.date === c.date ? a.i - c.i : a.date < c.date ? 1 : -1))
        .map((r) => ({ title: r.title, href: `${b}digest/${r.slug}/` })),
    })),
  });

  const topics = ((featured as { topics?: { name: string; slug: string }[] }).topics) || [];
  const posts = [...((featured as { items?: { topic?: string; text?: string; url?: string; created_at?: string }[] }).items || [])]
    .sort((a, c) => String(c.created_at || '').localeCompare(String(a.created_at || '')));
  sections.push({
    id: 'featured',
    label: '馆藏',
    groups: topics
      .map((t) => ({
        label: t.name,
        links: posts
          .filter((p) => p.topic === t.name && p.url && line(p.text || ''))
          .map((p) => ({ title: line(p.text || ''), href: p.url as string, external: true })),
      }))
      .filter((g) => g.links.length > 0),
  });

  if (__PREVIEW__) {
    const dates: string[] = morning.dates || [];
    sections.push({
      id: 'morning',
      label: '晨报',
      groups: dates
        .map((date) => {
          const issue = morningIssues[date];
          const meta = morningMeta(date);
          const items = (issue?.items || []) as { title?: string }[];
          return {
            label: meta?.issue_no ? `${md(date)} · 第 ${meta.issue_no} 期` : md(date),
            links: items
              .map((it, i) => ({ title: line(it.title || ''), href: `${b}morning/${date}/#i${String(i + 1).padStart(2, '0')}` }))
              .filter((l) => l.title),
          };
        })
        .filter((g) => g.links.length > 0),
    });

    const ann = ((announcements as { items?: { id: string; title_zh?: string; title_en?: string }[] }).items) || [];
    sections.push({
      id: 'announce',
      label: '官方消息',
      groups: [{
        label: '',
        links: ann
          .map((a) => ({ title: line(a.title_zh || a.title_en || ''), href: `${b}announce/#${String(a.id).replace(':', '-')}` }))
          .filter((l) => l.title),
      }],
    });
  }

  // 关于本馆在首页 #about，没有 /about/ 页。首页没渲染这块时，目录里也不放。
  const about = homeSections.find((s) => s.id === 'about');
  if (about) {
    sections.push({
      id: 'about',
      label: about.nav || '关于本馆',
      groups: [{ label: '', links: [{ title: about.nav || '关于本馆', href: `${b}#about` }] }],
    });
  }

  return sections.filter((s) => s.groups.some((g) => g.links.length > 0));
}
