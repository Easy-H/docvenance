(function () {
  var $ = window.rsUi.$, body = window.rsUi.body;

  // ------------------------------------------------------------ 인쇄
  // 인쇄는 늘 밝은 색으로 한다. 어두운 테마면 print-dark로 표시하고, CSS가 다이어그램을 미리 그려 둔 밝은 그림으로 바꾼다.
  // 펼친 그래프는 읽는 사람이 바꾼 값을 지키려고 다시 그리지 않는다. 글자, 축, 바탕 같은 무채색만 밝은 테마에 맞게 바꾸고
  // 데이터 색은 그대로 둔다. 인쇄가 끝나면 되돌린다.
  var PRINT_COLORS = { '--bg': '#ffffff', '--bg-soft': '#f6f7f9', '--fg': '#000000', '--fg-soft': '#444444', '--line': '#bbbbbb' };
  var recolored = [];

  function parseColor(text) {
    var hex = /^#([0-9a-f]{6})$/i.exec(text.trim());
    if (hex) return [0, 2, 4].map(function (i) { return parseInt(hex[1].substr(i, 2), 16); }).concat(1);
    var m = /^(rgba?|color)\((srgb )?([^)]+)\)$/.exec(text);
    if (!m || (m[1] === 'color' && !m[2])) return null;
    var n = m[3].split(/[\s,\/]+/).map(Number);
    var scale = m[1] === 'color' ? 255 : 1;
    return [n[0] * scale, n[1] * scale, n[2] * scale, n.length > 3 ? n[3] : 1];
  }

  function restoreColors() {
    recolored.forEach(function (r) { if (r.style === null) r.el.removeAttribute('style'); else r.el.setAttribute('style', r.style); });
    recolored = [];
    document.querySelectorAll('.print-as-is').forEach(function (el) { el.classList.remove('print-as-is'); });
    document.documentElement.classList.remove('print-dark');
  }

  addEventListener('beforeprint', function () {
    restoreColors();
    var root = document.documentElement;
    var css = getComputedStyle(root);
    // 인쇄 스타일이 강조색을 검게 바꾸기 전에, 펼친 그래프에 쓸 화면의 강조색을 적어 둔다.
    ['accent', 'accent-soft'].forEach(function (name) { root.style.setProperty('--screen-' + name, css.getPropertyValue('--' + name)); });
    if (!(root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)) return;
    root.classList.add('print-dark');

    var theme = Object.keys(PRINT_COLORS).map(function (name) { return { from: parseColor(css.getPropertyValue(name)), to: parseColor(PRINT_COLORS[name]) }; });
    var toPrint = function (text) {
      var c = parseColor(text);
      if (!c || !c[3] || Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 30) return null; // 투명하거나 데이터 색
      var known = theme.filter(function (t) { return t.from && [0, 1, 2].every(function (i) { return Math.abs(t.from[i] - c[i]) < 1.5; }); })[0];
      var gray = 255 - (c[0] + c[1] + c[2]) / 3;
      return 'rgba(' + (known ? known.to.slice(0, 3) : [gray, gray, gray]).map(Math.round).concat(c[3]).join(', ') + ')';
    };
    var changes = [];
    document.querySelectorAll('.run-out').forEach(function (out) {
      if (out.querySelector('.rs-map') && out.parentNode.querySelector('.run-fallback')) return; // 지도는 대기 그림을 찍는다
      // 캔버스는 안의 색을 가려 바꿀 수 없으므로 어두운 바탕째 찍는다.
      if (out.querySelector('canvas, iframe')) { out.classList.add('print-as-is'); return; }
      out.querySelectorAll('*').forEach(function (el) {
        if (el.matches('input, select, button, textarea, option, style, script')) return;
        var style = getComputedStyle(el);
        var names = el instanceof SVGElement
          ? ['fill', 'stroke', 'stop-color', 'color']
          : ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'];
        var set = names.map(function (name) { return [name, toPrint(style.getPropertyValue(name))]; }).filter(function (x) { return x[1]; });
        if (set.length) changes.push({ el: el, style: el.getAttribute('style'), set: set });
      });
    });
    // 모두 읽은 뒤에 바꾼다. 바꾸면서 읽으면 부모에게서 물려받은 색을 두 번 바꾸게 된다.
    changes.forEach(function (c) { c.set.forEach(function (x) { c.el.style.setProperty(x[0], x[1], 'important'); }); });
    recolored = changes;
  });
  addEventListener('afterprint', restoreColors);

  // ------------------------------------------------------------ 좁은 화면의 목차
  $('[data-nav-toggle]').addEventListener('click', function (e) {
    e.stopPropagation();
    body.classList.toggle('nav-open');
  });
  document.addEventListener('click', function (e) {
    if (body.classList.contains('nav-open') && !e.target.closest('.sidebar')) body.classList.remove('nav-open');
  });
})();
