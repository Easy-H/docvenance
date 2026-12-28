// 논문 메타데이터: 저자(소속, ORCID), DOI, 라이선스. 문서 맨 위의 YAML 머리말, configure.yaml, CITATION.cff 순서로 우선한다.
import { posix } from 'node:path';
import { esc, isObject, parseYaml } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

const CC = new Set(['BY', 'BY-SA', 'BY-NC', 'BY-ND', 'BY-NC-SA', 'BY-NC-ND']);
const OTHER = {
  'cc0-1.0': ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/deed.ko'],
  'mit': ['MIT', 'https://opensource.org/license/mit'],
  'apache-2.0': ['Apache 2.0', 'https://www.apache.org/licenses/LICENSE-2.0'],
};
export const bare = name => name.replace(/^[{}]+|[{}]+$/g, '');  // {국사편찬위원회}: 단체 이름

/** 문서 맨 위의 --- … --- 를 읽어 [머리말, 나머지 글]로 돌려준다. 행 번호가 바뀌지 않게 그 자리는 빈 줄로 둔다. */
export function frontMatter(text) {
  text = text.replace(/^\ufeff/, '');
  const m = text.match(/^---[ \t]*\r?\n([^]*?\n)---[ \t]*(?:\r?\n|$)/);
  if (!m) return [{}, text];
  let data;
  try {
    data = parseYaml(m[1]);
  } catch {
    return [{}, text];
  }
  if (!isObject(data)) return [{}, text];  // 가로줄로 시작하는 보통 문서
  return [data, '\n'.repeat(m[0].split('\n').length - 1) + text.slice(m[0].length)];
}

function orcidOk(s) {
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(s)) return false;
  let total = 0;
  for (const c of s.replaceAll('-', '').slice(0, -1)) total = (total + Number(c)) * 2;
  const check = (12 - total % 11) % 11;
  return s.at(-1) === (check === 10 ? 'X' : String(check));
}

/** {authors: [{name, orcid, affiliation}], doi, license: [이름, 주소] 또는 null} */
export function read(cfg, front, where, warn) {
  const pick = k => front[k] ?? cfg[k];
  const raw = pick('authors') || [];
  const authors = [];
  for (const one of Array.isArray(raw) ? raw : [raw]) {
    const a = isObject(one) ? one : { name: one };
    for (const k of Object.keys(a)) {
      if (!['name', 'orcid', 'affiliation'].includes(k)) warn(`${where}: authors의 알 수 없는 항목 ${k}`, 'name, orcid, affiliation만 적습니다');
    }
    if (!a.name) {
      warn(`${where}: authors에 name이 없습니다`, 'authors: [{name: 홍길동}]');
      continue;
    }
    let orcid = String(a.orcid || '').replace(/^https?:\/\/orcid\.org\//, '').toUpperCase();
    if (orcid && !orcidOk(orcid)) {
      warn(`${where}: ORCID가 잘못되었습니다: ${orcid}`, 'orcid: 0000-0002-1825-0097 (마지막 검사 숫자까지 확인합니다)');
      orcid = '';
    }
    authors.push({ name: String(a.name), orcid, affiliation: String(a.affiliation || '') });
  }
  let doi = String(pick('doi') || '').trim().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '');
  if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) {
    warn(`${where}: DOI가 잘못되었습니다: ${doi}`, 'doi: 10.5281/zenodo.1234567');
    doi = '';
  }
  const given = pick('license');
  let license = null;
  if (isObject(given)) {
    license = [String(given.name || given.url || ''), String(given.url || '')];
  } else if (given) {
    const text = String(given).trim();
    const m = text.match(/^CC[- ](BY(?:-NC)?(?:-SA|-ND)?)[- ](\d\.\d)$/i);
    const kind = m?.[1].toUpperCase();
    license = CC.has(kind) ? [`CC ${kind} ${m[2]}`, `https://creativecommons.org/licenses/${kind.toLowerCase()}/${m[2]}/deed.ko`]
      : OTHER[text.toLowerCase()] ?? [String(given), ''];
  }
  if (license?.[1] && !/^https?:\/\//.test(license[1])) {
    warn(`${where}: 라이선스 주소는 http(s)로 시작해야 합니다: ${license[1]}`, 'license: {name: 이름, url: https://example.com/license}');
    license = [license[0], ''];
  }
  return { authors, doi, license };
}

/** configure.yaml의 metadata에 적은 경로를 저장소 맨 위에서 본 것으로 바꾼다. prefix는 문서 폴더의 경로(끝에 /). 저장소 밖이면 null. */
export function metadataPath(prefix, ref) {
  const found = posix.normalize(prefix + ref);
  return posix.isAbsolute(ref) || found === '..' || found.startsWith('../') ? null : found;
}

