// 수식: 빌더가 span/div.math에 담아 둔 TeX를 KaTeX로 그린다. KaTeX는 수식이 있는 페이지에서만 불러온다.
window.rsRenderMath = function () {
  if (!window.katex) return;
  var chem = window.rsRenderMath;
  document.querySelectorAll('.math:not(.rendered)').forEach(function (el) {
    // 화학식(\\ce, \\pu)은 KaTeX의 mhchem 확장이 있어야 한다. 처음 나올 때 불러오고, 그 뒤에 그린다. 버전은 build.js의 KATEX와 맞춘다.
    if (chem.state !== 'done' && /\\(ce|pu)\s*\{/.test(el.textContent)) {
      if (chem.state) return;
      chem.state = 'loading';
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/katex@0.19.2/dist/contrib/mhchem.min.js';
      s.integrity = 'sha384-fB8BH//9nBzROkMUsu/Dr35jWHIbnKesUo9rW0hfEgw8mZGnkAyBAjKX9F98OVuo'; s.crossOrigin = 'anonymous';
      s.onload = s.onerror = function () { chem.state = 'done'; window.rsRenderMath(); };
      document.head.appendChild(s);
      return;
    }
    // $$...$$는 문단 안에 붙어 있어도(div.math.inline) 따로 한 줄 수식으로 그린다.
    var display = el.tagName === 'DIV';
    try {
      window.katex.render(el.textContent.trim(), el, { displayMode: display, throwOnError: false, output: 'htmlAndMathml' });
      el.classList.add('rendered');
    } catch (e) { /* 그리지 못하면 TeX 원문을 그대로 둔다 */ }
  });
};

// 차트 계열 색: 색각 이상에서도 이웃한 계열이 구분되도록 고른 순서의 8색(어두운 테마는 같은 색상을 어두운 배경에 맞춘 값)
window.rsPalette = function (dark) {
  return dark
    ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
    : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
};

// Mermaid: 빌더가 pre.mermaid에 담아 둔 원문을 그린다. Mermaid는 그런 블록이 있는 페이지에서만 불러온다.
// 테마를 바꾸면 원문으로 되돌려 그 테마 색으로 다시 그린다.
window.rsRenderMermaid = function () {
  if (!window.mermaid) return;
  var root = document.documentElement;
  var dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  var nodes = Array.prototype.slice.call(document.querySelectorAll('pre.mermaid'));
  nodes.forEach(function (el) {
    if (el.dataset.src === undefined) el.dataset.src = el.textContent;
    else { el.removeAttribute('data-processed'); el.textContent = el.dataset.src; }
  });
  document.querySelectorAll('.mermaid-print').forEach(function (el) { el.remove(); });
  var setTheme = function (dark) {
    var palette = window.rsPalette(dark).join(', ');
    window.mermaid.initialize({
      startOnLoad: false, theme: dark ? 'dark' : 'default', securityLevel: 'strict',
      themeVariables: { xyChart: { plotColorPalette: palette, backgroundColor: 'transparent' } },
    });
  };
  var turn = window.rsRenderMermaid.turn = (window.rsRenderMermaid.turn || 0) + 1;
  setTheme(dark);
  window.mermaid.run({ nodes: nodes }).catch(function () { /* 그리지 못한 블록은 원문을 그대로 둔다 */ }).then(function () {
    // 어두운 테마면 인쇄용으로 밝은 그림도 그려 둔다. 인쇄가 시작된 뒤에는 새로 그릴 틈이 없다.
    if (!dark || turn !== window.rsRenderMermaid.turn) return;
    setTheme(false);
    nodes.forEach(function (el, i) {
      if (!el.querySelector('svg')) return;
      window.mermaid.render('mermaid-print-' + turn + '-' + i, el.dataset.src).then(function (r) {
        if (turn !== window.rsRenderMermaid.turn) return;
        var copy = document.createElement('div');
        copy.className = 'mermaid-print';
        copy.setAttribute('aria-hidden', 'true');
        copy.innerHTML = r.svg;
        el.after(copy);
      }).catch(function () { /* 없으면 화면의 그림을 찍는다 */ });
    });
  });
};
