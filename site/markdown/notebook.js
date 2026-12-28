// Jupyter 노트북(.ipynb)을 글, 코드, 저장된 출력으로 보인다. 코드는 실행하지 않는다.
// 노트북 안의 HTML은 페이지를 망가뜨리거나 스크립트를 실행하지 못하게, 허용한 태그와 속성만 새로 써서 넣는다.
import MarkdownIt from 'markdown-it';
import dollarmath from './dollarmath.js';
import { esc, isObject, loose, parseJson, Problem, unesc } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

const LINES = 1000;  // 글 출력은 이만큼만 넣는다
const MD = new MarkdownIt('commonmark', { html: true, linkify: true }).enable(['table', 'strikethrough', 'linkify']).use(dollarmath);
MD.renderer.rules.math_block_label = MD.renderer.rules.math_block;
MD.validateLink = () => true;  // 주소는 clean이 거른다(data:와 attachment:를 받는다)

const set = s => new Set(s.split(' '));
const TAGS = set('p br hr b strong i em u s del ins sub sup small mark kbd code pre blockquote ul ol li dl dt dd a img table caption thead tbody tfoot tr th td div span details summary h1 h2 h3 h4 h5 h6');
const VOID = set('br hr img');
const DROP = set('script style iframe object embed template noscript noembed noframes svg math canvas video audio title head textarea select button xmp plaintext');  // 안의 내용까지 뺀다
const ACTIVE = /<(?:script|iframe|object|embed|svg|canvas|video|audio)\b/i;
const PART = /<!--[^]*?-->|<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</gi;
const ATTR = /([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
const IMAGE = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[a-z0-9+/=]+$/i;

/** 허용한 태그와 속성만 남긴 HTML. 닫지 않은 태그는 닫는다. link(주소, 속성 이름)은 노트북을 기준으로 한 상대 주소를 바꾸고, 없는 파일이면 null을 돌려준다. */
function clean(html, link) {
  const open = [];
  let out = '', from = 0;
  const address = (value, attr) => {
    const url = unesc(value).replace(/[\0-\x20\x7f]+/g, c => c === ' ' ? ' ' : '').trim();
    if (attr === 'src' && IMAGE.test(url)) return url;
    if (/^(https?:\/\/|mailto:)/i.test(url)) return url;
    return !url || url[0] === '#' || /^([a-z][a-z0-9+.-]*:|[/\\])/i.test(url) ? null : link(url, attr);
  };
  const attrs = (tag, text) => {
    let kept = '';
    for (const [, key, a, b, c] of text.matchAll(ATTR)) {
      const name = key.toLowerCase(), value = a ?? b ?? c ?? '';
      const keep = v => { kept += ` ${name}="${esc(v)}"`; };
      if (tag === 'a' && name === 'href' || tag === 'img' && name === 'src') {
        const url = address(value, name);
        if (url) keep(url);
      } else if (name === 'class') {
        if (/^(math inline|math block|language-[\w+#-]+)$/.test(value)) keep(value);
      } else if (name === 'style') {
        const align = value.match(/(?:^|;)\s*text-align:\s*(left|right|center)\b/i);
        if (align) kept += ` style="text-align:${align[1].toLowerCase()}"`;
      } else if (['alt', 'title'].includes(name)) keep(unesc(value));
      else if (['width', 'height'].includes(name) && tag === 'img' || ['colspan', 'rowspan', 'start'].includes(name)) {
        if (/^\d{1,4}$/.test(value)) keep(value);
      }
    }
    return kept;
  };
  for (PART.lastIndex = 0; ;) {
    PART.lastIndex = from;
    const m = PART.exec(html);
    if (!m) break;
    from = PART.lastIndex;
    const [whole, close, name, rest] = m;
    if (!name) {
      if (!whole.startsWith('<!--')) out += esc(unesc(whole));
      continue;
    }
    const tag = name.toLowerCase();
    if (DROP.has(tag)) {
      if (!close && !/\/\s*$/.test(rest)) {
        const end = html.slice(from).search(new RegExp(`</${tag}\\b`, 'i'));
        from = end < 0 ? html.length : from + end;
      }
      continue;
    }
    if (!TAGS.has(tag)) continue;
    // 노트북의 제목은 이 문서의 목차와 절이 아니다.
    const level = tag.match(/^h([1-6])$/)?.[1];
    if (close) {
      if (!open.some(o => o.tag === tag)) continue;
      for (let o; (o = open.pop());) {
        out += `</${o.as}>`;
        if (o.tag === tag) break;
      }
    } else if (VOID.has(tag)) {
      const kept = attrs(tag, rest);
      if (tag !== 'img' || kept.includes(' src="')) out += `<${tag}${kept}${tag === 'img' && !kept.includes(' alt="') ? ' alt=""' : ''}>`;
      else out += esc(unesc(rest.match(/\balt="([^"]*)"/)?.[1] ?? ''));  // 없는 이미지는 대체 글만 남긴다
    } else {
      const kept = level ? ` class="nb-h nb-h${level}" role="heading" aria-level="${level}"` : attrs(tag, rest);
      const as = level ? 'div' : tag === 'a' && !kept.includes(' href="') ? 'span' : tag;  // 주소를 뺀 링크는 글로 둔다
      open.push({ tag, as });
      out += `<${as}${kept}>`;
    }
  }
  return out + open.reverse().map(o => `</${o.as}>`).join('');
}

const text = v => Array.isArray(v) ? v.join('') : typeof v === 'string' ? v : '';

/** 터미널에 나온 글. 색을 정하는 문자를 빼고, 한 줄을 고쳐 쓴 것(진행 막대)은 마지막 모습만 남긴다. */
const plain = s => s.replace(/\x1b\][^\x07]*\x07|\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r+\n/g, '\n').replace(/[^\n]*\r(?=[^\n])/g, '').replace(/\r/g, '').replace(/[\0-\x08\x0b-\x1f]/g, '');

function pre(s, kind = '') {
  const lines = plain(s).replace(/\n+$/, '').split('\n');
  if (!lines.join('').trim()) return '';
  const more = lines.length > LINES ? `<p class="nb-note">${tr('code.truncated', { total: lines.length.toLocaleString('en-US'), shown: LINES.toLocaleString('en-US') })}</p>\n` : '';
  return `<pre class="nb-text${kind}">${esc(lines.slice(0, LINES).join('\n'))}</pre>\n${more}`;
}

function markdown(source, link) {
  // Jupyter는 $$ 없이 적은 수식 환경도 그린다.
  const s = source.replace(/(?<!\$\$\s*)^[ \t]*(\\begin\{((?:equation|align|gather|alignat)\*?)\}[^]*?\\end\{\2\})[ \t]*$/gm, (_, tex) => `$$\n${tex}\n$$`);
  return clean(MD.render(s), link);
}

/** 출력 하나. 같은 결과를 여러 형식으로 담고 있으면 이 페이지에서 가장 잘 보이는 것을 고른다. */
function output(o, link) {
  if (o.output_type === 'stream') return pre(text(o.text), o.name === 'stderr' ? ' nb-err' : '');
  if (o.output_type === 'error') return pre(text(o.traceback?.join?.('\n')) || `${o.ename}: ${o.evalue}`, ' nb-err');
  if (!isObject(o.data)) return '';
  const data = o.data, html = text(data['text/html']), active = ACTIVE.test(html);
  if (html && !active) {
    const shown = clean(html, link);
    if (/<img |[^\s<>][^<>]*(?:<|$)/.test(shown.replace(/<(?!img )[^>]*>/g, ' '))) return `<div class="nb-html">${shown}</div>\n`;
  }
  for (const type of ['image/svg+xml', 'image/png', 'image/jpeg', 'image/gif', 'image/webp']) {
    const raw = text(data[type]);
    if (!raw) continue;
    const src = `data:${type};base64,${type === 'image/svg+xml' ? Buffer.from(raw).toString('base64') : raw.replace(/\s+/g, '')}`;
    if (!IMAGE.test(src)) continue;
    const width = Number(o.metadata?.[type]?.width ?? o.metadata?.width);
    return `<p><img src="${src}" alt="${tr('code.output')}"${width > 0 && width < 10_000 ? ` width="${Math.round(width)}"` : ''}></p>\n`;
  }
  if (data['text/markdown']) return `<div class="nb-html">${markdown(text(data['text/markdown']), link)}</div>\n`;
  const latex = text(data['text/latex']).trim();
  if (latex) return markdown(/^(\$|\\begin)/.test(latex) ? latex : `$$\n${latex}\n$$`, link);
  const live = active || Object.keys(data).some(k => /^application\/(javascript|vnd\.(plotly|vega|vegalite|jupyter\.widget|bokehjs|holoviews))/.test(k));
  return pre(text(data['text/plain'])) + (live ? `<p class="nb-note">${tr('code.interactiveOmitted')}</p>\n` : '');
}

function cellHtml(cell, language, link) {
  const source = text(cell.source), hidden = cell.metadata?.jupyter ?? {};
  if (cell.cell_type === 'markdown') {
    const own = (url, attr) => {
      if (!url.startsWith('attachment:')) return link(url, attr);
      const found = Object.entries(cell.attachments?.[decode(url.slice(11))] ?? {})[0];
      const src = found && `data:${found[0]};base64,${text(found[1]).replace(/\s+/g, '')}`;
      return src && IMAGE.test(src) ? src : null;
    };
    const html = markdown(source.replace(/\]\(attachment:/g, '](./attachment:'), (url, attr) => own(url.replace(/^\.\/attachment:/, 'attachment:'), attr));
    return html.trim() ? `<div class="nb-md">${html}</div>\n` : '';
  }
  if (cell.cell_type !== 'code') return '';  // raw는 다른 도구에 넘기는 글이다
  const outs = [];
  for (const o of Array.isArray(cell.outputs) ? cell.outputs.filter(isObject) : []) {
    const last = outs.at(-1);  // 나눠 적힌 같은 출력은 잇는다
    if (o.output_type === 'stream' && last?.output_type === 'stream' && last.name === o.name) last.text = text(last.text) + text(o.text);
    else outs.push({ ...o });
  }
  const fold = (html, off, what) => html && off ? `<details><summary>${tr(what)}</summary>\n${html}</details>\n` : html;
  const n = Number.isInteger(cell.execution_count) ? `<span class="nb-n" aria-label="${tr('code.executionOrder', { n: cell.execution_count })}">[${cell.execution_count}]</span>` : '';
  const code = source.trim() ? `<div class="nb-in">${n}<pre><code${language ? ` class="language-${esc(language)}"` : ''}>${esc(source.replace(/\n+$/, ''))}\n</code></pre></div>\n` : '';
  const shown = outs.map(o => output(o, link)).join('');
  return fold(code, hidden.source_hidden, 'code.showCode') + fold(shown && `<div class="nb-out">\n${shown}</div>\n`, hidden.outputs_hidden, 'code.showOutput');
}

function decode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** name은 파일 이름, href는 내려받을 주소. 읽을 수 없으면 Problem을 낸다. */
export function render(data, name, href, link) {
  let book;
  try {
    book = parseJson(loose(data));
  } catch {
    throw new Problem('노트북이 아닙니다(JSON을 읽을 수 없습니다)');
  }
  if (!isObject(book) || !Array.isArray(book.cells)) throw new Problem('노트북이 아니거나 옛 형식입니다(nbformat 4로 저장하세요)');
  const language = String(book.metadata?.language_info?.name ?? book.metadata?.kernelspec?.language ?? '').toLowerCase().replace(/[^\w+#-]/g, '');
  const cells = book.cells.filter(isObject).map(c => cellHtml(c, language, link)).join('');
  if (!cells) throw new Problem('내용이 없습니다');
  // 주석 표시는 검색 색인(build/body.js)이 이 자리를 뺄 때 쓴다.
  return `<!--rs-nb--><div class="nb">\n${cells}</div><!--/rs-nb-->\n<div class="file-tools"><a href="${esc(href)}" download="${esc(name)}">${tr('notebook.download')}</a></div>\n`;
}
