// Release에 붙일 자료 묶음(ZIP)과 설명을 만든다. .github/workflows/release.yml이 부른다.
//
// - datapackage.json에 적은 파일만 담는다. 열 설명, 이용 조건, 인용 정보와 함께, 파일마다 크기와 해시를 적은 MANIFEST.json을 넣는다.
// - 작업 폴더가 아니라 지금 커밋의 내용을 담는다. 같은 커밋이면 언제 만들어도 같은 파일이 나온다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join as path } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import * as bib from '../data/bib.js';
import * as corrections from '../editions/corrections.js';
import { packedFiles } from '../data/datadict.js';
import { plainTitle } from '../markdown/index.js';
import { frontMatter } from './paper.js';
import { compare, isObject, loose, normal, parseYaml, Problem, sha256 } from '../shared/text.js';
import { git } from '../shared/gitlog.js';
import { placeText, review, scanAll } from '../data/usage.js';
import { setLanguage, tr } from '../shared/i18n.js';
import { splitTranslations } from '../build/translations.js';

const LEGAL = /^(licen[cs]e|copying|citation\.cff)/i, MANIFEST = 'MANIFEST.json';

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc32 = data => { let c = 0xffffffff; for (const b of data) c = CRC[(c ^ b) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };

/** [[경로, 내용]]을 ZIP으로. 시각은 모두 date다. */
export function zip(files, date) {
  if (files.length > 65_535 || files.reduce((n, [, data]) => n + data.length, 0) > 2 ** 32 - 2 ** 24) throw new Problem('자료 묶음은 파일 65,535개, 4GB까지입니다');
  const d = new Date(date), time = d.getUTCHours() << 11 | d.getUTCMinutes() << 5 | d.getUTCSeconds() >> 1, day = d.getUTCFullYear() - 1980 << 9 | d.getUTCMonth() + 1 << 5 | d.getUTCDate();
  const parts = [], list = [];
  let at = 0;
  for (const [name, data] of files) {
    const packed = deflateRawSync(data, { level: 9 }), small = packed.length < data.length, body = small ? packed : data, title = Buffer.from(name), h = Buffer.alloc(26);
    // 판 2.0, 이름은 UTF-8
    [20, 0x800, small ? 8 : 0, time, day].forEach((v, i) => h.writeUInt16LE(v, 2 * i));
    [crc32(data), body.length, data.length].forEach((v, i) => h.writeUInt32LE(v, 10 + 4 * i));
    h.writeUInt16LE(title.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(0o100644 * 2 ** 16, 6);
    tail.writeUInt32LE(at, 10);
    // Unix에서 만든 것으로 적는다. 아니면 macOS의 unzip이 한글 이름을 깨뜨린다.
    list.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), h, tail, title);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, title, body);
    at += 30 + title.length + body.length;
  }
  const index = Buffer.concat(list), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, index, end]);
}

/** 커밋 하나의 파일. {has, read, names} 경로는 문서 폴더에서 본 것이다. */
function treeOf(docs, sha) {
  const names = new Set(loose(git(docs, 'ls-tree', '-r', '-z', '--name-only', sha) ?? Buffer.alloc(0)).split('\0').filter(Boolean)), kept = new Map();
  const read = p => {
    if (!names.has(p)) return null;
    if (!kept.has(p)) kept.set(p, git(docs, 'show', `${sha}:./${p}`));
    return kept.get(p);
  };
  return { names, has: p => names.has(p), read };
}

