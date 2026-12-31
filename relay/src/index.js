// 문서 사이트의 제안하기 폼에서 받은 내용을 GitHub 이슈로 등록하는 접수처(Cloudflare Worker).
//
// 설정(wrangler.toml의 [vars]와 비밀 값)
//   GITHUB_APP_ID   이슈를 만들 GitHub App의 App ID(또는 Client ID)
//   GITHUB_APP_PRIVATE_KEY  비밀 값. 그 앱의 개인 키(PKCS#8 PEM)
//   GITHUB_TOKEN    비밀 값. 앱을 쓰지 않거나 앱 인증이 실패했을 때 쓰는 토큰
//                   (fine-grained, 대상 저장소의 Issues: Read and write). 앱만 쓰면 없어도 된다
//   ALLOWED_REPOS   이슈를 만들어도 되는 저장소, 쉼표로 구분. 비우면 앱을 설치한 저장소를 모두 받는다.
//                   GITHUB_TOKEN은 여기에 적은 저장소에만 쓴다
//   ALLOWED_ORIGINS 폼을 띄우는 사이트의 출처, 쉼표로 구분. 하위 도메인 자리에 *를 쓸 수 있다
//                   (예: https://*.github.io). 예전 이름 ALLOWED_ORIGIN도 읽는다.
//                   *.github.io 사이트는 저장소 주인의 사이트(<주인>.github.io)일 때만 그 저장소에 접수한다.
//   DRY_RUN         "1"이면 이슈를 만들지 않고 만들 내용을 응답으로 돌려준다(토큰 불필요)
// 요청 수 제한: wrangler.toml의 PER_IP(IP별), PER_REPO(저장소별), GLOBAL(전체) 바인딩

const LABEL = '제안';
const LIMITS = { title: 200, body: 10000, evidence: 5000, contact: 200, url: 500, doc: 300, request: 64 * 1024 };
// 사이트가 이 문서의 제안만 골라 보여 줄 수 있도록 이슈 본문에 원본 문서 경로를 숨겨 둔다.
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

const REPO_NAME = /^[a-z0-9-]{1,39}\/(?!\.{1,2}$)[a-z0-9._-]{1,100}$/i;

function findRepo(env, name) {
  const value = String(name || '');
  const list = repos(env);
  if (list.length) return list.find((r) => r.toLowerCase() === value.toLowerCase());
  // 목록이 없으면 앱 설치 여부로 가린다. 이름은 API 주소에 들어가므로 형식을 확인한다.
  return hasApp(env) && REPO_NAME.test(value) ? value : undefined;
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
    '### 제안 내용',
    '',
    noMention(String(input.body).trim()),
  ];
  const evidence = String(input.evidence || '').trim();
  if (evidence) parts.push('', '### 근거 자료', '', noMention(evidence));
  const contact = String(input.contact || '').replace(/`/g, '').trim();
  if (input.consent === true && contact) {
    parts.push('', '### 연락처', '', `\`${contact}\` (제출자가 공개에 동의함)`);
  }
  parts.push('', '---', '', '_문서 사이트의 제안하기 폼으로 접수됨_');
  const doc = String(input.doc_path || '');
  if (doc && doc.length <= LIMITS.doc && DOC_PATH.test(doc) && !doc.includes('--')) parts.push('', `<!-- doc: ${doc} -->`);
  return { title: `[제안] ${title}`, body: parts.join('\n'), labels: [LABEL] };
}

export function validate(env, input, reqOrigin) {
  if (!input || typeof input !== 'object') return '잘못된 요청입니다.';
  if (input.website) return 'spam'; // 숨김 칸을 채운 봇
  const repo = findRepo(env, input.repo);
  if (!repo) return '접수하지 않는 저장소입니다.';
  if (!pageBelongsTo(reqOrigin, input.page_url || '', repo)) return '이 사이트의 페이지가 아닙니다.';
  const body = String(input.body || '').trim();
  if (!body) return '제안 내용을 적어 주세요.';
  if (body.length > LIMITS.body) return `제안 내용은 ${LIMITS.body}자까지입니다.`;
  if (String(input.evidence || '').length > LIMITS.evidence) return `근거 자료는 ${LIMITS.evidence}자까지입니다.`;
  if (String(input.contact || '').length > LIMITS.contact) return `연락처는 ${LIMITS.contact}자까지입니다.`;
  return null;
}

