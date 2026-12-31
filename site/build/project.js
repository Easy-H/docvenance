// 빌드의 첫 단계: 설정과 문서를 읽고, 사이트의 주소와 목차를 정하고, 설정이 가리키는 파일을 확인한다.
import { readFileSync } from 'node:fs';
import { basename, join as path } from 'node:path';
import { filesFrom } from '../data/usage.js';
import * as corrections from '../editions/corrections.js';
import * as paper from '../output/paper.js';
import { compare, isOutside, normal, readText, suffix } from '../shared/text.js';
import { configAt, loadAliases, loadConfig } from './config.js';
import { plainTitle } from '../markdown/index.js';
import { h1, PREVIEW_IMAGE } from './meta.js';
import { Site } from './site.js';
import { checkPages, collect, readmeLinks, repoPlace } from './sources.js';
import { LANGUAGES, setLanguage } from '../shared/i18n.js';
import { splitTranslations } from './translations.js';

const list = v => typeof v === 'string' ? [v] : v;

/** configure.yaml을 읽고 문서를 모아 Site를 만든다. {cfg, site, mdList, other, front, sources, titles, rootUrl} */
export function loadProject({ docs, repo, isBeta, ref, legacy, lang, warn, notice }) {
  const cfg = loadConfig(docs, warn, notice, legacy), tm = cfg.time_machine, original = cfg.language;
  if (lang) setLanguage(cfg.language = lang);
  if (tm.enabled) notice('configure.yaml: time_machine은 없어졌습니다. 지난 판은 정식 판본으로 보고 비교합니다');

  const given = list(cfg.exclude), excluded = new Set();
  if (Array.isArray(given) && given.every(p => typeof p === 'string')) {
    for (const p of given) excluded.add(normal(p.replace(/^\//, '')).normalize('NFC'));  // 없는 것을 적어도 된다
    // 뺀 문서의 번역도 뺀다.
    for (const p of [...excluded].filter(p => p.endsWith('.md'))) {
      for (const l of LANGUAGES) if (l !== original) excluded.add(`${p.slice(0, -3)}.${l}.md`);
    }
  } else {
    warn(`${configAt(docs)('exclude')}exclude에는 파일이나 폴더의 경로를 목록으로 적습니다`, 'exclude: [AGENTS.md, drafts]');
  }
  const { md: all, other } = collect(docs, excluded), { mdList, translations } = splitTranslations(all, original);
  const front = new Map(), sources = new Map(), titles = new Map();
  for (const md of mdList) {
    const [data, text] = paper.frontMatter(readText(path(docs, translations.get(lang)?.get(md) ?? md)));
    front.set(md, data);
    sources.set(md, text);
    titles.set(md, plainTitle(h1(text) ?? '') || basename(md, '.md'));  // 목록, 검색, 탭 제목에 쓰므로 표시 없는 글로
  }
  const site = new Site(repo, repoPlace(docs), cfg, titles, mdList, other, { translations, original, lang });
  site.ref = ref;
  site.links = new Map([...readmeLinks(sources)].map(([dir, links]) => [dir, links.map(to => site.canon(to))]));
  const rootUrl = site.url;
  if (isBeta) site.url += 'beta/';
  if (lang) site.url += `${lang}/`;
  if (cfg.home) {
    site.home = normal(cfg.home);
    if (!site.md.has(site.home)) {
      warn(`${configAt(docs)('home')}home 문서 ${site.home}가 없습니다`, 'home: README.md처럼 저장소에 있는 문서의 경로를 적습니다');
      site.home = null;
    }
  }
  checkPages(site, mdList);
  if (!mdList.some(md => site.page(md) === '.')) notice('첫 화면이 없습니다. README.md를 만들거나 configure.yaml의 home에 첫 화면으로 쓸 문서를 적으세요');
  for (const h of cfg.nav.hide) if (!site.md.has(normal(h))) warn(`${configAt(docs)('nav', 'hide')}nav.hide의 ${h}가 없습니다`, '있는 문서의 경로를 적거나 목록에서 뺍니다. 예: hide: [notes.md]');
  for (const c of tm.hide_commits) {
    if (typeof c !== 'string' || !/^[0-9a-f]{7,40}$/i.test(c)) warn(`${configAt(docs)('time_machine', 'hide_commits')}time_machine.hide_commits에는 커밋 해시를 7자 이상, 따옴표로 감싸 적습니다: ${c}`);
  }
  return { cfg, site, mdList, other, front, sources, titles, rootUrl };
}

/** 설정이 가리키는 것: 정정과 철회, 사용자 CSS, 링크 미리보기의 공통 그림, 검색의 다른 표기. */
export function loadExtras({ docs, cfg, site, warn, notice }) {
  const { files } = site;
  const corrected = corrections.read(cfg.corrections, site.md, warn, configAt(docs)), about = Map.groupBy(corrected, c => c.doc);
  // 사용자 CSS와, 그 안에서 부르는 글꼴과 이미지. 판을 보관할 때 함께 담는다.
  let css = null;
  if (cfg.theme.css !== null) {
    const given = cfg.theme.css;
    if (typeof given !== 'string' || isOutside(given) || suffix(given) !== '.css') warn(`${configAt(docs)('theme', 'css')}theme.css에는 저장소 안의 .css 파일 하나를 적습니다`, 'css: style/custom.css');
    else if (!files.has(normal(given))) warn(`${configAt(docs)('theme', 'css')}theme.css 파일 ${given}가 없습니다(_나 .으로 시작하는 파일과 폴더는 사이트에 넣지 않습니다)`);
    else css = normal(given);
  }
  let image = null;
  if (cfg.image !== null) {
    const given = cfg.image;
    if (typeof given !== 'string' || isOutside(given) || !PREVIEW_IMAGE.test(given)) warn(`${configAt(docs)('image')}image에는 저장소 안의 PNG, JPG, GIF, WebP 파일 하나를 적습니다`, 'image: images/cover.png');
    else if (!files.has(normal(given))) warn(`${configAt(docs)('image')}image 파일 ${given}가 없습니다(_나 .으로 시작하는 파일과 폴더는 사이트에 넣지 않습니다)`);
    else image = normal(given);
  }
  const aliases = loadAliases(cfg.search_aliases, docs, warn, notice), aliasText = JSON.stringify(aliases);
  const cssFiles = css ? [...filesFrom([css], p => files.has(p), p => readFileSync(path(docs, p)))].sort(compare) : [];
  return { corrected, about, css, cssFiles, image, aliases, aliasText };
}