const configOf = tree => {
  try {
    const raw = parseYaml(loose(tree.read('configure.yaml') ?? Buffer.alloc(0)));
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
};

/** out에 자료 묶음과 notes.md를 만든다. 묶을 자료가 없으면 notes.md만 만든다. {zip: 만든 파일 또는 null} */
export function bundle({ docs, repo, version, out }, notice = s => console.log(`알림: ${s}`)) {
  const [sha, date] = git(docs, 'log', '-1', '--format=%H %cI')?.toString().trim().split(' ') ?? [];
  if (!sha) throw new Problem('자료를 묶으려면 커밋한 git 저장소여야 합니다');
  const tree = treeOf(docs, sha), { files, missing, outside } = packedFiles([...tree.names], tree.read);
  if (missing.length) throw new Problem(`datapackage.json에 적은 파일이 커밋에 없습니다: ${missing.join(', ')}`);
  for (const u of outside) notice(`저장소 밖의 자료는 묶음에 넣지 않습니다: ${u}`);

  const found = new Map(files.map(p => [p, tree.read(p)]));
  if (files.length) {
    // 이용 조건과 인용 정보. 문서 폴더에 없으면 저장소 맨 위의 것을 넣는다.
    const top = [...tree.names].filter(p => LEGAL.test(p) && !p.includes('/'));
    for (const p of top) found.set(p, tree.read(p));
    if (!top.some(p => /^(licen|copying)/i.test(p))) {
      for (const p of loose(git(docs, 'ls-tree', '-z', '--name-only', '--full-tree', sha) ?? Buffer.alloc(0)).split('\0').filter(p => LEGAL.test(p) && !found.has(p))) {
        const data = git(docs, 'show', `${sha}:${p}`);
        if (data) found.set(p, data);
      }
    }
    if (found.has(MANIFEST)) throw new Problem(`${MANIFEST}는 묶음의 파일 목록이 쓰는 이름입니다. 자료의 이름을 바꾸세요`);
  }
  for (const [p, data] of found) {
    if (data.toString('latin1', 0, 23) === 'version https://git-lfs') throw new Problem(`Git LFS에 둔 파일은 묶을 수 없습니다. 저장소에 바로 올리거나 datapackage.json에서 빼세요: ${p}`);
  }

  const cfg = configOf(tree);
  setLanguage(cfg.language);
  const hidden = new Set([cfg.nav?.hide ?? []].flat().map(p => normal(String(p)))), titles = new Map();
  const { mdList: mds } = splitTranslations([...tree.names].filter(p => p.endsWith('.md') && !p.split('/').some(s => /^[._]/.test(s) || s === 'node_modules')), cfg.language ?? 'ko'), env = { bib: new Map() };
  for (const f of [cfg.bibliography ?? []].flat()) for (const [k, e] of bib.parse(loose(tree.read(normal(String(f))) ?? Buffer.alloc(0)))[0]) env.bib.set(k, e);
  for (const md of mds) titles.set(md, plainTitle(frontMatter(loose(tree.read(md)))[1].match(/^# (.*)$/m)?.[1].replace(/\[\^[^\]\s]+\]/g, '').trim() || basename(md, '.md')));
  const pages = scanAll(mds.filter(md => !hidden.has(md)), tree.has, tree.read, env, md => titles.get(md));
  const left = files.length ? [...new Set(pages.flatMap(d => d.uses.map(u => u.file)))].filter(f => !found.has(f)) : [];
  if (left.length) notice(`문서에 썼지만 datapackage.json에 적지 않아 묶음에 없는 자료: ${left.sort(compare).join(', ')}`);

  mkdirSync(out, { recursive: true });
  let made = null;
  if (files.length) {
    const list = [...found].sort(([a], [b]) => compare(a, b));
    const manifest = { repository: `https://github.com/${repo}`, version, commit: sha, date, files: list.map(([p, data]) => ({ path: p, bytes: data.length, sha256: sha256(data) })) };
    made = path(out, `${repo.split('/')[1]}-${version.replace(/[^\w.-]+/g, '-')}-data.zip`);
    writeFileSync(made, zip([...list, [MANIFEST, Buffer.from(JSON.stringify(manifest, null, 2) + '\n')]], date));
  } else notice('datapackage.json에 적은 자료가 없어 자료 묶음을 만들지 않습니다');
  writeFileSync(path(out, 'notes.md'), notes({ docs, sha, tree, files, cfg, hidden, titles, pages, env, made, bytes: [...found.values()].reduce((n, d) => n + d.length, 0) }));
  return { zip: made, files: [...found.keys()] };
}

/** Release의 설명. 앞 버전(가까운 태그) 뒤로 바뀐 자료, 그 자료를 쓴 절, 새 정정과 철회를 적는다. */
function notes({ docs, sha, tree, files, cfg, hidden, titles, pages, env, made, bytes }) {
  const out = [], code = p => `\`${p.replaceAll('`', '')}\``, md = s => s.replace(/[\\`*_[\]<>|]/g, '\\$&'), prev = git(docs, 'describe', '--tags', '--abbrev=0', '--exclude=edition/*', `${sha}^`)?.toString().trim();
  if (made) out.push(`## ${tr('bundle.title')}\n\n${tr('bundle.contents', { zip: code(basename(made)), count: files.length, size: size(bytes), manifest: code(MANIFEST), sha: sha.slice(0, 10) })}`);
  const old = prev ? treeOf(docs, prev) : null, was = new Set(old ? packedFiles([...old.names], old.read).files : []);
  if (old) {
    const rows = [...files.filter(p => !was.has(p)).map(p => `- ${tr('changes.added')}: ${code(p)}`), ...files.filter(p => was.has(p) && !old.read(p)?.equals(tree.read(p))).map(p => `- ${tr('changes.changed')}: ${code(p)}`),
      ...[...was].filter(p => !files.includes(p)).map(p => `- ${tr('bundle.dropped')}: ${code(p)}`)];
    if (rows.length) out.push(`## ${tr('bundle.changedSince', { version: prev })}\n\n${rows.join('\n')}`);
    const places = [...new Set((review(docs, prev, pages, env, tree.read).rows ?? []).filter(r => !r.lost).map(r => md(placeText(r))))];
    if (places.length) out.push(`${tr('bundle.whereUsed')}\n\n${places.map(p => `- ${p}`).join('\n')}`);
  }
  const listOf = (c, names) => corrections.read(c.corrections ?? [], names, () => {}), before = new Set(old ? listOf(configOf(old), new Set(old.names)).map(c => JSON.stringify(c)) : []);
  const news = listOf(cfg, tree.names).filter(c => !before.has(JSON.stringify(c)) && !hidden.has(c.doc));
  if (news.length) out.push(`## ${tr('corrections.title')}\n\n${news.map(c => `- ${tr(c.type === 'retraction' ? 'corrections.retraction' : 'corrections.correction')}(${c.date}): ${md(titles.get(c.doc) ?? c.doc)} — ${md(titles.get(c.notice) ?? c.notice)}`).join('\n')}`);
  return out.length ? out.join('\n\n') + '\n' : '';
}

const size = n => n < 1000 ? `${n}B` : n < 1e6 ? `${(n / 1000).toFixed(1)}KB` : `${(n / 1e6).toFixed(1)}MB`;
