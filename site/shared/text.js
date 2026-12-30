// 여러 모듈이 함께 쓰는 글·주소·경로 함수.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { decodeHTML } from 'entities';
import YAML from 'yaml';

export const W = '\\p{L}\\p{N}_';  // 정규식에서 글자, 숫자, 밑줄. JavaScript의 \w에는 한글이 들지 않는다

/** 읽는 사람의 파일이 잘못되어 알려야 하는 것. 빌더 자체의 오류와 가린다. */
export class Problem extends Error {}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
export const esc = s => String(s).replace(/[&<>"']/g, c => ESCAPES[c]);
export const unesc = decodeHTML;

// 빌드한 HTML에서 파일을 가리키는 속성. 주소를 바꾸거나 모을 때는 모두 mapUrls를 쓴다. 속성을 빠뜨리면 옮긴 파일이 깨진다.
const URL_ATTR = /\b(href|src|poster|srcset)="([^"]*)"/g;
const SRCSET_URL = /([\s,]*)(\S*[^\s,])([^,]*)/g;  // 앞의 쉼표와 빈칸, 주소, 크기(1x, 640w)

/** 속성에 적힌 주소마다(srcset은 하나씩) next(주소, 속성)의 결과로 바꾼다. 주소는 적힌 그대로(HTML 이스케이프) 주고받고, 아무것도 돌려주지 않으면 그대로 둔다. */
export const mapUrls = (html, next) => html.replace(URL_ATTR, (_, attr, value) => {
  const one = url => next(url, attr) ?? url;
  return `${attr}="${attr === 'srcset' ? value.replace(SRCSET_URL, (_, before, url, after) => before + one(url) + after) : one(value)}"`;
});

export function urlsIn(html) {
  const found = [];
  mapUrls(html, url => { found.push(url); });
  return found;
}
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export const words = s => s.split(/\s+/).filter(Boolean);
export const squeeze = s => words(s).join(' ');

/** 처음 하나만 바꾼다. 바꿀 글의 $를 특별하게 읽지 않는다. */
export const replaceOnce = (s, from, to) => s.replace(from, () => to);

/** 글자 번호 순서. JavaScript의 기본 순서(UTF-16)는 확장 한자를 다르게 놓는다. */
export function compare(a, b) {
  const x = [...a], y = [...b];
  for (let i = 0; i < x.length && i < y.length; i++) {
    if (x[i] !== y[i]) return x[i].codePointAt(0) - y[i].codePointAt(0);
  }
  return x.length - y.length;
}

/** 여러 기준을 앞에서부터 견준다. */
export function compareAll(a, b) {
  for (let i = 0; i < a.length && i < b.length; i++) {
    const d = typeof a[i] === 'string' ? compare(a[i], b[i]) : a[i] - b[i];
    if (d) return d;
  }
  return a.length - b.length;
}

/** 주소에 쓸 수 없는 글자를 %로 바꾼다. safe의 글자는 그대로 둔다. */
export function quote(s, safe = '/') {
  return s.toWellFormed().replace(/[^A-Za-z0-9_.~-]/gu, c => safe.includes(c) ? c : [...Buffer.from(c)].map(b => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join(''));
}

export const unquote = s => s.replace(/(?:%[0-9a-f]{2})+/gi, m => Buffer.from(m.replaceAll('%', ''), 'hex').toString());

// 저장소와 사이트 안의 경로는 늘 /로 적고, 맨 위는 '.'이다.
export const normal = path => posix.normalize(path).replace(/(?<=.)\/$/, '');
export const join = (...parts) => normal(posix.join(...parts));
export const relative = (path, from) => posix.relative('/' + from, '/' + path) || '.';
export const parent = posix.dirname;
export const suffix = path => posix.extname(path).toLowerCase();

export const stripFootnoteMarks = s => s.replace(/<sup class="footnote-ref">.*?<\/sup>| <a [^>]*class="footnote-backref".*?<\/a>/g, '');
export const stripTags = s => unesc(s.replace(/<[^>]+>/g, ''));

/** GitHub의 제목 앵커 규칙: 소문자로, 글자·숫자·밑줄·하이픈·공백만 남기고, 공백을 하이픈으로. */
export const githubSlug = s => s.trim().toLowerCase().replace(new RegExp(`[^${W}\\- ]`, 'gu'), '').replaceAll(' ', '-');

/** 바깥 주소, 맨 위(/)에서 시작하는 주소인가. */
export const isOutside = url => /^([a-z][a-z0-9+.-]*:|\/)/i.test(url);

export function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Problem('UTF-8이 아닙니다');
  }
}

export const loose = bytes => new TextDecoder().decode(bytes);

export function readText(file) {
  try {
    return decode(readFileSync(file)).replace(/\r\n?/g, '\n');
  } catch (e) {
    throw e instanceof Problem ? new Problem(`${file}: ${e.message}`) : e;
  }
}

export function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    const line = e.message.match(/\(line (\d+)/)?.[1];
    throw new Problem(`JSON이 아닙니다: ${line ? `${line}행: ` : ''}${e.message}. 마지막 항목 뒤의 쉼표, 따옴표, 괄호를 확인하세요`);
  }
}

/** yes, no도 참과 거짓으로 읽는다(YAML 1.1). */
export const parseYaml = text => YAML.parse(text, { version: '1.1', uniqueKeys: false, logLevel: 'error' });

export const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);

/** GitHub Pages의 기본 주소. 끝에 /를 붙인다. 사용자·조직 사이트 저장소(<주인>.github.io)는 맨 위에 나온다. */
export function pagesUrl(repo) {
  const [owner, name] = repo.split('/'), host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}/` : `https://${host}/${name}/`;
}
