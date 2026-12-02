#!/usr/bin/env node
/*
 * build-writing.mjs —— 把 content/posts/*.md 生成为新设计的博客页
 *
 * 用法：node build-writing.mjs
 * 产物：blog/index.html（三栏卡片列表）+ blog/<slug>.html（长文页）
 * 零依赖，只用 Node 自带模块。不要手改 blog/*.html，改 Markdown 再跑一次。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(ROOT, 'content', 'posts');
const OUT_DIR = path.join(ROOT, 'blog');

const SITE = { name: 'David Lee', email: 'hello@davidlee-lab.com' };

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const joinLine = (a, b) => (/[\u4e00-\u9fa5]$/.test(a) && /^[\u4e00-\u9fa5]/.test(b) ? a + b : a + ' ' + b);
const fixPath = (url) => {
  if (/^(https?:|mailto:|#|\/\/)/.test(url)) return url;
  if (url.startsWith('assets/') || url.startsWith('media/')) return '../' + url;
  return url;
};

function inline(text) {
  const codes = [];
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) =>
    `<img src="${fixPath(src)}" alt="${alt}"${title ? ` title="${title}"` : ''} loading="lazy">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, href, title) =>
    `<a href="${fixPath(href)}"${title ? ` title="${title}"` : ''}>${label}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
  return s;
}

function mdToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [];
  let i = 0;
  const flush = () => {
    if (!para.length) return;
    out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const lang = line.slice(3).trim();
      i++;
      const buf = [];
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      if (buf.length) out.push(`<pre><code${lang ? ` class="lang-${lang}"` : ''}>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    if (/^\s*$/.test(line)) { flush(); i++; continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`);
      i++;
      continue;
    }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }
    if (/^>\s?/.test(line)) {
      flush();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      const parts = buf.join('\n').split(/\n{2,}/).map((p) => `<p>${inline(p.split('\n').reduce(joinLine))}</p>`);
      out.push(`<blockquote>${parts.join('')}</blockquote>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      out.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      out.push(`<ol>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ol>`);
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flush();
  return out.join('\n');
}

/* ── front-matter ── */

function parsePost(file) {
  const raw = fs.readFileSync(path.join(SRC_DIR, file), 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  let body = raw;
  if (m) {
    body = raw.slice(m[0].length);
    let key = null;
    for (const line of m[1].split('\n')) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) {
        key = kv[1];
        meta[key] = kv[2].trim();
      } else if (/^\s+-\s+/.test(line) && key) {
        if (!Array.isArray(meta[key])) meta[key] = meta[key] ? [meta[key]] : [];
        meta[key].push(line.replace(/^\s+-\s+/, '').trim());
      }
    }
  }
  const slug = file.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
  return {
    slug,
    title: (meta.title || slug).replace(/[。！？…；，、\s]+$/, ''),
    date: meta.date || file.slice(0, 10),
    category: (meta.category || 'NOTE').toUpperCase(),
    description: trimLine(meta.description || '', 42),
    tags: Array.isArray(meta.tags) ? meta.tags : meta.tags ? [meta.tags] : [],
    html: mdToHtml(body),
    readMin: Math.max(1, Math.round(body.replace(/\s/g, '').length / 400)),
    body,
  };
}

/* ── 页面外壳 ── */

