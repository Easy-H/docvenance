// 문서 사이트의 지적하기 폼에서 받은 내용을 GitHub 이슈로 등록하는 접수처(Cloudflare Worker).
//
// 설정(wrangler.toml의 [vars]와 비밀 값)
//   GITHUB_TOKEN    비밀 값. 이슈를 만들 토큰(fine-grained, 대상 저장소의 Issues: Read and write)
//   ALLOWED_REPOS   이슈를 만들어도 되는 저장소, 쉼표로 구분
//   ALLOWED_ORIGINS 폼을 띄우는 사이트의 출처, 쉼표로 구분. 하위 도메인 자리에 *를 쓸 수 있다
//                   (예: https://*.github.io). 예전 이름 ALLOWED_ORIGIN도 읽는다.
//                   *.github.io 사이트는 저장소 주인의 사이트(<주인>.github.io)일 때만 그 저장소에 접수한다.
//   DRY_RUN         "1"이면 이슈를 만들지 않고 만들 내용을 응답으로 돌려준다(토큰 불필요)
// 요청 수 제한: wrangler.toml의 PER_IP(IP별), GLOBAL(전체) 바인딩

const LABEL = '지적';
const LIMITS = { title: 200, body: 10000, evidence: 5000, contact: 200, url: 500, doc: 300, request: 64 * 1024 };
// 사이트가 이 문서의 지적만 골라 보여 줄 수 있도록 이슈 본문에 원본 문서 경로를 숨겨 둔다.
const DOC_PATH = /^[^<>\n]+\.md$/;

const repos = (env) => String(env.ALLOWED_REPOS || '').split(',').map((s) => s.trim()).filter(Boolean);
const origins = (env) => String(env.ALLOWED_ORIGINS || env.ALLOWED_ORIGIN || '')
  .split(',').map((s) => s.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);

// 출처 패턴 하나와 비교한다. *는 하위 도메인 한 칸(점 없는 이름)만 대신한다.
function originMatches(pattern, value) {
  if (!pattern.includes('*')) return pattern === value;
  const re = new RegExp('^' + pattern.split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]+') + '$');
  return re.test(value);
}

function allowedOrigin(env, reqOrigin) {
  if (!reqOrigin) return null;
  const value = reqOrigin.toLowerCase();
  return origins(env).some((p) => originMatches(p, value)) ? reqOrigin : null;
}

function findRepo(env, name) {
  return repos(env).find((r) => r.toLowerCase() === String(name || '').toLowerCase());
}

// 요청이 그 저장소의 사이트 페이지에서 왔는지: <출처>/<저장소 이름>/...
// github.io 사이트는 저장소 주인의 사이트여야 한다(다른 계정의 github.io에서 남의 저장소로 보내지 못하게).
function pageBelongsTo(reqOrigin, pageUrl, repo) {
  const [owner, name] = repo.toLowerCase().split('/');
  const from = String(reqOrigin || '').toLowerCase();
  if (!from) return false;
  const host = from.replace(/^https?:\/\//, '');
  if (host.endsWith('.github.io') && host !== `${owner}.github.io`) return false;
  return String(pageUrl).toLowerCase().startsWith(`${from}/${name}/`);
}

// 본문의 @이름이 GitHub 알림을 보내지 않게 한다.
const noMention = (s) => s.replace(/@(?=[A-Za-z0-9_-])/g, '@\u200b');
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

export function buildIssue(input) {
  const title = oneLine(String(input.page_title || '')).slice(0, LIMITS.title) || '(제목 없음)';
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
  const doc = String(input.doc_path || '');
  if (doc && doc.length <= LIMITS.doc && DOC_PATH.test(doc) && !doc.includes('--')) parts.push('', `<!-- doc: ${doc} -->`);
  return { title: `[지적] ${title}`, body: parts.join('\n'), labels: [LABEL] };
}

export function validate(env, input, reqOrigin) {
  if (!input || typeof input !== 'object') return '잘못된 요청입니다.';
  if (input.website) return 'spam'; // 숨김 칸을 채운 봇
  const repo = findRepo(env, input.repo);
  if (!repo) return '접수하지 않는 저장소입니다.';
  if (!pageBelongsTo(reqOrigin, input.page_url || '', repo)) return '이 사이트의 페이지가 아닙니다.';
  const body = String(input.body || '').trim();
  if (!body) return '지적 내용을 적어 주세요.';
  if (body.length > LIMITS.body) return `지적 내용은 ${LIMITS.body}자까지입니다.`;
  if (String(input.evidence || '').length > LIMITS.evidence) return `근거 자료는 ${LIMITS.evidence}자까지입니다.`;
  if (String(input.contact || '').length > LIMITS.contact) return `연락처는 ${LIMITS.contact}자까지입니다.`;
  return null;
}

async function createIssue(env, repo, issue) {
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'research-site-relay',
    },
    body: JSON.stringify(issue),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).html_url;
}

function json(status, data, allowOrigin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
    headers['Vary'] = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const reqOrigin = request.headers.get('Origin');
    const allowed = allowedOrigin(env, reqOrigin);

    if (request.method === 'OPTIONS') {
      if (!allowed) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': allowed,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        },
      });
    }
    if (request.method === 'GET' && url.pathname === '/health') return json(200, { ok: true });
    if (request.method !== 'POST' || url.pathname !== '/submit') return json(404, { error: 'not found' });
    if (!allowed) return json(403, { error: '허용되지 않은 출처입니다.' });

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const perIp = env.PER_IP ? await env.PER_IP.limit({ key: ip }) : { success: true };
    const global = env.GLOBAL ? await env.GLOBAL.limit({ key: 'all' }) : { success: true };
    if (!perIp.success || !global.success) return json(429, { error: '잠시 뒤에 다시 보내 주세요.' }, allowed);

    const text = await request.text();
    if (text.length > LIMITS.request) return json(413, { error: '내용이 너무 깁니다.' }, allowed);
    let input;
    try { input = JSON.parse(text); } catch { return json(400, { error: '잘못된 요청입니다.' }, allowed); }

    const problem = validate(env, input, allowed);
    // 봇에게는 성공처럼 답한다.
    if (problem === 'spam') return json(200, { ok: true }, allowed);
    if (problem) return json(400, { error: problem }, allowed);

    const repo = findRepo(env, input.repo);
    const issue = buildIssue(input);
    if (env.DRY_RUN === '1') return json(200, { ok: true, dry_run: true, repo, issue }, allowed);
    if (!env.GITHUB_TOKEN) {
      console.error('GITHUB_TOKEN이 없습니다.');
      return json(503, { error: '접수처를 준비하고 있습니다.' }, allowed);
    }
    try {
      const issueUrl = await createIssue(env, repo, issue);
      console.log(`created ${issueUrl}`);
      return json(200, { ok: true, url: issueUrl }, allowed);
    } catch (e) {
      console.error(e.message);
      return json(502, { error: '접수하지 못했습니다. 잠시 뒤에 다시 보내 주세요.' }, allowed);
    }
  },
};
