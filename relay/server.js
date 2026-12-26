// 문서 사이트의 지적하기 폼에서 받은 내용을 GitHub 이슈로 등록하는 접수처.
// 의존성 없이 Node 내장 모듈만 쓴다.
//
// 환경 변수
//   GITHUB_TOKEN    이슈를 만들 토큰(fine-grained, 대상 저장소의 Issues: Read and write)
//   ALLOWED_REPOS   이슈를 만들어도 되는 저장소, 쉼표로 구분 (예: Easy-H/manchurian-expansion,Easy-H/old-and-new-school)
//   ALLOWED_ORIGIN  폼을 띄우는 사이트의 출처 (예: https://easy-h.github.io)
//   DRY_RUN         1이면 이슈를 만들지 않고 만들 내용을 응답으로 돌려준다(토큰 불필요)
//   PORT            Railway가 지정한다

import http from 'node:http';

const TOKEN = process.env.GITHUB_TOKEN || '';
const ALLOWED_REPOS = (process.env.ALLOWED_REPOS || '')
  .split(',').map((s) => s.trim()).filter(Boolean);
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').replace(/\/+$/, '');
const DRY_RUN = process.env.DRY_RUN === '1';
const PORT = Number(process.env.PORT || 8787);

const LABEL = '지적';
const LIMITS = { title: 200, body: 10000, evidence: 5000, contact: 200, url: 500 };

// IP별 10분에 5건, 서버 전체 1시간에 60건
const perIp = new Map();
const IP_WINDOW = 10 * 60 * 1000, IP_MAX = 5;
let globalHits = [];
const GLOBAL_WINDOW = 60 * 60 * 1000, GLOBAL_MAX = 60;

function rateLimited(ip) {
  const now = Date.now();
  globalHits = globalHits.filter((t) => now - t < GLOBAL_WINDOW);
  const hits = (perIp.get(ip) || []).filter((t) => now - t < IP_WINDOW);
  if (hits.length >= IP_MAX || globalHits.length >= GLOBAL_MAX) return true;
  hits.push(now); perIp.set(ip, hits); globalHits.push(now);
  return false;
}

function findRepo(name) {
  return ALLOWED_REPOS.find((r) => r.toLowerCase() === String(name || '').toLowerCase());
}

// 요청이 그 저장소의 사이트 페이지에서 왔는지: https://easy-h.github.io/<저장소 이름>/...
function pageBelongsTo(pageUrl, repo) {
  const prefix = `${ALLOWED_ORIGIN}/${repo.split('/')[1]}/`.toLowerCase();
  return String(pageUrl).toLowerCase().startsWith(prefix);
}

// 본문의 @이름이 GitHub 알림을 보내지 않게 한다.
const noMention = (s) => s.replace(/@(?=[A-Za-z0-9_-])/g, '@\u200b');
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

export function buildIssue(input) {
  const title = oneLine(input.page_title || '').slice(0, LIMITS.title) || '(제목 없음)';
  const pageUrl = String(input.page_url || '').slice(0, LIMITS.url);
  const parts = [
    `**대상 문서**: [${title.replace(/[[\]]/g, '')}](${pageUrl})`,
    '',
    '### 지적 내용',
    '',
    noMention(String(input.body).trim()),
  ];
  const evidence = String(input.evidence || '').trim();
  if (evidence) parts.push('', '### 근거 자료', '', noMention(evidence));
  const contact = String(input.contact || '').replace(/`/g, '').trim();
  if (input.consent === true && contact) {
    parts.push('', '### 연락처', '', `\`${contact}\` (제출자가 공개에 동의함)`);
  }
  parts.push('', '---', '', '_문서 사이트의 지적하기 폼으로 접수됨_');
  return { title: `[지적] ${title}`, body: parts.join('\n'), labels: [LABEL] };
}

export function validate(input) {
  if (!input || typeof input !== 'object') return '잘못된 요청입니다.';
  if (input.website) return 'spam'; // 숨김 칸을 채운 봇
  const repo = findRepo(input.repo);
  if (!repo) return '접수하지 않는 저장소입니다.';
  if (!pageBelongsTo(input.page_url || '', repo)) return '이 사이트의 페이지가 아닙니다.';
  const body = String(input.body || '').trim();
  if (!body) return '지적 내용을 적어 주세요.';
  if (body.length > LIMITS.body) return `지적 내용은 ${LIMITS.body}자까지입니다.`;
  if (String(input.evidence || '').length > LIMITS.evidence) return `근거 자료는 ${LIMITS.evidence}자까지입니다.`;
  if (String(input.contact || '').length > LIMITS.contact) return `연락처는 ${LIMITS.contact}자까지입니다.`;
  return null;
}

async function createIssue(repo, issue) {
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'research-site-relay',
    },
    body: JSON.stringify(issue),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).html_url;
}

function send(res, status, data, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (origin && origin === ALLOWED_ORIGIN) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

function readJson(req, max = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const path = (req.url || '').split('?')[0];

  if (req.method === 'OPTIONS') {
    res.writeHead(origin === ALLOWED_ORIGIN ? 204 : 403, origin === ALLOWED_ORIGIN ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : {});
    return res.end();
  }
  if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true });
  if (req.method !== 'POST' || path !== '/submit') return send(res, 404, { error: 'not found' });
  if (origin !== ALLOWED_ORIGIN) return send(res, 403, { error: '허용되지 않은 출처입니다.' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (rateLimited(ip)) return send(res, 429, { error: '잠시 뒤에 다시 보내 주세요.' }, origin);

  let input;
  try { input = await readJson(req); } catch { return send(res, 400, { error: '잘못된 요청입니다.' }, origin); }

  const problem = validate(input);
  // 봇에게는 성공처럼 답한다.
  if (problem === 'spam') return send(res, 200, { ok: true }, origin);
  if (problem) return send(res, 400, { error: problem }, origin);

  const repo = findRepo(input.repo);
  const issue = buildIssue(input);
  if (DRY_RUN) {
    console.log(JSON.stringify({ repo, ...issue }));
    return send(res, 200, { ok: true, dry_run: true, repo, issue }, origin);
  }
  try {
    const url = await createIssue(repo, issue);
    console.log(`created ${url}`);
    return send(res, 200, { ok: true, url }, origin);
  } catch (e) {
    console.error(e.message);
    return send(res, 502, { error: '접수하지 못했습니다. 잠시 뒤에 다시 보내 주세요.' }, origin);
  }
});

if (!DRY_RUN && !TOKEN) console.warn('GITHUB_TOKEN이 없습니다. 이슈를 만들 수 없습니다.');
if (!ALLOWED_ORIGIN) console.warn('ALLOWED_ORIGIN이 없습니다. 모든 요청을 거절합니다.');
server.listen(PORT, () => console.log(`relay listening on ${PORT} (repos: ${ALLOWED_REPOS.join(', ') || '없음'}${DRY_RUN ? ', dry run' : ''})`));
