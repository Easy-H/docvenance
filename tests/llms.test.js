// AI 도구가 읽는 llms.txt와 문서별 Markdown.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { publicMarkdown } from '../site/output/llms.js';
import { commit, maker, read, writeFiles } from './helpers.js';

test('주석을 빼고 링크만 바꾼다. 코드 안은 그대로 둔다', () => {
  const to = url => `새/${url}`;
  const source = '<!-- 메모 -->\n# 가\n\n[글](a.md "제목") ![그림](<b c.png>) `[코드](c.md) <!-- 남음 -->` \\[아님](d.md)\n\n'
    + '```\n[코드](e.md)\n<!-- 남음 -->\n```\n\n    [들여쓴 코드](f.md)\n\n[ref]: g.md\n[//]: # (숨긴 메모)\n\n<img src="h.png"> 글 <!-- 줄\n넘김 --> 뒤\n\n<!-- 닫지 않은 것\n비밀';
  const out = publicMarkdown(source, to);
  for (const kept of ['[글](새/a.md "제목")', '![그림](<새/b c.png>)', '`[코드](c.md) <!-- 남음 -->`', '\\[아님](d.md)', '[코드](e.md)\n<!-- 남음 -->',
    '    [들여쓴 코드](f.md)', '[ref]: 새/g.md', '<img src="새/h.png">', '글  뒤']) assert.ok(out.includes(kept), kept);
  for (const gone of ['메모', '줄\n넘김', '비밀']) assert.ok(!out.includes(gone), gone);
});

const FILES = {
  'README.md': '---\ndoi: 10.1234/x\n---\n# 인구 연구\n\n사료를 대조한 연구다.\n\n[분석](글/분석.md#결론)\n',
  '글/분석.md': '# 분석 [초안]\n\n<!-- 작성 메모 -->\n[표](../data/a.csv)를 본다[@k]. [처음](../README.md)\n',
  '거둠.md': '# 거둔 글\n\n틀린 결론.\n', '사유.md': '# 사유\n\n중복 집계.\n', '숨김.md': '# 숨김\n\n숨긴말 [표](data/b.csv)\n',
  'data/a.csv': 'x\n1\n', 'data/b.csv': 'x\n1\n', 'data/datapackage.json': '{"resources": [{"path": "a.csv", "schema": {"fields": [{"name": "x"}]}}]}',
  'r.bib': '@book{k, title={책}, author={홍길동}, year={2020}}\n', 'CITATION.cff': 'cff-version: 1.2.0\nauthors: [{family-names: 홍, given-names: 길동}]\n',
  'configure.yaml': 'bibliography: r.bib\nmetadata: CITATION.cff\nnav: {hide: [숨김.md]}\ncorrections:\n  - {doc: 거둠.md, type: retraction, date: 2026-01-02, notice: 사유.md}\n',
};

test('llms.txt와 문서별 Markdown을 만들고, 숨긴 문서는 색인과 검색에서 뺀다', async () => {
  const make = maker();
  let r = await make(FILES, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  const llms = read(r.out, 'llms.txt'), doc = read(r.out, '글/분석/index.md');

  assert.ok(llms.startsWith('# 인구 연구\n\n> 사료를 대조한 연구다.'));
  for (const url of [...llms.matchAll(/\]\(([^)]*)\)/g)].map(m => m[1])) {
    assert.ok(existsSync(join(r.out, decodeURIComponent(url), url.endsWith('/') ? 'index.html' : '')), url);
  }
  assert.ok(llms.includes('[분석 \\[초안\\]](글/분석/index.md)') && llms.includes('](data/a.csv)') && llms.includes('](data/datapackage.json)') && llms.includes('](r.bib)'));
  assert.ok(llms.indexOf('## 철회된 문서') < llms.indexOf('[거둔 글]') && llms.includes('](_corrections/)'));
  assert.ok(!llms.includes('숨김') && !llms.includes('b.csv'));

  assert.ok(doc.startsWith('# 분석 [초안]\n\n> 웹 페이지: https://owner.github.io/repo/%EA%B8%80/%EB%B6%84%EC%84%9D/\n'));
  assert.ok(doc.includes('[표](../../data/a.csv)') && doc.includes('[처음](../../index.md)') && doc.includes('- [@k] 홍길동') && !doc.includes('작성 메모'));
  const home = read(r.out, 'index.md');
  assert.ok(home.includes('[분석](글/분석/index.md#결론)') && home.includes('DOI: https://doi.org/10.1234/x') && !home.includes('---'));
  assert.ok(read(r.out, '거둠/index.md').includes('**철회된 문서입니다** (2026-01-02). 사유: [사유](../사유/index.md)'));

  assert.ok(r.page('글/분석').includes('<link rel="alternate" type="text/markdown" href="index.md">\n<link rel="describedby" href="../../llms.txt">'));
  assert.ok(!read(r.out, 'assets/search.json').includes('숨긴말') && existsSync(join(r.out, '숨김/index.md')));

  r = await make({ 'llms.txt': '# 직접\n' }, ['--no-stills']);
  assert.equal(read(r.out, 'llms.txt'), '# 직접\n');
  assert.ok(r.said.includes('llms.txt를 직접 두었으므로') && existsSync(join(r.out, 'index.md')));

  r = await make({ 'configure.yaml': 'llms: false\n' }, ['--no-stills']);
  assert.ok(!existsSync(join(r.out, 'index.md')) && !r.page().includes('text/markdown'));
});

test('발행한 판의 Markdown은 그 판의 것이다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--no-stills', '--archive', archive];
  await make({ 'README.md': '# 가\n\n옛 글\n\n[표](a.csv)\n', 'a.csv': 'x\n1\n', 'configure.yaml': 'version: "1"\n' });
  commit(make.docs, '처음');
  await make({}, args);
  writeFiles(make.docs, { 'README.md': '# 가\n\n새 글\n' });
  commit(make.docs, '고침');
  const r = await make({}, args);
  assert.ok(read(archive, '1', 'index.html').includes('type="text/markdown" href="index.md"'));
  for (const file of [read(archive, '1', 'index.md'), read(r.out, 'index.md')]) assert.ok(file.includes('옛 글') && !file.includes('새 글'));
  assert.ok(read(r.out, 'beta/index.md').includes('새 글'));
});
