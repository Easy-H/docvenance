// 문서 사이트의 화면 동작: 테마, 목차 열기, 검색, 제안하기 모달과 이 문서에 들어온 제안 목록.
(function () {
  var body = document.body;
  var ROOT = body.dataset.root;
  var REPO = body.dataset.repo;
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

  // 뒤의 파일들이 함께 쓰는 것. 함수는 정의한 파일이 더한다.
  window.rsUi = { $: $, body: body, ROOT: ROOT, REPO: REPO, DOC: DOC };
})();