async function github(credential, method, path, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${credential}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'research-site-relay',
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    const error = new Error(`GitHub ${method} ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

const hasApp = (env) => Boolean(env.GITHUB_APP_ID && env.GITHUB_APP_PRIVATE_KEY);

const base64url = (bytes) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// 앱 자신을 증명하는 JWT. 설치 토큰을 받을 때만 쓴다.
async function appJwt(env) {
  const pem = env.GITHUB_APP_PRIVATE_KEY;
  if (!pem.includes('BEGIN PRIVATE KEY')) {
    throw new Error('GITHUB_APP_PRIVATE_KEY가 PKCS#8 형식이 아닙니다(docs/development/relay-setup.md의 openssl 명령으로 변환).');
  }
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\\n|\s/g, '')), (c) => c.charCodeAt(0));
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));
  // iat은 시계 오차를 감안해 1분 앞당긴다. exp는 GitHub 한도(10분) 안이어야 한다.
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iat: now - 60, exp: now + 540, iss: String(env.GITHUB_APP_ID) })}`;
  const signature = await crypto.subtle.sign(algorithm.name, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

// 저장소별 설치 토큰(1시간짜리). Worker 인스턴스가 살아 있는 동안 다시 쓴다.
const appTokens = new Map();

async function appToken(env, repo) {
  const cached = appTokens.get(repo);
  if (cached && cached.expires - Date.now() > 5 * 60 * 1000) return cached.token;
  const jwt = await appJwt(env);
  const { id } = await github(jwt, 'GET', `/repos/${repo}/installation`).catch((e) => {
    e.notInstalled = e.status === 404;
    throw e;
  });
  const { token, expires_at: expiresAt } = await github(jwt, 'POST', `/app/installations/${id}/access_tokens`, {
    repositories: [repo.split('/')[1]],
    permissions: { issues: 'write' },
  });
  appTokens.set(repo, { token, expires: Date.parse(expiresAt) });
  return token;
}

async function credentialFor(env, repo) {
  if (!hasApp(env)) return env.GITHUB_TOKEN;
  try {
    return await appToken(env, repo);
  } catch (e) {
    if (!env.GITHUB_TOKEN || !repos(env).length) throw e;
    console.error(`앱 인증 실패, GITHUB_TOKEN으로 접수: ${e.message}`);
    return env.GITHUB_TOKEN;
  }
}

async function createIssue(env, repo, issue) {
  const credential = await credentialFor(env, repo);
  try {
    return (await github(credential, 'POST', `/repos/${repo}/issues`, issue)).html_url;
  } catch (e) {
    appTokens.delete(repo); // 앱을 다시 설치하는 등으로 토큰이 무효가 됐을 수 있으니 다음에 새로 받는다
    throw e;
  }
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
    const perRepo = env.PER_REPO ? await env.PER_REPO.limit({ key: repo.toLowerCase() }) : { success: true };
    if (!perRepo.success) return json(429, { error: '잠시 뒤에 다시 보내 주세요.' }, allowed);
    const issue = buildIssue(input);
    if (env.DRY_RUN === '1') return json(200, { ok: true, dry_run: true, repo, issue }, allowed);
    if (!hasApp(env) && !env.GITHUB_TOKEN) {
      console.error('GitHub App 설정도 GITHUB_TOKEN도 없습니다.');
      return json(503, { error: '접수처를 준비하고 있습니다.' }, allowed);
    }
    try {
      const issueUrl = await createIssue(env, repo, issue);
      console.log(`created ${issueUrl}`);
      return json(200, { ok: true, url: issueUrl }, allowed);
    } catch (e) {
      console.error(e.message);
      if (e.notInstalled) return json(403, { error: '이 저장소에는 접수용 GitHub App이 설치되어 있지 않습니다.' }, allowed);
      return json(502, { error: '접수하지 못했습니다. 잠시 뒤에 다시 보내 주세요.' }, allowed);
    }
  },
};
