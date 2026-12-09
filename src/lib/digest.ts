// 文摘：把 Kyle 给的整页 html 嵌进馆里。文章自己的 .wrap / .hero 和馆的同名类、以及馆的 *{margin:0} 不能碰在一起，所以文章样式全部挂在 .essay 下面。:root 上的颜色变量留在文档根上，深浅色脚本仍然写 documentElement 的 data-theme。

const SCOPE = '.essay';

// 馆已经有顶栏和页脚。这几条只修叠在一起之后的三件事：目录不再自己滚动、切换按钮不压住正文、文章栏不被收成 960px。
const FIX_CSS = `
${SCOPE} .wrap { max-width: none; }
${SCOPE} ul, ${SCOPE} ol { margin: 1em 0; }
${SCOPE} h2, ${SCOPE} h3, ${SCOPE} section[id] { scroll-margin-top: 84px; }
${SCOPE} nav.toc {
  top: 72px;
  height: auto;
  max-height: none;
  overflow: visible;
}
body:has(${SCOPE}) .foot { position: relative; z-index: 16; background: var(--c-bg); }
/* 馆的 .src / .src a 是晨报出处小标签，.pill 是馆里的小胶囊。文章里同名类是引用出处和行内标记，把馆的样式拨回去。 */
${SCOPE} .src { display: block; grid-column: auto; gap: normal; flex-wrap: nowrap; }
${SCOPE} .src a {
  font-size: inherit;
  color: var(--accent);
  background: transparent;
  border: 0;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  padding: 0;
  text-decoration: none;
}
${SCOPE} .src a:hover { color: var(--accent); border-bottom-color: var(--accent); }
${SCOPE} .pill { align-self: auto; border: 0; }
/* 正文里的长链接（整段网址）在窄屏上会把整页撑出横向滚动。目录自己的滚动已经拿掉，这里不要再多一条。 */
${SCOPE} a { overflow-wrap: anywhere; }
/* 按钮改回文档流，放在目录顶部，跟着目录一起走，不再固定在视口上盖住正文。 */
${SCOPE} .theme {
  position: static;
  display: inline-block;
  margin: 0 0 16px;
  right: auto;
  bottom: auto;
  top: auto;
  left: auto;
}
@media (max-width: 1100px) {
  /* 窄屏不显示目录，按钮排到正文后面、页脚前面，避免盖住字，封面仍在最上面。 */
  ${SCOPE} { display: flex; flex-direction: column; padding: 0 16px; }
  ${SCOPE} .wrap, ${SCOPE} nav.toc { display: contents; }
  ${SCOPE} nav.toc .t, ${SCOPE} nav.toc ol { display: none; }
  ${SCOPE} main { order: 1; }
  ${SCOPE} .theme {
    order: 2;
    display: block;
    width: max-content;
    max-width: calc(100% - 32px);
    margin: 8px 0 28px auto;
  }
}
`;