/** CITATION.cff(https://citation-file-format.github.io)에서 configure.yaml과 같은 꼴의 {authors, doi, license}를 읽는다. 없는 항목은 넣지 않는다.
 *  이 빌더에 맞춰 쓴 파일이 아니므로, 잘못된 것은 알리기만 하고 뺀다. */
export function fromCff(text, notice, name = 'CITATION.cff') {
  let cff;
  try {
    cff = parseYaml(text);
  } catch (e) {
    notice(`${name}를 읽지 못했습니다: ${e.message.split('\n')[0]}`);
    return {};
  }
  if (!isObject(cff)) return {};
  const people = (Array.isArray(cff.authors) ? cff.authors : []).filter(isObject).map(a => {
    const given = String(a['given-names'] ?? ''), family = [a['name-particle'], a['family-names']].filter(Boolean).join(' ');
    // 한글과 한자 이름은 성을 앞에 붙여 쓴다.
    const eastern = /^[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(family + given);
    const person = eastern ? family + given : [given, family, a['name-suffix']].filter(Boolean).join(' ');
    return { name: a.name ? `{${a.name}}` : person || a.alias, orcid: a.orcid, affiliation: a.affiliation };
  });
  const license = Array.isArray(cff.license) ? cff.license.join(tr('list.or')) : cff.license;
  const ids = Array.isArray(cff.identifiers) ? cff.identifiers : [];
  const found = read({}, { authors: people, doi: cff.doi || ids.find(x => x?.type === 'doi')?.value, license: license || cff['license-url'] && { url: cff['license-url'] } }, name, notice);
  return {
    ...(found.authors.length && { authors: found.authors }), ...(found.doi && { doi: found.doi }),
    ...(found.license && { license: { name: found.license[0], url: found.license[1] } }),
  };
}

const outLink = (url, text, extra = '') => `<a href="${esc(url)}" target="_blank" rel="noopener${extra}">${esc(text)}</a>`;

/** 제목 아래의 저자 줄. */
export function byline(p) {
  if (!p.authors.length) return '';
  const one = a => `<span class="author">${esc(bare(a.name))}`
    + (a.affiliation ? ` <span class="affiliation">(${esc(a.affiliation)})</span>` : '')
    + (a.orcid ? ' ' + outLink(`https://orcid.org/${a.orcid}`, 'ORCID') : '') + '</span>';
  return `<div class="byline">${p.authors.map(one).join('')}</div>\n`;
}

/** 제목 아래 정보 줄에 더할 DOI와 라이선스. */
export function items(p) {
  const out = [];
  if (p.doi) out.push(outLink(`https://doi.org/${p.doi}`, `DOI ${p.doi}`));
  if (p.license) {
    const [name, url] = p.license;
    out.push(url ? outLink(url, name, ' license') : `<span>${esc(name)}</span>`);
  }
  return out;
}

/** 검색 엔진과 Zotero 같은 문헌 관리 도구가 읽는 정보. */
/** language는 그 문서를 쓴 언어다. */
export function head(p, title, url, date, language) {
  if (!p.authors.length && !p.doi && !p.license) return '';
  const tags = [['citation_title', title]];
  for (const a of p.authors) {
    tags.push(['citation_author', bare(a.name)]);
    if (a.affiliation) tags.push(['citation_author_institution', a.affiliation]);
    if (a.orcid) tags.push(['citation_author_orcid', `https://orcid.org/${a.orcid}`]);
  }
  if (date) tags.push(['citation_publication_date', date.replaceAll('-', '/')]);
  if (p.doi) tags.push(['citation_doi', p.doi]);
  tags.push(['citation_public_url', url], ['citation_language', language]);
  const data = { '@context': 'https://schema.org', '@type': 'ScholarlyArticle', headline: title, url, inLanguage: language };
  if (p.authors.length) {
    data.author = p.authors.map(a => ({
      '@type': a.name.startsWith('{') ? 'Organization' : 'Person', name: bare(a.name),
      ...(a.orcid && { '@id': `https://orcid.org/${a.orcid}` }),
      ...(a.affiliation && { affiliation: { '@type': 'Organization', name: a.affiliation } }),
    }));
  }
  if (date) data.dateModified = date;
  if (p.doi) data.identifier = `https://doi.org/${p.doi}`;
  if (p.license) data.license = p.license[1] || p.license[0];
  return '\n' + tags.map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`).join('\n')
    + `\n<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;
}
