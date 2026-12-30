window.rsRenderEmbeds = (function () {
  var library = window.rsKit.library, currentTheme = window.rsKit.currentTheme;
  // Vega-Lite. 그래프가 있을 때만 불러온다. 뒤의 것이 앞의 것을 쓰므로 차례대로 실행한다(async = false).
  var VEGA = [
    ['vega@6.4.5/build/vega.min.js', 'sha384-B5kbCD1VEbxXpZhusTtGNhVR0cYATrEurkjqj9/nMW5pWJ4WznOAA5yioL/Aac+z'],
    ['vega-lite@6.5.0/build/vega-lite.min.js', 'sha384-pV2l7nzmyxZh02knvUH7N8zvtyCYsYiGt+SsE/emG/dFiBI6G0YJZFZ2FzEX72P3'],
    ['vega-embed@8.0.1/build/vega-embed.min.js', 'sha384-dMEwTVB5mQmqlvej+yVMb2DLjzVCip3MCQ5w5FL5XWeyzBMEXt0TZF2d2CNVmZBW'],
  ];

  // url의 Vega-Lite나 Vega(.vg.json) 그래프를 out에 그리고, 치우는 함수를 돌려준다. 색과 글꼴은 사이트에 맞추고, 그래프 파일의 config가 있으면 그것을 따른다.
  window.rsGraph = function (url, out) {
    var div = document.createElement('div');
    div.className = 'rs-graph';
    out.appendChild(div);
    return Promise.all([window.rsJson(url), library(VEGA, rsT('ref.chart'))]).then(function (got) {
      var spec = got[0], t = currentTheme(), failed = null, low = /\.vg\.json$/i.test(new URL(url).pathname);
      // 폭을 적지 않은 그래프는 본문 폭에 맞춘다. 여러 그래프를 나란히 놓은 것은 Vega-Lite가 이것을 지원하지 않는다.
      if (!low && spec.width === undefined && (spec.mark || spec.layer) && !((spec.encoding || {}).row || (spec.encoding || {}).column || (spec.encoding || {}).facet)) spec.width = 'container';
      var words = { labelColor: t.fg, titleColor: t.fg };
      var loader = window.vega.loader({ baseURL: new URL('.', url).href }), get = loader.load;
      loader.load = function (uri, options) { return get.call(loader, uri, options).catch(function (e) { failed = uri; throw e; }); };
      return window.vegaEmbed(div, spec, {
        mode: low ? 'vega' : 'vega-lite', renderer: 'svg', actions: false, loader: loader, tooltip: { theme: t.dark ? 'dark' : 'light' },
        config: {
          background: 'transparent', font: getComputedStyle(document.body).fontFamily, view: { stroke: null },
          axis: Object.assign({ gridColor: t.line, domainColor: t.soft, tickColor: t.soft }, words), legend: words, header: words,
          title: { color: t.fg, subtitleColor: t.soft }, mark: low ? { fill: t.palette[0] } : { color: t.palette[0] },
          text: low ? { fill: t.fg } : { color: t.fg }, rule: low ? { stroke: t.fg } : { color: t.fg },
          range: { category: t.palette },
        },
      }).then(function (r) {
        if (failed) { r.finalize(); throw new Error(rsT('chart.dataFailed', { what: failed })); }
        return function () { r.finalize(); };
      });
    });
  };

  // 틀 안의 페이지에 사이트의 테마를 알린다. 안쪽의 prefers-color-scheme은 틀의 color-scheme을 따른다.
  // Safari는 그러면서도 바탕은 기기의 테마로 칠하므로, 두 테마를 모두 받는 페이지면 안쪽 문서의 color-scheme도 하나로 정한다.
  function setFrameTheme(frame) {
    var scheme = frame.style.colorScheme = currentTheme().dark ? 'dark' : 'light';
    var root = null;
    try { root = frame.contentDocument.documentElement; } catch (e) { /* 다른 사이트로 넘어간 페이지 */ }
    if (!root) return;
    if (!root.dataset.rsScheme) {
      var meta = root.querySelector('meta[name="color-scheme"]');
      var takes = (meta ? meta.content : '') + ' ' + frame.contentWindow.getComputedStyle(root).colorScheme;
      root.dataset.rsScheme = /light/.test(takes) && /dark/.test(takes) ? 'both' : 'one';
    }
    if (root.dataset.rsScheme === 'both') root.style.colorScheme = scheme;
  }

  // 저장소의 HTML 파일을 틀(iframe)에 넣고, 내용이 자리 잡으면 치우는 함수를 돌려준다. height를 주면 높이를 고정한다.
  // 안쪽의 prefers-color-scheme은 틀의 color-scheme을 따르므로, 테마가 바뀌면 그것만 바꾼다(다시 열면 읽는 사람이 바꾼 값이 사라진다).
  window.rsPage = function (url, out, title, height) {
    var frame = document.createElement('iframe'), watch = null;
    frame.className = 'rs-page'; frame.title = title; frame.src = url;
    setFrameTheme(frame);
    if (height) frame.style.height = height + 'px';
    out.appendChild(frame);
    return new Promise(function (done) {
      frame.onload = function () {
        setFrameTheme(frame);
        var stop = function () { if (watch) watch.disconnect(); };
        var finish = function () { done(stop); }, quiet = setTimeout(finish, 300), limit = setTimeout(finish, 5000);
        var root = null;
        try { root = frame.contentDocument.documentElement; } catch (e) { /* 다른 사이트로 넘어간 페이지는 높이를 알 수 없다 */ }
        if (!root) return;
        stop();
        var last = 0, step = 0, same = 0;
        watch = new ResizeObserver(function () {
          clearTimeout(quiet); quiet = setTimeout(function () { clearTimeout(limit); finish(); }, 300);
          if (height) return;
          var h = Math.ceil(root.getBoundingClientRect().height);
          if (!h || h === last) return;
          // 높이를 화면에 맞춘 페이지(100vh)는 틀을 키울 때마다 같은 만큼 더 커진다. 그러면 멈춘다.
          same = h - last === step ? same + 1 : 0;
          step = h - last; last = h;
          if (step > 0 && same >= 3) { stop(); h = 480; }
          frame.style.height = h + 'px';
        });
        watch.observe(root);
      };
    });
  };

  window.rsJson = function (url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(rsT('file.readFailed', { status: r.status }));
      return r.json();
    });
  };
  // 펼친 파일: 종류 → 결과 칸에 그리고, 치우는 함수를 돌려주는 함수
  var fileOf = function (box) { return box.rsFile || box.querySelector('.file-tools a').href; }; // rsFile은 링크를 메뉴로 옮길 때 적어 둔다
  var titleOf = function (box) { 
    var c = box.parentNode.querySelector('figcaption');
    if (!c) return '';
    c = c.cloneNode(true);
    c.querySelectorAll('.cite-figure, .fig-menu').forEach(function (x) { x.remove(); });
    return c.textContent;
  };
  var EMBEDS = {
    map: function (box, out) {
      return window.rsMap(box.dataset.geojson ? JSON.parse(box.dataset.geojson) : window.rsGeo(fileOf(box)), out, 420)
        .then(function (m) { return m && function () { m.remove(); }; });
    },
    graph: function (box, out) { return window.rsGraph(fileOf(box), out); },
    score: function (box, out) { return window.rsScore(fileOf(box), out); },
    mol: function (box, out) { return window.rsMol(fileOf(box), out); },
    dot: function (box, out) { return window.rsDot(fileOf(box), out); },
    pdf: function (box, out) { return window.rsPdf(fileOf(box), out, titleOf(box), box.querySelector('.file-tools')); },
    model: function (box, out) { return window.rsModel(fileOf(box), out, titleOf(box), 420); },
    page: function (box, out) { return window.rsPage(fileOf(box), out, titleOf(box)); },
  };

  return function () {
    document.querySelectorAll('.js-run').forEach(function (box) {
      var out = box.querySelector('.run-out');
      var fallback = box.querySelector('.run-fallback');
      var frame = out.querySelector('.rs-page');
      if (frame) { setFrameTheme(frame); return; }
      if (out.querySelector('.rs-pdf, .rs-3d')) return; // 테마와 상관없다. 읽는 사람이 넘긴 쪽과 돌린 방향을 지킨다
      // 큰 3D 모델은 단추를 눌러야 불러온다. 빌드가 정적 그림을 만들 때(data-snap)는 바로 그린다.
      if (box.dataset.wait && !box.dataset.snap) {
        var tools = box.querySelector('.file-tools');
        if (tools.querySelector('button')) return;
        var open = document.createElement('button');
        open.type = 'button';
        open.textContent = rsT('model.view', { size: box.dataset.wait });
        open.addEventListener('click', function () { delete box.dataset.wait; open.remove(); window.rsRenderEmbeds(); });
        tools.prepend(open);
        return;
      }
      var turn = box.rsTurn = (box.rsTurn || 0) + 1; // 테마를 바꿔 다시 그렸으면 앞의 결과는 무시한다
      if (box.rsClear) box.rsClear();
      box.rsClear = null;
      out.replaceChildren();
      box.classList.remove('ready');
      delete box.dataset.error; // 빌드(jssnap.js)가 ready와 이 값으로 끝났는지 안다
      box.querySelectorAll('.run-note').forEach(function (n) { n.remove(); });
      EMBEDS[box.dataset.preview](box, out)
        .then(function (clear) {
          if (turn === box.rsTurn) { box.rsClear = clear; box.classList.add('ready'); } else if (clear) clear();
        })
        .catch(function (e) {
          if (turn !== box.rsTurn) return;
          box.dataset.error = e && e.message ? e.message : String(e);
          if (fallback) {
            console.error(e);
            out.replaceChildren();
            var note = document.createElement('p');
            note.className = 'run-note';
            note.textContent = rsT('figure.failed', { error: e && e.message ? e.message : e });
            fallback.after(note);
            return;
          }
          var pre = document.createElement('pre');
          pre.className = 'run-error';
          pre.textContent = rsT('error.message', { error: e && e.message ? e.message : e });
          out.appendChild(pre);
        });
    });
  };
})();