function splitTopLevel(sel: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  let quote = '';
  for (let k = 0; k < sel.length; k++) {
    const c = sel[k];
    if (quote) {
      cur += c;
      if (c === '\\' && k + 1 < sel.length) { cur += sel[++k]; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    if (c === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  return parts;
}

function prefixOne(sel: string): string {
  const s = sel.trim();
  if (!s) return '';
  // 深浅色变量写在 <html> 上，选择器保持 :root，脚本不用改
  if (s.startsWith(':root')) return s;
  if (s === 'html' || s.startsWith('html:') || s.startsWith('html[') || s.startsWith('html.') || s.startsWith('html#')) return s;
  if (s === '*') return `${SCOPE}, ${SCOPE} *`;
  if (s === 'body') return SCOPE;
  if (/^body(?=[.#[: >+~])/.test(s)) return SCOPE + s.slice(4);
  return `${SCOPE} ${s}`;
}

function prefixSelectorList(sel: string): string {
  return splitTopLevel(sel).map(prefixOne).filter(Boolean).join(', ');
}

// 只处理这批文章里会出现的写法：普通规则、@media/@supports。声明里的引号和注释不会被当成规则边界。
export function scopeEssayCss(css: string): string {
  let i = 0;
  let out = '';
  const n = css.length;

  const skipQuoted = (q: string) => {
    i++;
    while (i < n) {
      const c = css[i++];
      if (c === '\\' && i < n) { i++; continue; }
      if (c === q) return;
    }
  };

  while (i < n) {
    const c = css[i];
    if (/\s/.test(c)) { out += c; i++; continue; }
    if (c === '"' || c === "'") {
      const start = i;
      skipQuoted(c);
      out += css.slice(start, i);
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const j = end < 0 ? n : end + 2;
      out += css.slice(i, j);
      i = j;
      continue;
    }
    if (c === '@') {
      const start = i;
      let quote = '';
      while (i < n) {
        const ch = css[i];
        if (quote) {
          if (ch === '\\') { i += 2; continue; }
          if (ch === quote) quote = '';
          i++;
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
        if (ch === '/' && css[i + 1] === '*') {
          const end = css.indexOf('*/', i + 2);
          i = end < 0 ? n : end + 2;
          continue;
        }
        if (ch === '{' || ch === ';') break;
        i++;
      }
      const prelude = css.slice(start, i);
      if (css[i] === ';') { out += css.slice(start, ++i); continue; }
      if (css[i] !== '{') { out += css.slice(start); break; }
      i++;
      const innerStart = i;
      let depth = 1;
      quote = '';
      while (i < n && depth > 0) {
        const ch = css[i];
        if (quote) {
          if (ch === '\\') { i += 2; continue; }
          if (ch === quote) quote = '';
          i++;
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
        if (ch === '/' && css[i + 1] === '*') {
          const end = css.indexOf('*/', i + 2);
          i = end < 0 ? n : end + 2;
          continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        i++;
      }
      const inner = css.slice(innerStart, i - 1);
      const kind = prelude.trim();
      if (/^@(media|supports|document|layer)\b/i.test(kind)) out += `${prelude}{${scopeEssayCss(inner)}}`;
      else out += `${prelude}{${inner}}`;
      continue;
    }
    if (c === '{' || c === '}') { out += c; i++; continue; }

    const selStart = i;
    let quote = '';
    while (i < n) {
      const ch = css[i];
      if (quote) {
        if (ch === '\\') { i += 2; continue; }
        if (ch === quote) quote = '';
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
      if (ch === '{') break;
      i++;
    }
    const selector = css.slice(selStart, i);
    if (css[i] !== '{') { out += selector; break; }
    i++;
    const bodyStart = i;
    let depth = 1;
    quote = '';
    while (i < n && depth > 0) {
      const ch = css[i];
      if (quote) {
        if (ch === '\\') { i += 2; continue; }
        if (ch === quote) quote = '';
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    const body = css.slice(bodyStart, i - 1);
    out += `${prefixSelectorList(selector)}{${body}}`;
  }
  return out;
}

const TOC_OPEN = '<nav class="toc" id="toc">';

// 左右栏是文章自己的 .wrap { display:grid; grid-template-columns:260px minmax(0,780px) }。
// 有的稿子目录和正文都在，只是漏了包住它们的 <div class="wrap">。入库嵌页时补上这层，里面的字不动。
export function ensureEssayWrap(body: string): string {
  const tocAt = body.indexOf(TOC_OPEN);
  if (tocAt < 0 || wrapIsOpenBefore(body, tocAt)) return body;
  const mainClose = body.indexOf('</main>', tocAt);
  if (mainClose < 0) throw new Error('文摘有目录但找不到正文 </main>，无法补上左右栏包装');
  const mainEnd = mainClose + '</main>'.length;
  return `${body.slice(0, tocAt)}<div class="wrap">\n${body.slice(tocAt, mainEnd)}\n</div>${body.slice(mainEnd)}`;
}

function wrapIsOpenBefore(body: string, tocAt: number): boolean {
  const tokens = body.slice(0, tocAt).match(/<\/?div\b[^>]*>/gi) || [];
  const stack: boolean[] = [];
  for (const tag of tokens) {
    if (tag.startsWith('</')) { stack.pop(); continue; }
    stack.push(/\bclass\s*=\s*["'][^"']*\bwrap\b/.test(tag));
  }
  return stack.some(Boolean);
}

export function embedDigestArticle(html: string): { css: string; body: string; script: string } {
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  if (!head) throw new Error('文摘 html 缺少 <head>');
  const styles: string[] = [];
  head[1].replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_all, css: string) => {
    styles.push(css);
    return '';
  });
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (!bodyMatch) throw new Error('文摘 html 缺少 <body>');
  const scripts: string[] = [];
  let body = bodyMatch[1].replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_all, js: string) => {
    scripts.push(js);
    return '';
  }).trim();
  // 按钮原在文末并且 position:fixed，会压住正文。挪到目录里，文案不动，脚本仍用 id 找到它。
  const themeBtn = body.match(/<button class="theme" id="theme">[\s\S]*?<\/button>/);
  if (!themeBtn) throw new Error('文摘缺少切换深浅色按钮');
  body = body.replace(themeBtn[0], '');
  if (!body.includes(TOC_OPEN)) throw new Error('文摘缺少目录，无法安放切换按钮');
  body = body.replace(TOC_OPEN, `${TOC_OPEN}${themeBtn[0]}`);
  body = ensureEssayWrap(body);
  const script = scripts.join('\n;\n');
  if (body.includes('<script') || script.includes('</script') || script.includes('<script')) {
    throw new Error('文摘 html 的脚本无法原样嵌入');
  }
  const css = `${scopeEssayCss(styles.join('\n'))}\n${FIX_CSS}`;
  if (css.includes('</style')) throw new Error('文摘样式里含有 </style>');
  if (!body.includes('class="hero-cover"') || !body.includes('src="cover.png"')) {
    throw new Error('文摘缺少封面图（<img class="hero-cover" src="cover.png">）');
  }
  if (!body.includes('id="theme"')) throw new Error('文摘缺少切换深浅色按钮');
  return { css, body, script };
}

export function visibleDigest(tags: string[], tag: string): boolean {
  return !tag || tags.includes(tag);
}

// 知识库列表、条数、标签筛选，以及目录里的「知识库」分组，只收 listed 不为 false 的条目。
// listed: false 的文章页还在；首页和目录的「X 复盘」仍按 reviewSlug 从全部 items 里找，不受这一条影响。
export function listedDigest(item: { listed?: boolean }): boolean {
  return item.listed !== false;
}
