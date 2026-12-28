// 앞 판과의 비교를 만들고 화면에 잇는다. 발행할 때 한 번만 한다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { table } from '../data/csvtable.js';
import { compareTables } from '../data/datadiff.js';
import { esc, quote, sha256 } from '../shared/text.js';
import { filesIn } from './archive.js';
import { read, write } from './common.js';
import { Diff, MAJOR } from './diff.js';
import { LANGUAGES, tr } from '../shared/i18n.js';

/** 앞 판과 견주어 tree에 <페이지>/_diff.json과 _data/<파일>.json을 만든다. 달라진 문서의 목록을 돌려준다. */
export function compare(folder, tree, before, after) {
  const old = new Map(Object.entries(before.detail.pages).map(([page, d]) => [d.md, { ...d, page }]));
  const data = new Map(), changes = [], from = before.version, to = after.version;
  for (const [file, now] of Object.entries(after.detail.data)) {
    const was = before.detail.data[file];
    if (was?.hash === now.hash) continue;
    let compared = null;
    if (was && /\.(csv|tsv|json)$/i.test(file) && !/\.v[lg]\.json$/i.test(file)) {
      const a = table(readFileSync(path(folder, was.path)), file), b = table(readFileSync(path(tree, file)), file);
      if (a && b) compared = compareTables(a, b, [was.key, now.key]);
    }
    data.set(file, { how: was ? 'changed' : 'added', compared });
    if (compared) write(path(tree, `_data/${sha256(file).slice(0, 12)}.json`), JSON.stringify({ file: file.split('/').at(-1), more: false, versions: [{ sha: after.commit, date: after.date, title: `${from} → ${to}`, ...compared }] }));
  }
  const rows = [];
  for (const [page, now] of Object.entries(after.detail.pages)) {
    const was = old.get(now.md);
    old.delete(now.md);
    if (!was) {
      rows.push({ how: 'added', page, title: now.title });
      continue;
    }
    const diff = new Diff(was.body, now.body);
    if (diff.same) continue;
    const major = diff.ratio > MAJOR;
    write(path(tree, page, '_diff.json'), JSON.stringify({ from, to, major, ...(!major && { html: diff.html }) }));
    rows.push({ how: 'changed', page, title: now.title, was: was.page, diff: true });
  }
  for (const d of old.values()) rows.push({ how: 'removed', title: d.title, was: d.page });
  for (const [file, { how }] of data) {
    const pages = Object.entries(after.detail.pages).filter(([, d]) => d.data.includes(file)).map(([page, d]) => ({ page, title: d.title }));
    if (pages.length) changes.push({ file, how, pages });
  }
  return { from, rows, data: changes };
}

/** 판의 비교를 tree의 화면에 잇는다. 「앞 판과 비교」 버튼과, 표와 그래프의 「바뀐 값」 주소를 넣는다. */
export function linkCompare(tree, fromDir, libs) {
  const translated = file => LANGUAGES.some(l => file.startsWith(`${l}/`) && existsSync(path(tree, l, 'assets')));
  for (const file of filesIn(tree).filter(f => f.endsWith('index.html'))) {
    const at = path(tree, file), text = read(at), page = file === 'index.html' ? '' : file.slice(0, -'index.html'.length);
    const button = fromDir && existsSync(path(tree, page, '_diff.json'))
      ? `<button type="button" data-compare data-from="rs-top:v/${esc(fromDir)}/${esc(quote(page, '/'))}" data-libs="${esc(JSON.stringify(libs))}">${tr('editions.comparePrevious')}</button>` : '';
    const next = text.replace('<!--rs-compare-->', button)
      .replace(/ data-changes="([^"]*)"/g, (_, list) => {
        const found = list.split(' ').map(x => `_data/${x.slice('rs-data:'.length)}.json`).filter(f => existsSync(path(tree, f)));
        // 번역 페이지는 비교 기록이 없어 GitHub의 변경 이력으로 간다.
        return found.length && !translated(file) ? ` data-changes="${found.join(' ')}"` : '';
      });
    if (next !== text) writeFileSync(at, next);
  }
}