const CSS = `
  :root{
    --bg:#f5f5f7; --card:#ffffff; --text:#1d1d1f; --muted:#6e6e73; --faint:#86868b;
    --accent:#0071e3; --border:rgba(0,0,0,.06); --radius:22px;
  }
  *{box-sizing:border-box;margin:0;padding:0}
  body{
    font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
    background:var(--bg);color:var(--text);line-height:1.5;padding:20px 20px 64px;
    -webkit-font-smoothing:antialiased;
  }
  a{color:inherit;text-decoration:none}
  .container{max-width:1120px;margin:0 auto}

  header{height:80px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:0 6px;gap:16px;margin-bottom:6px}
  .logo{font-weight:700;font-size:1.5rem;letter-spacing:-.02em;justify-self:start}
  nav{display:flex;justify-content:center;gap:24px;align-items:center}
  nav a{color:var(--muted);font-size:1rem;transition:color .2s}
  nav a:hover{color:var(--text)}
  nav a[aria-current]{color:var(--text);text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:1.5px}
  .clock{
    justify-self:end;
    font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.82rem;color:var(--muted);
    background:#fff;border:1px solid var(--border);padding:5px 12px;border-radius:999px;
    display:inline-flex;align-items:center;gap:6px;white-space:nowrap
  }
  .clock i{width:6px;height:6px;border-radius:50%;background:#22c55e;display:block}

  /* ── 列表页（参照 marclou.com/newsletter：无卡片底、图 + 元信息 + 标题 + 摘要） ── */
  .page-head{padding:26px 6px 30px}
  .page-head h1{font-size:clamp(1.7rem,3vw,2.1rem);letter-spacing:-.03em;line-height:1.2}
  .page-head p{color:var(--muted);font-size:.95rem;margin-top:8px}

  .post-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}

  .post-card{display:flex;flex-direction:column}
  .cover{
    position:relative;aspect-ratio:1.9/1;border-radius:18px;overflow:hidden;
    display:flex;align-items:flex-end;padding:12px 14px;
    transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s ease;
  }
  .post-card:hover .cover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(0,0,0,.12)}
  .cover::after{
    content:'';position:absolute;inset:0;
    background:radial-gradient(circle at 82% 12%,rgba(255,255,255,.28),transparent 58%);
  }
  .cover .cat{
    position:relative;z-index:1;font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;
    color:rgba(255,255,255,.92);font-weight:600;
  }
  .c-design{background:linear-gradient(135deg,#5b7cfa 0%,#8f6bff 100%)}
  .c-building{background:linear-gradient(135deg,#0ea5e9 0%,#22c55e 100%)}
  .c-product{background:linear-gradient(135deg,#f59e0b 0%,#ef4444 100%)}
  .c-note{background:linear-gradient(135deg,#64748b 0%,#334155 100%)}

  .meta{
    display:flex;align-items:center;gap:14px;margin:14px 0 9px;
    font-size:.8rem;color:var(--faint);
  }
  .meta i{display:inline-flex;align-items:center;gap:5px;font-style:normal}
  .meta svg{width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}

  .post-title{
    font-size:1.08rem;font-weight:600;line-height:1.4;letter-spacing:-.015em;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    transition:color .2s;
  }
  .post-card:hover .post-title{color:var(--accent)}
  .desc{
    margin-top:9px;font-size:.93rem;line-height:1.62;color:var(--muted);
    display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
    text-wrap:pretty;
  }

  /* ── 文章页 ── */
  .article{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:44px 0;box-shadow:0 4px 18px rgba(0,0,0,.028)}
  .article-inner{max-width:720px;margin:0 auto;padding:0 32px}
  .article .kicker{font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);font-weight:600}
  .article h1{font-size:clamp(1.6rem,3vw,2.05rem);line-height:1.25;letter-spacing:-.03em;margin:10px 0 12px}
  .article .lead{color:var(--muted);font-size:1rem;line-height:1.65}
  .article .meta{margin:18px 0 26px;padding-bottom:22px;border-bottom:1px solid var(--border)}
  .article p{font-size:1.02rem;line-height:1.95;margin:0 0 20px;color:#2b2b2f}
  .article h2{font-size:1.22rem;margin:34px 0 14px;letter-spacing:-.01em}
  .article h3{font-size:1.06rem;margin:26px 0 12px}
  .article ul,.article ol{margin:0 0 20px 22px}
  .article li{font-size:1.02rem;line-height:1.9;margin-bottom:6px;color:#2b2b2f}
  .article blockquote{border-left:3px solid #d8d8dd;padding:2px 0 2px 18px;margin:0 0 20px;color:var(--muted)}
  .article img{max-width:100%;border-radius:14px;display:block;margin:24px 0}
  .article hr{border:0;border-top:1px solid var(--border);margin:30px 0}
  .article code{background:#f2f2f5;padding:2px 6px;border-radius:6px;font-size:.9em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .article pre{background:#1d1d1f;color:#f5f5f7;padding:16px 18px;border-radius:14px;overflow:auto;margin:0 0 22px}
  .article pre code{background:none;color:inherit;padding:0;font-size:.86rem;line-height:1.7}

  .back{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:.86rem;margin:22px 6px 0}
  .back:hover{color:var(--text)}

  footer{
    height:80px;display:flex;align-items:center;justify-content:center;color:var(--faint);
    font-size:.9rem;margin-top:56px;border-top:1px solid var(--border);padding-top:8px;
  }

  @media (max-width:960px){
    .post-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    .article-inner{padding:0 22px}
  }
  @media (max-width:620px){
    header{height:auto;padding:12px 0;flex-wrap:wrap}
    nav{display:none}
    .post-grid{grid-template-columns:1fr}
    .article{padding:28px 0}
  }
  @media (prefers-reduced-motion:reduce){
    *{transition:none!important;animation:none!important}
  }
`;

