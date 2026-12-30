// 문서 사이트의 화면 동작: 테마, 목차 열기, 검색, 제안하기 모달과 이 문서에 들어온 제안 목록.
(function () {
  var body = document.body;
  var ROOT = body.dataset.root;
  var REPO = body.dataset.repo;
  var ENDPOINT = body.dataset.endpoint;
  // 접수처(relay/src/index.js)가 돌려주는 말 → 키. 접수처는 언어를 모르고 한국어로 답한다.
  var RELAY_MESSAGES = {
    '잘못된 요청입니다.': 'relay.badRequest',
    '접수하지 않는 저장소입니다.': 'relay.notAccepted',
    '이 사이트의 페이지가 아닙니다.': 'relay.wrongPage',
    '허용되지 않은 출처입니다.': 'relay.origin',
    '잠시 뒤에 다시 보내 주세요.': 'relay.tryLater',
    '내용이 너무 깁니다.': 'relay.tooLong',
    '접수처를 준비하고 있습니다.': 'relay.notReady',
    '이 저장소에는 접수용 GitHub App이 설치되어 있지 않습니다.': 'relay.appMissing',
    '접수하지 못했습니다. 잠시 뒤에 다시 보내 주세요.': 'feedback.failed',
  };
  var VIA_GITHUB = body.dataset.fbVia === 'github-url'; // 접수처 없이 GitHub의 새 이슈 화면을 연다
  var DOC = body.dataset.doc;
  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  // ------------------------------------------------------------ 언어
  var languages = $('[data-lang-switch]');
  if (languages) {
    languages.addEventListener('change', function () { location.href = languages.value; });
    // 뒤로 돌아오면 고른 값이 남아 있으므로 이 페이지의 언어로 되돌린다.
    addEventListener('pageshow', function () {
      Array.prototype.forEach.call(languages.options, function (o) { o.selected = o.defaultSelected; });
    });
  }

  // ------------------------------------------------------------ 테마
  $('[data-theme-toggle]').addEventListener('click', function () {
    var root = document.documentElement;
    var dark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('rs-theme', root.dataset.theme);
    if (window.rsRenderMermaid) window.rsRenderMermaid();
    if (document.querySelector('.js-run')) window.rsRenderEmbeds();
  });