const clock = `
  <script>
    (function(){
      var el=document.getElementById('clock');
      if(!el) return;
      var tick=function(){
        el.textContent='SH '+new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
      };
      tick(); setInterval(tick,15000);
    })();
  </script>`;

const shell = (title, body, current) => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc('David Lee 的写作与思考：产品、设计与开发。')}" />
  <style>${CSS}</style>
</head>
<body>
  <div class="container">
    <header>
      <a class="logo" href="../index.html">David Lee</a>
      <nav>
        <a href="../index.html#products">独立产品</a>
        <a href="../index.html#aigc">AIGC 作品</a>
        <a href="index.html"${current === 'blog' ? ' aria-current="page"' : ''}>博客</a>
        <a href="../index.html#contact">联系</a>
      </nav>
      <div class="clock"><i></i><span id="clock">SH --:--</span></div>
    </header>

${body}

    <footer>© 2026 David Lee · Designed &amp; Built Solo in Shanghai</footer>
  </div>
${clock}
</body>
</html>
`;

/* 摘要按整句累加，装不下就停；结尾不留标点，也不补省略号 */
function trimLine(text, max) {
  const clean = text.replace(/\s+/g, ' ').trim();
  let out = '';
  for (const part of clean.split(/(?<=[。！？])/)) {
    const cand = (out + part).replace(/[。！？…；，、\s]+$/, '');
    if (cand.length <= max) out += part;
    else break;
  }
  out = out.replace(/[。！？…；，、\s]+$/, '');
  if (!out) {
    const head = clean.slice(0, max);
    const cut = Math.max(head.lastIndexOf('，'), head.lastIndexOf('、'), head.lastIndexOf('；'));
    out = (cut > max * 0.55 ? head.slice(0, cut) : head).replace(/[。！？…；，、\s]+$/, '');
  }
  return out;
}

const catClass = (c) => {
  const k = c.toLowerCase();
  if (k === 'design') return 'c-design';
  if (k === 'building') return 'c-building';
  if (k === 'product') return 'c-product';
  return 'c-note';
};

const fmtDate = (d) => {
  const [y, m, day] = d.split('-');
  return `${y}.${m}.${day}`;
};

function listPage(posts) {
  const cards = posts
    .map(
      (p) => `      <a class="post-card" href="${p.slug}.html">
        <div class="cover ${catClass(p.category)}"><span class="cat">${esc(p.category)}</span></div>
        <div class="meta">
          <i><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/></svg>${fmtDate(p.date)}</i>
          <i><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${p.readMin} 分钟</i>
        </div>
        <h2 class="post-title">${esc(p.title)}</h2>
        <p class="desc">${esc(p.description)}</p>
      </a>`
    )
    .join('\n');

  return shell(
    '博客 · David Lee',
    `    <div class="page-head">
      <h1>写作与思考</h1>
      <p>产品、设计、开发，还有一些正在发生的事。</p>
    </div>

    <main class="post-grid">
${cards}
    </main>
`,
    'blog'
  );
}

function articlePage(p) {
  return shell(
    `${p.title} · David Lee`,
    `    <article class="article">
      <div class="article-inner">
        <div class="kicker">${esc(p.category)}</div>
        <h1>${esc(p.title)}</h1>
        <p class="lead">${esc(p.description)}</p>
        <div class="meta"><span>${fmtDate(p.date)}</span><span>·</span><span>${p.tags.map(esc).join(' / ')}</span></div>
${p.html}
      </div>
    </article>
    <a class="back" href="index.html">← 返回列表</a>
`,
    'blog'
  );
}

/* ── 主流程 ── */

fs.mkdirSync(OUT_DIR, { recursive: true });
const files = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort().reverse();
const posts = files.map(parsePost);

fs.writeFileSync(path.join(OUT_DIR, 'index.html'), listPage(posts));
posts.forEach((p) => fs.writeFileSync(path.join(OUT_DIR, `${p.slug}.html`), articlePage(p)));

console.log(`生成 ${posts.length} 篇：`);
posts.forEach((p) => console.log(`  blog/${p.slug}.html  ${p.date}  ${p.title}`));
console.log('  blog/index.html');
