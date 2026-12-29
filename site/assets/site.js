// 화면의 글. 빌드가 만든 assets/strings.js(지금 언어의 {키: 글})를 먼저 불러온다. {이름} 자리에는 values의 값을 넣는다.
window.rsT = function (key, values) {
  var found = window.rsStrings && window.rsStrings[key] || key;
  return values ? found.replace(/\{(\w+)\}/g, function (whole, name) { return name in values ? values[name] : whole; }) : found;
};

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
  // 차트 계열 색: 색각 이상에서도 이웃한 계열이 구분되도록 고른 순서의 8색(어두운 테마는 같은 색상을 어두운 배경에 맞춘 값)
  var setTheme = function (dark) {
    var palette = dark
      ? '#338ced, #e76624, #00a888, #d28e05, #e24d8b, #0aac23, #9887ef, #eb6263'
      : '#257de0, #f47230, #00b894, #f2a600, #ee7fac, #008a17, #6a4ce2, #ec4647';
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

// 펼친 파일(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지): 빌더가 만든 div.js-run(data-preview="map|graph|dot|score|mol|model|pdf|page")에 옆의 링크가 가리키는 파일(지도는 data-geojson도)을 보인다.
// 테마를 바꾸면 다시 그린다. 대기 그림(.run-fallback)은 처음부터 보이고, 다 그려 ready가 붙으면 CSS가 숨긴다. 실패하면 그대로 남는다.
window.rsRenderEmbeds = (function () {
  var here = document.currentScript.src;
  var mapCode = null; // 지도(map.js)는 처음 그릴 때 불러온다
  function mapReady() {
    mapCode = mapCode || new Promise(function (done, fail) {
      var s = document.createElement('script');
      s.src = new URL('map.js' + new URL(here).search, here).href;
      s.onload = done;
      s.onerror = function () { s.remove(); mapCode = null; fail(new Error(rsT('map.codeFailed'))); };
      document.head.appendChild(s);
    });
    return mapCode;
  }
  function currentTheme() {
    var root = document.documentElement;
    var dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var css = getComputedStyle(document.body);
    var v = function (name) { return css.getPropertyValue(name).trim(); };
    return {
      dark: dark,
      palette: dark
        ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
        : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
      fg: v('--fg'), soft: v('--fg-soft'), bg: v('--bg'), line: v('--line'), accent: v('--accent'),
    };
  }

  // 행마다 칸의 목록. 빈 줄은 뺀다.
  function csvRows(text, sep) {
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1 || r[0] !== ''; });
  }
  window.rsCsvRows = csvRows;

  // out에 지도를 그리고 Leaflet 지도를 돌려준다. data는 GeoJSON이나 그것을 돌려주는 Promise다. 미리보기도 이것을 쓴다.
  window.rsMap = function (data, out, height) {
    var div = document.createElement('div');
    div.className = 'rs-map';
    div.style.height = height + 'px';
    out.appendChild(div);
    return Promise.all([data, mapReady()]).then(function (got) { return window.rsDrawMap(got[0], currentTheme(), div); });
  };

  // Vega-Lite. 그래프가 있을 때만 불러온다. 뒤의 것이 앞의 것을 쓰므로 차례대로 실행한다(async = false).
  var VEGA = [
    ['vega@6.4.5/build/vega.min.js', 'sha384-B5kbCD1VEbxXpZhusTtGNhVR0cYATrEurkjqj9/nMW5pWJ4WznOAA5yioL/Aac+z'],
    ['vega-lite@6.5.0/build/vega-lite.min.js', 'sha384-pV2l7nzmyxZh02knvUH7N8zvtyCYsYiGt+SsE/emG/dFiBI6G0YJZFZ2FzEX72P3'],
    ['vega-embed@8.0.1/build/vega-embed.min.js', 'sha384-dMEwTVB5mQmqlvej+yVMb2DLjzVCip3MCQ5w5FL5XWeyzBMEXt0TZF2d2CNVmZBW'],
  ];
  var ABC = [['abcjs@6.7.3/dist/abcjs-basic-min.js', 'sha384-7FwdlK0Td0gOOtFTcUymgFHmpCKEObB1/99Ddjh7jBsLNTJJWVUqZ90IDtMBQtdm']];
  var OSMD = [['opensheetmusicdisplay@3.0.0/build/opensheetmusicdisplay.min.js', 'sha384-BvGELjnvuscwJK84Xwt8yzm5PQJJNINcqI9zCpdZAnNrd8L9OAJISKpw3Vtw5nf6']];
  var SMILES = [['smiles-drawer@2.4.2/dist/smiles-drawer.min.js', 'sha384-LRC4uaF5O8kDk4KFwnk94mk+AeK6RoE29vlm6X+xyfdW59ImqvrHZRWy89CgUcSs']];
  var DOT = [['@viz-js/viz@3.32.0/dist/viz-global.js', 'sha384-jEBQYD8dVT8bgi10SyP4TCqUsQLP9ZrVF6hEsMzSnB6juQYl/LerH0Zt4xb0bbHD']];
  var TOPO = [['topojson-client@3.1.0/dist/topojson-client.min.js', 'sha384-Ukv1p/xTma6P4/2bY5KzWBw+ydSpXmhCMtyciIQVDJ1RmOxtCYNMF1uXT9T63H67']];
  var KML = [['@tmcw/togeojson@7.1.4/dist/togeojson.umd.js', 'sha384-19gzTZb6yS6knptNA9h4CfAUWNJe2tycYj7DA0G4pfxBgZ/mjwAzS1BiJnnkuBft']];
  var PDB = [['3dmol@3.0.0/build/3Dmol-min.js', 'sha384-im1q6KeE/I9CzisqKyDaaKEOraUbZkj2RCRtmq8lpMuZJTjPhLB1xXd8ZzMhxX3R']];
  // import로만 쓸 수 있는 라이브러리: 이름 → [주소, 해시, {코드 안에서 부르는 이름: 여기의 이름}]
  var PDFJS = 'pdfjs-dist@6.5.438/', THREE = 'three@0.188.0/';
  var MODULES = {
    pdf: [PDFJS + 'legacy/build/pdf.min.mjs', 'sha384-8Nzt4NtLKsO5Ksqwrdc+JzLh0297H8590bi0lcBPKcMRxReio/DNZsRsiBMZydqe'],
    pdfWorker: [PDFJS + 'legacy/build/pdf.worker.min.mjs', 'sha384-h2OX4gf3I6e1sZFfB/7wpAKzqaygzUba1e7GWT5x1gZqWrNDRIrSERQHlEFPSfu+'],
    threeCore: [THREE + 'build/three.core.min.js', 'sha384-/G9KyhRndq5peZHkugkg7ilFZtpCWJ+pcSqJV3w6O25tUsZpFYX6tZVuEXKSKZGh'],
    three: [THREE + 'build/three.module.min.js', 'sha384-kpr3QEh3zBB1JNRR3Gw6ivsRaHFnU6x5SBj7N0Pu3WQQp2BBy+C6pUvpRFEmHj41', { './three.core.js': 'threeCore', './three.core.min.js': 'threeCore' }],
    orbit: [THREE + 'examples/jsm/controls/OrbitControls.js', 'sha384-SI/9FNp6Nsln63lGAFjkNogkYfVn0E6wkWnoxFT6ttNnAJIEZ3/vK3RWkRva1Pzi', { three: 'three' }],
    room: [THREE + 'examples/jsm/environments/RoomEnvironment.js', 'sha384-vBQfaHIRdSnkUJcsOCavG/3jpvBJ67UdYmJIR/i8o2plEQWhnpJTKvj3Iz3uRKUi', { three: 'three' }],
    stl: [THREE + 'examples/jsm/loaders/STLLoader.js', 'sha384-dL3KNNPSYMz2iyQuQHSMHkN19LA9SHb/8SIqpaglNsKwYudeUesKiy5hOasEGFQL', { three: 'three' }],
    geometry: [THREE + 'examples/jsm/utils/BufferGeometryUtils.js', 'sha384-65p+GPQcBt/f6G9qP+LWQ5IX0YnfcR8fYP/cmA/jfQZdLl4vyNHljgic0CpKDABy', { three: 'three' }],
    skeleton: [THREE + 'examples/jsm/utils/SkeletonUtils.js', 'sha384-Pozn8j5+YFr3ak8Pm90ayqDrGYn/DV7vVs/YIIqzJhzeJT0LQksoS1fZQ5lfsYlw', { three: 'three' }],
    glb: [THREE + 'examples/jsm/loaders/GLTFLoader.js', 'sha384-K9NJDXbqsc0eNF4aM7pRZbnfuDCdqFY2ks2a5S1xPVR/vz4n+EPRhOF4K4+V352r',
      { three: 'three', '../utils/BufferGeometryUtils.js': 'geometry', '../utils/SkeletonUtils.js': 'skeleton' }],
  };
  // import에는 무결성 해시를 적을 수 없으므로, 해시를 확인하며 받은 코드를 blob 주소로 만들어 쓴다. 안에서 부르는 다른 모듈도 그 주소로 바꾼다.
  var blobs = {};
  function moduleUrl(name) {
    var m = MODULES[name], uses = Object.keys(m[2] || {});
    return blobs[name] = blobs[name] || Promise.all([
      fetch('https://cdn.jsdelivr.net/npm/' + m[0], { integrity: m[1] }).then(function (r) { return r.text(); }),
      Promise.all(uses.map(function (u) { return moduleUrl(m[2][u]); })),
    ]).then(function (got) {
      var code = got[0].replace(/\bfrom\s*(['"])([^'"\n]+)\1/g, function (all, q, from) {
        var at = uses.indexOf(from);
        return at < 0 ? all : 'from "' + got[1][at] + '"';
      });
      return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    }).catch(function (e) { delete blobs[name]; throw e; });
  }
  function modules(names, what) {
    return Promise.all(names.map(function (n) { return moduleUrl(n).then(function (u) { return import(u); }); }))
      .catch(function (e) { console.error(e); throw new Error(rsT('library.failed', { name: what })); });
  }
  function library(files, name) {
    files.ready = files.ready || Promise.all(files.map(function (f) {
      return new Promise(function (done, fail) {
        var s = document.createElement('script');
        s.async = false;
        s.src = 'https://cdn.jsdelivr.net/npm/' + f[0]; s.integrity = f[1]; s.crossOrigin = 'anonymous';
        s.onload = done;
        s.onerror = function () { s.remove(); files.ready = null; fail(new Error(rsT('library.failed', { name: name }))); };
        document.head.appendChild(s);
      });
    }));
    return files.ready;
  }
  function fetched(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(rsT('file.readFailed', { status: r.status }));
      return r;
    });
  }
  function drawing(out) {
    var div = document.createElement('div');
    div.className = 'rs-draw';
    out.appendChild(div);
    return div;
  }

  // 악보. ABC(.abc)는 abcjs가, MusicXML(.musicxml, 압축한 .mxl)은 OpenSheetMusicDisplay가 그린다. 색은 글자색(currentColor)을 따른다.
  window.rsScore = function (url, out) {
    var div = drawing(out), type = new URL(url).pathname.toLowerCase().split('.').pop();
    if (type === 'abc') {
      return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(ABC, rsT('file.score'))]).then(function (got) {
        var text = got[0].replace(/^\uFEFF/, ''), room = div.clientWidth || 740, boxes = [];
        for (var i = 0; i < window.ABCJS.numberOfTunes(text); i++) boxes.push(div.appendChild(document.createElement('div')));
        // 좁은 화면에서는 줄을 다시 나누어 음표가 겹치지 않게 한다.
        var options = { staffwidth: Math.min(room, 740) - 30, paddingleft: 0, paddingright: 0, add_classes: true };
        if (room < 600) options.wrap = { minSpacing: 1.8, maxSpacing: 2.7, preferredMeasuresPerLine: 4 };
        var wrong = [];
        window.ABCJS.renderAbc(boxes, text, options).forEach(function (tune) { wrong = wrong.concat(tune.warnings || []); });
        div.querySelectorAll('svg').forEach(function (svg) {
          if (!svg.hasAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + parseFloat(svg.getAttribute('width')) + ' ' + parseFloat(svg.getAttribute('height')));
        });
        boxes.forEach(function (box) { box.removeAttribute('style'); });
        if (wrong.length) out.dataset.warn = wrong[0].replace(/<[^>]*>/g, ''); // 빌드(jssnap.js)가 알린다
      });
    }
    return Promise.all([fetched(url).then(function (r) { return type === 'mxl' ? r.blob() : r.text(); }), library(OSMD, rsT('file.score'))]).then(function (got) {
      var osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay(div, { backend: 'svg', autoResize: false, drawingParameters: 'compact', drawTitle: true });
      osmd.EngravingRules.PageTopMargin = osmd.EngravingRules.PageBottomMargin = 1;
      return osmd.load(got[0]).then(function () {
        osmd.render();
        div.querySelectorAll('svg, svg *').forEach(function (el) {
          ['fill', 'stroke'].forEach(function (name) {
            if (/^(#000(000)?|black)$/i.test(el.getAttribute(name) || '')) el.setAttribute(name, 'currentColor');
          });
          if (el.tagName === 'svg') el.style.fill = 'currentColor';
          if (/^vf-/.test(el.id)) el.removeAttribute('id'); // 그린 순서로 붙는 번호라 빌드할 때마다 달라질 수 있다
        });
      });
    });
  };

  // 지도 파일을 GeoJSON으로 읽는다. TopoJSON은 topojson-client가, KML과 GPX는 togeojson이 바꾼다.
  window.rsGeo = function (url) {
    var type = new URL(url).pathname.toLowerCase().split('.').pop();
    if (type === 'topojson') {
      return Promise.all([window.rsJson(url), library(TOPO, rsT('file.map'))]).then(function (got) {
        var all = [];
        Object.keys(got[0].objects).forEach(function (name) {
          var one = window.topojson.feature(got[0], got[0].objects[name]);
          all = all.concat(one.type === 'FeatureCollection' ? one.features : [one]);
        });
        return { type: 'FeatureCollection', features: all };
      });
    }
    if (type !== 'kml' && type !== 'gpx') return window.rsJson(url);
    return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(KML, rsT('file.map'))]).then(function (got) {
      var data = window.toGeoJSON[type](new DOMParser().parseFromString(got[0].replace(/^\uFEFF/, ''), 'text/xml'));
      data.features.forEach(function (f) {
        var from = f && f.properties || {}, to = {};
        // 모양을 정하는 값과 점마다의 시각은 도형을 눌렀을 때 보일 것이 아니다.
        Object.keys(from).forEach(function (k) {
          var v = from[k];
          if (/^(style|stroke|fill|icon|label-|marker|visibility$|_gpxType$|coordinateProperties$|@)/.test(k)) return;
          if (v && v['@type'] === 'html') v = v.value;
          if (/^desc/.test(k) && typeof v === 'string') v = new DOMParser().parseFromString(v, 'text/html').body.textContent.trim();
          to[k] = v;
        });
        if (f) f.properties = to;
      });
      return { type: 'FeatureCollection', features: data.features.filter(Boolean) };
    });
  };

  // Graphviz(.dot, .gv). 색을 정하지 않은 곳(검정)은 글자색을 따르고, 색을 칠한 도형 안의 글은 바탕에 맞춰 검거나 희게 한다.
  window.rsDot = function (url, out) {
    var div = drawing(out);
    div.classList.add('rs-dot');
    return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(DOT, 'Graphviz')]).then(function (got) {
      return window.Viz.instance().then(function (viz) {
        var done = viz.render(got[0].replace(/^\uFEFF/, ''), { format: 'svg', graphAttributes: { bgcolor: 'transparent', fontname: 'Arial' }, nodeAttributes: { fontname: 'Arial' }, edgeAttributes: { fontname: 'Arial' } });
        // 한글의 폭을 어림한다는 알림은 고칠 것이 없으므로 뺀다.
        var errors = done.errors.filter(function (e) { return !/non-ASCII character/.test(e.message); });
        var wrong = errors.filter(function (e) { return e.level === 'error'; })[0] || errors[0];
        if (done.status !== 'success') throw new Error(wrong ? wrong.message : rsT('graph.drawFailed'));
        if (wrong) out.dataset.warn = wrong.message;
        var svg = document.importNode(new DOMParser().parseFromString(done.output, 'image/svg+xml').documentElement, true);
        div.appendChild(svg);
        svg.style.fill = 'currentColor';
        svg.querySelectorAll('*').forEach(function (el) {
          ['fill', 'stroke'].forEach(function (name) { if (/^(black|#000000)$/.test(el.getAttribute(name) || '')) el.setAttribute(name, 'currentColor'); });
          if (el.tagName === 'text') el.removeAttribute('font-family');
        });
        svg.querySelectorAll('g.node').forEach(function (g) {
          var shape = [].filter.call(g.querySelectorAll('polygon, ellipse, path'), function (el) { return !/^(none|transparent|currentColor|url.*)$/.test(el.getAttribute('fill') || 'none'); })[0];
          var c = shape && (getComputedStyle(shape).fill.match(/[\d.]+/g) || []).map(Number);
          if (!c || c.length < 3 || c[3] === 0) return;
          var ink = (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 140 ? '#1f2328' : '#ffffff';
          g.querySelectorAll('text').forEach(function (t) { if (!t.hasAttribute('fill') || t.getAttribute('fill') === 'currentColor') t.setAttribute('fill', ink); });
        });
      });
    });
  };

  // PDF. pages가 있으면 그 안에 쪽을 넘기는 단추를 둔다. 주소 끝의 #page=3은 처음 보일 쪽이다.
  // 브라우저의 PDF 보기는 휴대폰에서 틀 안에 나오지 않으므로 PDF.js로 그린다. 보이는 쪽에 필요한 부분만 내려받는다.
  window.rsPdf = function (url, out, title, pages) {
    var div = document.createElement('div'), nav = document.createElement('span'), task = null, stopped = false;
    div.className = 'rs-pdf';
    out.appendChild(div);
    return Promise.all([modules(['pdf'], 'PDF'), moduleUrl('pdfWorker')]).then(function (got) {
      var lib = got[0][0], cdn = 'https://cdn.jsdelivr.net/npm/' + PDFJS;
      lib.GlobalWorkerOptions.workerSrc = got[1];
      task = lib.getDocument({ url: url.split('#')[0], cMapUrl: cdn + 'cmaps/', cMapPacked: true, standardFontDataUrl: cdn + 'standard_fonts/', wasmUrl: cdn + 'wasm/',
        disableAutoFetch: true, disableStream: true, isEvalSupported: false });
      return task.promise;
    }).then(function (pdf) {
      var now = Math.min(Math.max(Number((/[#&]page=(\d+)/.exec(url) || [])[1]) || 1, 1), pdf.numPages), turn = 0;
      function draw(n) {
        var mine = ++turn;
        return pdf.getPage(n).then(function (page) {
          var canvas = document.createElement('canvas'), size = page.getViewport({ scale: 1 });
          var view = page.getViewport({ scale: (div.clientWidth || 680) / size.width * Math.min(devicePixelRatio || 1, 2) });
          canvas.width = Math.round(view.width); canvas.height = Math.round(view.height);
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', rsT('pdf.pageTitle', { title: title, n: n }));
          return page.render({ canvas: canvas, viewport: view }).promise.then(function () {
            if (mine !== turn || stopped) return;
            div.replaceChildren(canvas);
            now = n;
            if (pages && pdf.numPages > 1) show();
          });
        });
      }
      function show() {
        if (!nav.firstChild) {
          [[rsT('pager.previous'), -1, rsT('pdf.previousPage')], ['', 0], [rsT('pager.next'), 1, rsT('pdf.nextPage')]].forEach(function (b) {
            var el = nav.appendChild(document.createElement(b[1] ? 'button' : 'span'));
            if (!b[1]) { el.setAttribute('aria-live', 'polite'); return; }
            el.type = 'button'; el.textContent = b[0]; el.setAttribute('aria-label', b[2]);
            el.addEventListener('click', function () {
              var to = now + b[1];
              if (to >= 1 && to <= pdf.numPages) draw(to).catch(function (e) { nav.children[1].textContent = ' ' + rsT('pdf.drawFailed', { n: to }) + ' '; console.error(e); });
            });
          });
          pages.prepend(nav);
        }
        nav.children[0].disabled = now === 1;
        nav.children[1].textContent = ' ' + now + ' / ' + pdf.numPages + ' ';
        nav.children[2].disabled = now === pdf.numPages;
      }
      return draw(now);
    }).then(function () {
      return function () { stopped = true; nav.remove(); task.destroy(); };
    }, function (e) {
      if (task) task.destroy();
      throw e && e.name === 'PasswordException' ? new Error(rsT('pdf.password')) : e;
    });
  };

  // 3D. STL과 GLB는 three.js가, 분자 구조(.pdb)는 3Dmol.js가 그린다. 끌어서 돌리고, 한 번 누른 뒤에만 휠로 키운다.
  // 휴대폰에서 위아래로 미는 것은 화면을 내리는 데 쓴다. 바탕은 비워 두므로 테마가 바뀌어도 다시 그리지 않는다.
  window.rsModel = function (url, out, title, height) {
    var div = document.createElement('div'), type = new URL(url).pathname.toLowerCase().split('.').pop();
    div.className = 'rs-3d';
    div.style.height = height + 'px';
    div.tabIndex = 0;
    div.setAttribute('role', 'application');
    div.setAttribute('aria-label', rsT('model.title', { title: title }));
    div.setAttribute('aria-description', rsT('model.keys'));
    out.appendChild(div);
    var wheel = false;
    div.addEventListener('wheel', function (e) { if (!wheel) e.stopPropagation(); }, true);
    div.addEventListener('pointerdown', function () { wheel = true; });
    div.addEventListener('pointerleave', function () { wheel = false; });
    return (type === 'pdb' ? molecule() : solid()).then(function (view) {
      div.addEventListener('keydown', function (e) {
        var turn = { ArrowLeft: [-15, 'y'], ArrowRight: [15, 'y'], ArrowUp: [-15, 'x'], ArrowDown: [15, 'x'] }[e.key];
        var zoom = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[e.key];
        if (e.ctrlKey || e.metaKey || e.altKey || !turn && !zoom) return;
        e.preventDefault();
        if (turn) view.turn(turn[0], turn[1]); else view.zoom(zoom);
      });
      var watch = new ResizeObserver(function () { if (div.clientWidth) view.resize(); });
      watch.observe(div);
      return function () { watch.disconnect(); view.clear(); };
    });

    function molecule() {
      return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(PDB, '3D')]).then(function (got) {
        var viewer = window.$3Dmol.createViewer(div, { backgroundAlpha: 0, antialias: true });
        if (!viewer) throw new Error(rsT('model.unsupported'));
        var model = viewer.addModel(got[0], 'pdb');
        // 단백질과 핵산은 띠로, 나머지(약, 이온)는 막대로 보인다. 물은 뺀다.
        var chain = model.selectedAtoms({ atom: ['CA', 'P'], hetflag: false }).length > 3;
        viewer.setStyle({}, chain ? { cartoon: { color: 'spectrum' } } : { stick: {}, sphere: { scale: .25 } });
        if (chain) viewer.setStyle({ hetflag: true }, { stick: {} });
        viewer.setStyle({ resn: ['HOH', 'WAT'] }, {});
        viewer.zoomTo();
        if (div.clientWidth && div.clientWidth < height) viewer.zoom(div.clientWidth / height); // 높이에 맞춰 키우므로 좁은 화면에서는 줄인다
        viewer.render();
        return {
          turn: function (deg, axis) { viewer.rotate(deg, axis); viewer.render(); },
          zoom: function (by) { viewer.zoom(by); viewer.render(); },
          resize: function () { viewer.resize(); viewer.render(); },
          clear: function () { viewer.clear(); lose(div.querySelector('canvas')); },
        };
      });
    }
    // 화면에서 사라진 3D의 그래픽 메모리를 바로 돌려준다. 브라우저는 한 번에 열여섯 개쯤만 연다.
    function lose(canvas) {
      var gl = canvas && canvas.getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }

    function solid() {
      return Promise.all([fetched(url).then(function (r) { return r.arrayBuffer(); }), modules(['three', 'orbit', 'room', type], '3D')]).then(function (got) {
        var T = got[1][0], file = got[0], Loader = got[1][3][type === 'stl' ? 'STLLoader' : 'GLTFLoader'];
        if (type === 'stl') {
          var shape = new Loader().parse(file);
          shape.computeVertexNormals(); // 면의 방향을 0으로 비워 둔 파일이 많다
          var part = new T.Mesh(shape, new T.MeshStandardMaterial({ color: '#aeb6c2', roughness: .6, metalness: .1, side: T.DoubleSide, vertexColors: !!shape.hasColors }));
          part.rotation.x = -Math.PI / 2; // STL은 위가 z축이다
          return [T, got[1], part];
        }
        return new Loader().parseAsync(file, new URL('.', url).href).then(function (g) { return [T, got[1], g.scene]; });
      }).then(function (got) {
        var T = got[0], renderer;
        try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
        catch (e) { throw new Error(rsT('model.unsupported')); }
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        div.appendChild(renderer.domElement);
        var scene = new T.Scene(), room = new T.PMREMGenerator(renderer), pivot = new T.Group();
        // 고르게 비추는 빛은 줄이고, 보는 쪽 왼쪽 위에서 비추는 빛을 더해 면을 구별하게 한다.
        scene.environmentIntensity = .35;
        scene.environment = room.fromScene(new got[1][2].RoomEnvironment(), .04).texture;
        pivot.add(got[2]);
        scene.add(pivot);
        var ball = new T.Box3().setFromObject(pivot).getBoundingSphere(new T.Sphere()), r = ball.radius;
        if (!(r > 0) || !isFinite(r)) { renderer.dispose(); renderer.forceContextLoss(); throw new Error(rsT('model.empty')); }
        got[2].position.sub(ball.center);
        var camera = new T.PerspectiveCamera(35, 1, r / 100, r * 100), far = 0;
        var lamp = new T.DirectionalLight('#ffffff', 1.6);
        lamp.position.set(-1, 1.5, 1);
        camera.add(lamp);
        scene.add(camera);
        var controls = new got[1][1].OrbitControls(camera, renderer.domElement);
        controls.enablePan = false;
        controls.minDistance = r / 5; controls.maxDistance = r * 20;
        var draw = function () { renderer.render(scene, camera); };
        var resize = function () {
          var w = div.clientWidth || 680, h = div.clientHeight || height;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          // 좁은 쪽에 맞춰 전체가 보이게 물러난다. 폭이 바뀌어도 읽는 사람이 키운 정도는 지킨다.
          var half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect)), next = r / Math.sin(half) * 1.05;
          if (far) camera.position.multiplyScalar(next / far); else camera.position.set(.8, .5, 1).setLength(next);
          far = next;
          controls.update();
          draw();
        };
        controls.addEventListener('change', draw);
        resize();
        return {
          turn: function (deg, axis) { pivot.rotation[axis] += deg * Math.PI / 180; draw(); },
          zoom: function (by) { camera.position.divideScalar(by); controls.update(); draw(); },
          resize: resize,
          clear: function () { controls.dispose(); room.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
        };
      });
    }
  };

  // 분자 구조식(.smi). 한 줄에 분자 하나, SMILES 뒤에 빈칸을 두고 이름을 적는다.
  window.rsMol = function (url, out) {
    var div = drawing(out);
    div.classList.add('rs-mol');
    return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(SMILES, rsT('file.structure'))]).then(function (got) {
      var t = currentTheme(), p = t.palette;
      var colors = { C: t.fg, H: t.fg, FOREGROUND: t.fg, BACKGROUND: 'transparent', O: p[7], N: p[0], S: p[3], P: p[1], F: p[5], CL: p[5], BR: p[1], I: p[6], B: p[2], SI: p[3] };
      // 라이브러리가 그림 안의 이름을 무작위로 지으므로 파일 주소와 순서로 바꾼다. 같은 파일이면 결과도 같아야 새 판이 생기지 않는다.
      var key = 0, path = new URL(url).pathname;
      for (var i = 0; i < path.length; i++) key = (key * 31 + path.charCodeAt(i)) >>> 0;
      return Promise.all(got[0].replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (line, n) {
        var smiles = line.trim().split(/\s+/)[0], name = line.trim().slice(smiles.length).trim();
        var figure = div.appendChild(document.createElement('div'));
        return new Promise(function (done, fail) {
          var wrong = function (e) { fail(new Error((name || smiles) + ': ' + (e && e.message || e))); };
          window.SmilesDrawer.parse(smiles, function (tree) {
            try {
              var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
              figure.appendChild(svg);
              new window.SmilesDrawer.SvgDrawer({ width: 300, height: 300, padding: 10, themes: { site: colors } }).draw(tree, svg, 'site');
              var id = (svg.querySelector('[id]') || { id: '' }).id.split('-')[0];
              if (id) svg.innerHTML = svg.innerHTML.split(id + '-').join('mol' + key.toString(36) + n + '-');
              svg.setAttribute('role', 'img');
              svg.setAttribute('aria-label', name || smiles);
              svg.style.width = Math.round(Math.min(svg.viewBox.baseVal.width * 1.1, 480)) + 'px';
              if (name) figure.appendChild(document.createElement('span')).textContent = name;
              done();
            } catch (e) { wrong(e); }
          }, wrong);
        });
      }));
    }).then(function () {});
  };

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

  // ------------------------------------------------------------ CSV 표 필터
  // 빈칸으로 나눈 낱말이 모두 든 행만 보인다. 정렬은 본문 표와 같은 코드가 한다.
  function setupFilters() { document.querySelectorAll('.csv-table').forEach(function (box) {
    if (box.dataset.ready) return;
    box.dataset.ready = '1';
    var tools = $('.file-tools', box), table = $('.csv-data', box);
    if (!tools || !table) return;
    var cut = $('.csv-more', tools); // 행이 많아 앞부분만 넣은 표
    var rows = Array.prototype.slice.call(table.tBodies[0].rows);
    var texts = rows.map(function (r) { return Array.prototype.map.call(r.cells, function (c) { return c.textContent; }).join('\n').toLowerCase(); });
    var input = document.createElement('input');
    input.type = 'search'; input.placeholder = rsT('csv.filter'); input.setAttribute('aria-label', input.placeholder);
    var count = document.createElement('span');
    count.setAttribute('role', 'status');
    var apply = function () {
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      rows.forEach(function (r, i) {
        r.hidden = !words.every(function (w) { return texts[i].indexOf(w) >= 0; });
        if (!r.hidden) n++;
      });
      count.textContent = (words.length ? n.toLocaleString() + ' / ' : '') + rsT('csv.rows', { n: rows.length.toLocaleString() })
        + (cut && words.length ? ' ' + rsT('csv.searchedFirst', { n: rows.length.toLocaleString() }) : '');
    };
    input.addEventListener('input', apply);
    tools.prepend(input, count);
    apply();
  }); }
  setupFilters();

  // ------------------------------------------------------------ 그림의 메뉴
  // 펼친 파일에 딸린 것(데이터 보기, 열 설명, 인용, 내려받기, 데이터 수정일)을 설명 옆의 「⋯」 하나에 모은다.
  // 「⋯」는 그림에 마우스를 올리거나 키보드로 옮겨 갔을 때만 보이고(마우스가 없는 화면에서는 늘 보인다), 인쇄하지 않는다.
  // 본문의 HTML을 바꾸면 보관하는 문서마다 새 판이 생기므로 여기서 옮긴다. 스크립트가 없으면 빌더가 넣은 자리에 그대로 보인다.
  var openMenu = null;
  function closeMenu(refocus) {
    if (!openMenu) return;
    openMenu.list.hidden = true;
    openMenu.more.setAttribute('aria-expanded', 'false');
    if (refocus) openMenu.more.focus();
    openMenu = null;
  }
  document.addEventListener('click', function (e) { if (openMenu && !openMenu.root.contains(e.target)) closeMenu(); });
  document.addEventListener('focusin', function (e) { if (openMenu && !openMenu.root.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openMenu) closeMenu(true); });

  function newMenu(caption) {
    var root = document.createElement('span'), more = document.createElement('button'), list = document.createElement('span'), number = $('.cap-n', caption);
    root.className = 'fig-menu'; more.className = 'fig-more'; list.className = 'fig-list'; list.hidden = true;
    more.type = 'button'; more.textContent = '⋯'; more.title = rsT('menu.more');
    more.setAttribute('aria-label', rsT('menu.moreFor', { name: number ? number.textContent.replace(/:$/, '') : caption.textContent.trim() }));
    more.setAttribute('aria-expanded', 'false');
    var menu = { root: root, more: more, list: list };
    more.addEventListener('click', function () {
      if (openMenu === menu) return closeMenu();
      closeMenu();
      openMenu = menu;
      list.hidden = false; list.style.left = '';
      more.setAttribute('aria-expanded', 'true');
      var over = list.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
      if (over > 0) list.style.left = -over + 'px'; // 좁은 화면에서 오른쪽으로 넘치지 않게
    });
    // 누른 것이 창을 열기 전에 닫아야, 그 창을 닫았을 때 「⋯」로 돌아온다.
    list.addEventListener('click', function (e) { if (e.target.closest('button, a')) closeMenu(true); }, true);
    root.append(more, list);
    caption.append(root);
    return menu;
  }
  /** 메뉴에 넣는다. 없으면 만든다. rank가 작은 것이 위에 온다: 0 데이터 보기, 1 열 설명, 2 인용, 3 내려받기, 4 데이터 수정일 */
  function addToMenu(figure, node, rank) {
    var menu = figure.rsMenu = figure.rsMenu || newMenu($('figcaption', figure));
    node.rsRank = rank;
    menu.list.insertBefore(node, Array.prototype.filter.call(menu.list.children, function (x) { return x.rsRank > rank; })[0] || null);
  }
  function setupMenus() { document.querySelectorAll('.markdown figure').forEach(function (figure) {
    var tools = $('.file-tools', figure), caption = $('figcaption', figure);
    if (figure.rsMenu || !tools || !caption) return;
    var run = $('.js-run', figure), link = $('.file-tools > a', figure), date = $('.data-date', tools);
    if (run && link) run.rsFile = link.href;
    if (link) addToMenu(figure, link, 3);
    if (date) addToMenu(figure, date, 4);
    figure.querySelectorAll('.data-dict').forEach(function (dict) {
      var button = document.createElement('button');
      button.type = 'button'; button.textContent = $('summary', dict).textContent;
      button.setAttribute('aria-expanded', String(dict.open));
      dict.addEventListener('toggle', function () { button.setAttribute('aria-expanded', String(dict.open)); });
      button.addEventListener('click', function () {
        dict.open = !dict.open;
        if (dict.open) dict.scrollIntoView({ block: 'nearest' });
      });
      addToMenu(figure, button, 1);
      if (run) figure.append(dict); // 펼쳐도 설명이 그림에서 떨어지지 않게 설명 아래에 둔다
    });
    figure.classList.add('has-menu');
  }); }
  setupMenus();

  // ------------------------------------------------------------ 미리보기
  // 각주 번호, [@이름] 참조, 저장소 안의 문서나 파일을 가리키는 링크에 마우스를 올리거나 키보드로 옮겨 가면 가리키는 내용을 그 자리에 보인다.
  // 다른 문서와 파일은 그때 받아 온다. 링크의 종류(data-preview)는 빌더가 붙인다(markdown.js의 resolveLinks).
  // 터치 화면에서는 한 번 누르면 미리보기, 미리보기의 「본문에서 보기」나 한 번 더 누르면 그 자리로 간다. 문서 링크는 바로 그 문서로 간다.
  (function () {
    var cleanup = null; // 미리보기에 그린 것을 치우는 함수
    var LINKS = '.markdown .footnote-ref a, .markdown a.xref, .markdown a.ref-cite, .markdown a[data-preview]';
    var pop = null, owner = null, timer = 0, touch = false;
    var waiting = null, pages = {}; // 받는 중인 링크, 받아 둔 다른 문서

    function copyOf(el) {
      var copy = el.cloneNode(true);
      var from = el.querySelectorAll('*'), to = copy.querySelectorAll('*');
      Array.prototype.forEach.call(from, function (a, i) {
        var b = to[i];
        if (a.tagName === 'CANVAS') { try { b.getContext('2d').drawImage(a, 0, 0); } catch (e) { /* 옮기지 못하면 빈 칸으로 둔다 */ } }
        if (b.matches('input, select, textarea, button')) {
          b.removeAttribute('name'); // 이름이 같은 라디오 단추가 본문의 선택을 풀지 않게 한다
          if (a.tagName === 'SELECT') b.value = a.value;
          b.disabled = true;
        }
        if (a.tagName === 'svg' && !a.hasAttribute('viewBox') && !a.closest('.katex')) {
          var box = a.getBoundingClientRect();
          if (box.width) b.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
        }
      });
      // 지도와 웹 페이지, 3D 모델은 복사해서 쓸 수 없으므로 정적 그림을 보인다.
      copy.querySelectorAll('.js-run:is(:has(.rs-map), [data-preview="page"], [data-preview="model"]):has(> .run-fallback)').forEach(function (x) { x.classList.remove('ready'); x.querySelector('.run-out').remove(); });
      copy.querySelectorAll('.graph-data, .fig-menu, .cite-figure, .row-cite, .footnote-backref, .anchor, iframe, script, .run-note, .cited-by').forEach(function (x) { x.remove(); });
      return copy;
    }

    // 이름(id)은 그대로 둔다. 그림 안의 스타일과 url(#…)이 이름을 쓰고, 문서에서 앞에 있는 본문의 것이 먼저 잡힌다.
    function content(target) {
      var div = document.createElement('div');
      var add = function (el) { if (el) div.appendChild(copyOf(el)); };
      if (/^H[1-6]$/.test(target.tagName)) {
        var title = document.createElement('strong');
        title.append.apply(title, copyOf(target).childNodes);
        div.appendChild(title);
        var whole = target.tagName === 'H1'; // 문서 전체면 소제목을 지나서라도 첫 문단을 찾는다
        for (var el = target.nextElementSibling; el && (whole || !/^H[1-6]$/.test(el.tagName)); el = el.nextElementSibling) {
          if (el.matches('p, ul, ol, blockquote')) { add(el); break; }
        }
      } else if (target.tagName === 'LI') {
        div.append.apply(div, copyOf(target).childNodes);
      } else add(target);
      return div;
    }

    function hide() {
      clearTimeout(timer);
      waiting = null;
      if (!pop) return;
      pop.remove();
      if (cleanup) { cleanup(); cleanup = null; }
      owner.removeAttribute('aria-describedby');
      pop = owner = null;
    }

    function load(url) {
      return pages[url] = pages[url] || fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/html');
        // 그 문서를 기준으로 적은 주소를 여기서도 통하게 한다.
        doc.querySelectorAll('article.markdown a[href], article.markdown [src]').forEach(function (el) {
          var name = el.hasAttribute('src') ? 'src' : 'href';
          el.setAttribute(name, new URL(el.getAttribute(name), url).href);
        });
        return doc;
      }).catch(function (e) { delete pages[url]; throw e; });
    }

    // 파일의 앞부분만 받는다. 뒤가 잘렸으면 온전하지 않은 마지막 줄을 버린다.
    var HEAD = 65536;
    function head(url) {
      return fetch(url, { headers: { Range: 'bytes=0-' + (HEAD - 1) } }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).then(function (bytes) {
        var cut = bytes.byteLength >= HEAD, text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(0, HEAD), { stream: cut }); }
        catch (e) { text = new TextDecoder('euc-kr').decode(bytes.slice(0, HEAD)); } // 한국어 엑셀이 저장한 CSV
        return { text: cut ? text.slice(0, text.lastIndexOf('\n') + 1) || text : text, cut: cut };
      });
    }
    function note(text) {
      var p = document.createElement('p');
      p.className = 'preview-note'; p.textContent = text;
      return p;
    }
    // 화면에 붙은 뒤에 그려야 크기를 잴 수 있는 미리보기
    function drawn(draw) {
      var div = document.createElement('div');
      div.className = 'preview-embed';
      setTimeout(function () {
        draw(div).then(function (clear) {
          if (typeof clear !== 'function') return;
          if (div.isConnected) cleanup = clear; else clear();
        }).catch(function (e) { div.replaceChildren(note(rsT('preview.failed', { error: e.message }))); }).then(function () { if (div.isConnected) place(); });
        place();
      });
      return [div];
    }
    function player(kind, url) {
      var el = document.createElement(kind);
      el.controls = true; el.preload = 'metadata'; el.playsInline = true; el.src = url;
      el.onloadedmetadata = function () { place(); };
      return Promise.resolve([el]);
    }
    // 파일 종류(data-preview) → 주소를 받아 보일 요소들을 돌려주는 함수
    var FILES = {
      csv: function (url) {
        return head(url).then(function (file) {
          var rows = window.rsCsvRows(file.text, /\.tsv$/i.test(new URL(url).pathname) ? '\t' : ',');
          if (!rows.length) throw new Error('empty');
          var t = document.createElement('table'), SHOWN = 8;
          t.className = 'preview-table';
          rows.slice(0, SHOWN + 1).forEach(function (r, i) {
            var tr = i ? (t.tBodies[0] || t.createTBody()).insertRow() : t.createTHead().insertRow();
            rows[0].forEach(function (_, k) {
              var cell = document.createElement(i ? 'td' : 'th');
              cell.textContent = r[k] === undefined ? '' : r[k];
              tr.append(cell);
            });
          });
          var more = rows.length - 1 > SHOWN;
          return more ? [t, note(file.cut ? rsT('preview.firstRows', { n: SHOWN }) : rsT('csv.truncated', { total: (rows.length - 1).toLocaleString(), shown: SHOWN }))] : [t];
        });
      },
      text: function (url) {
        return head(url).then(function (file) {
          var lines = file.text.replace(/\s+$/, '').split(/\r?\n/), pre = document.createElement('pre'), SHOWN = 15;
          pre.textContent = lines.slice(0, SHOWN).map(function (l) { return l.length > 300 ? l.slice(0, 300) + '…' : l; }).join('\n');
          return lines.length > SHOWN || file.cut ? [pre, note(rsT('preview.firstLines', { n: Math.min(SHOWN, lines.length) }))] : [pre];
        });
      },
      map: function (url) {
        return window.rsGeo(url).then(function (data) { return drawn(function (div) { return window.rsMap(data, div, 240); }); });
      },
      graph: function (url) { return Promise.resolve(drawn(function (div) { return window.rsGraph(url, div); })); },
      score: function (url) { return Promise.resolve(drawn(function (div) { return window.rsScore(url, div); })); },
      mol: function (url) { return Promise.resolve(drawn(function (div) { return window.rsMol(url, div); })); },
      dot: function (url) { return Promise.resolve(drawn(function (div) { return window.rsDot(url, div); })); },
      pdf: function (url) { return Promise.resolve(drawn(function (div) { return window.rsPdf(url, div, 'PDF'); })); },
      model: function (url) {
        return fetch(url, { method: 'HEAD' }).then(function (r) {
          var size = Number(r.headers.get('content-length'));
          if (size > 5e6) return [note(rsT('preview.tooLarge', { size: Math.round(size / 1e6) }))]; // markdown.js의 WAIT와 같은 값
          return drawn(function (div) { return window.rsModel(url, div, rsT('preview.title'), 240); });
        });
      },
      audio: function (url) { return player('audio', url); },
      video: function (url) { return player('video', url); },
      page: function (url) { return Promise.resolve(drawn(function (div) { return window.rsPage(url, div, rsT('preview.title'), 300); })); },
      image: function (url) {
        return new Promise(function (done, fail) {
          var img = new Image();
          img.alt = '';
          img.onload = function () { done([img]); };
          img.onerror = fail;
          img.src = url;
        });
      },
    };
    var fileKind = function (link) { return Object.prototype.hasOwnProperty.call(FILES, link.dataset.preview) ? link.dataset.preview : ''; };
    var plain = function (url) { return url.split('#')[0]; };
    var elsewhere = function (link) { return link.dataset.preview === 'doc' && plain(link.href) !== plain(location.href); };

    function show(link) {
      clearTimeout(timer);
      if (owner === link || waiting === link) return;
      hide();
      var id = decodeURIComponent(link.hash.slice(1)), kind = fileKind(link);
      if (!kind && !elsewhere(link)) {
        var here = document.getElementById(id);
        if (here) open(link, [content(here)]);
        return;
      }
      if (new URL(link.href).origin !== location.origin) return; // 이전 판에서 GitHub의 파일로 이은 링크
      waiting = link;
      var ready = kind ? FILES[kind](link.href) : load(plain(link.href)).then(function (doc) {
        var target = id ? doc.getElementById(id) : doc.querySelector('article.markdown h1') || doc.querySelector('article.markdown p');
        if (!target) throw new Error('missing');
        return [content(target), doc];
      });
      ready.then(function (got) {
        if (waiting !== link) return;
        waiting = null;
        if (kind) open(link, got); else open(link, [got[0]], got[1]);
      }).catch(function () {
        if (waiting !== link) return;
        waiting = null;
        if (touch) location.href = link.href; // 터치 화면에서 미리보기를 띄우지 못하면 그 파일로 간다
      });
    }

    // 다른 문서의 수식을 그리는 데 필요한 KaTeX는 그 문서가 쓰는 것을 그대로 불러온다.
    function renderMath(doc) {
      if (!pop.querySelector('.math:not(.rendered)')) return;
      if (window.katex) { window.rsRenderMath(); return; }
      doc.querySelectorAll('link[href*="/katex"], script[src*="/katex"]').forEach(function (from) {
        var el = document.createElement(from.tagName), name = from.tagName === 'LINK' ? 'href' : 'src';
        if (document.querySelector(from.tagName + '[' + name + '="' + from.getAttribute(name) + '"]')) return;
        ['rel', 'integrity', 'crossorigin', name].forEach(function (a) { if (from.hasAttribute(a)) el.setAttribute(a, from.getAttribute(a)); });
        el.onload = function () { window.rsRenderMath(); place(); };
        document.head.appendChild(el);
      });
    }

    // 아래에 자리가 없고 위가 더 넓으면 위에 놓는다.
    function place() {
      if (!pop) return;
      var r = owner.getClientRects()[0] || owner.getBoundingClientRect();
      var w = pop.offsetWidth, h = pop.offsetHeight, gap = 6;
      var up = innerHeight - r.bottom < h + gap && r.top > innerHeight - r.bottom;
      pop.style.left = scrollX + Math.max(16, Math.min(r.left, document.documentElement.clientWidth - w - 16)) + 'px';
      pop.style.top = scrollY + (up ? r.top - h - gap : r.bottom + gap) + 'px';
    }

    // doc은 내용을 가져온 다른 문서다.
    function open(link, parts, doc) {
      pop = document.createElement('div');
      pop.className = 'preview markdown';
      pop.id = 'preview';
      pop.setAttribute('role', 'tooltip');
      pop.append.apply(pop, parts);
      if (touch) {
        var go = document.createElement('a');
        go.className = 'preview-go'; go.href = fileKind(link) ? link.href : link.hash; go.textContent = rsT(fileKind(link) ? 'preview.openFile' : 'preview.goThere');
        go.addEventListener('click', function () { setTimeout(hide); });
        pop.appendChild(go);
      }
      owner = link;
      link.setAttribute('aria-describedby', 'preview');
      if (doc) pop.querySelectorAll('pre.mermaid').forEach(function (el) { el.replaceWith(note(rsT('preview.diagram'))); });
      body.appendChild(pop);
      if (doc) renderMath(doc);
      place();
    }

    var linkOf = function (e) { return e.target.closest ? e.target.closest(LINKS) : null; };
    var inside = function (el) { return !!(el && el.closest && el.closest('.preview')); };
    var later = function (f, ms) { clearTimeout(timer); timer = setTimeout(f, ms); };

    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      touch = false;
      if (inside(e.target)) { clearTimeout(timer); return; }
      var link = linkOf(e);
      if (link) later(function () { show(link); }, 200);
      else if (pop) later(hide, 250); // 미리보기로 마우스를 옮길 틈을 둔다
      else { clearTimeout(timer); waiting = null; }
    });
    document.addEventListener('focusin', function (e) {
      var link = linkOf(e);
      if (link && !inside(link) && link.matches(':focus-visible')) { touch = false; show(link); }
      else if (pop && !inside(e.target)) hide();
    });
    document.addEventListener('pointerdown', function (e) {
      touch = e.pointerType === 'touch';
      if (pop && !inside(e.target) && linkOf(e) !== owner) hide();
    });
    document.addEventListener('click', function (e) {
      var link = linkOf(e);
      if (!link || inside(link)) return;
      var follow = link.dataset.preview === 'doc' && !link.matches('.xref');
      if (touch && owner !== link && !follow) { e.preventDefault(); show(link); } else hide();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    addEventListener('resize', hide);
    $('[data-theme-toggle]').addEventListener('click', hide);
  })();

  // ------------------------------------------------------------ 모달(인용, 제안하기)
  // 닫기 버튼, 바깥 누르기, Esc로 닫는다. 닫을 때도 사라지는 움직임을 보여 준 뒤 닫는다.
  function modal(dialog, closeBtn) {
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var timer = 0;
    function close() {
      if (!dialog.open) return;
      dialog.classList.remove('shown');
      if (reduced) { dialog.close(); return; }
      dialog.classList.add('closing');
      clearTimeout(timer);
      timer = setTimeout(function () { dialog.close(); dialog.classList.remove('closing'); }, 220);
    }
    closeBtn.addEventListener('click', close);
    // 안에서 글을 끌어 고르다 바깥에서 손을 떼도 닫히지 않게, 바깥에서 누르기 시작했을 때만 닫는다.
    var outside = false;
    dialog.addEventListener('pointerdown', function (e) { outside = e.target === dialog; });
    dialog.addEventListener('click', function (e) { if (e.target === dialog && outside) close(); });
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    return {
      open: function () {
        if (dialog.open) return;
        dialog.classList.remove('closing');
        dialog.showModal();
        requestAnimationFrame(function () { dialog.classList.add('shown'); });
      },
      close: close,
    };
  }

  // ------------------------------------------------------------ 인용 정보
  // 정정과 철회를 모은 페이지에는 인용과 인쇄 버튼이 없다.
  if ($('[data-cite]')) $('[data-cite]').addEventListener('click', modal($('#cite'), $('#cite [data-close]')).open);
  if ($('[data-print]')) $('[data-print]').addEventListener('click', function () { window.print(); });
  function setupCopy(root) { root.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
      var source = button.nextElementSibling;
      var done = function (label) {
        button.textContent = label;
        setTimeout(function () { button.textContent = rsT('action.copy'); }, 1500);
      };
      // 클립보드를 쓸 수 없으면 직접 복사할 수 있게 글을 선택해 준다.
      var select = function () { getSelection().selectAllChildren(source); done(rsT('action.selected')); };
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(source.textContent).then(function () { done(rsT('action.copied')); }, select);
    });
  }); }
  setupCopy(document);

  // ------------------------------------------------------------ 고른 글
  // 본문에서 글을 고르면 그 아래에 버튼을 띄운다. 버튼은 쓰는 기능(인용, 제안하기)이 addPick으로 더한다.
  var article = $('article.markdown');
  var QUOTE_MAX = 1000;
  var picked = null;
  var picker = document.createElement('div');
  picker.className = 'picks'; picker.hidden = true;
  body.append(picker);
  function addPick(label, run) {
    var button = document.createElement('button');
    button.type = 'button'; button.className = 'pick'; button.textContent = label;
    button.addEventListener('click', function () { picker.hidden = true; run(picked); });
    picker.append(button);
  }

  // 고른 글. 각주 번호, 제목의 # 링크, 그림, 비교 화면에서 뺀 글은 넣지 않고 수식은 TeX로 적는다.
  function plain(node, pre) {
    if (node.nodeType === 3) return pre ? node.data : node.data.replace(/\s+/g, ' ');
    if (node.nodeType === 1) {
      if (node.matches('.anchor, .cited-by, .cite-figure, .fig-menu, .footnote-ref, .footnote-backref, .byline, .page-meta, .tm-bar, .old-version, .beta-note, dialog, del, script, style, svg, input:not(.task input), select, textarea')) return '';
      if (node.matches('.task input')) return node.checked ? '[x] ' : '[ ] ';
      if (node.matches('br')) return '\n';
      if (node.matches('.katex')) {
        var tex = $('annotation', node);
        return tex ? '$' + tex.textContent + '$' : ($('.katex-html', node) || node).textContent;
      }
      pre = pre || node.matches('pre');
    }
    var text = Array.prototype.map.call(node.childNodes, function (n) { return plain(n, pre); }).join('');
    if (node.nodeType !== 1) return text;
    if (node.matches('td, th')) return text.trim() + (node.nextElementSibling ? ' | ' : '');
    return node.matches('p, li, tr, h1, h2, h3, h4, h5, h6, div, pre, blockquote, figcaption, ul, ol, table, section') ? '\n' + text + '\n' : text;
  }

  function pick() {
    var sel = getSelection();
    if (!article || !picker.firstChild || !sel.rangeCount || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0), box = range.commonAncestorContainer;
    if (box.nodeType !== 1) box = box.parentElement;
    if (!box || !article.contains(box) || box.closest('dialog, .byline, .page-meta, .tm-bar, .old-version, .beta-note')) return null;
    var text = plain(range.cloneContents(), !!box.closest('pre')).split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
    if (!text) return null;
    if (text.length > QUOTE_MAX) text = text.slice(0, QUOTE_MAX).trim() + '…';
    // 고른 글을 담은 절의 제목. 비교 화면에서 지워진 제목은 id가 없어 걸리지 않는다.
    var heading = null;
    article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]').forEach(function (h) {
      if (range.comparePoint(h, 0) <= 0) heading = h;
    });
    var meta = $('.page-meta', article);
    var page = location.origin + location.pathname;
    return {
      range: range.cloneRange(),
      text: text,
      heading: heading ? plain(heading).trim() : document.title.split(' · ')[0],
      hash: heading ? '#' + encodeURIComponent(heading.id) : '',
      page: page,
      version: meta && meta.dataset.version,
      versionUrl: meta && meta.dataset.versionUrl
    };
  }

  function place() {
    var rects = picked.range.getClientRects(), r = rects[rects.length - 1];
    if (!r) { picker.hidden = true; return; }
    picker.hidden = false;
    // 손가락으로 고르면 글 아래에 손잡이가 나오므로 더 띄운다.
    var gap = matchMedia('(pointer: coarse)').matches ? 32 : 8;
    var top = Math.min(r.bottom + gap, innerHeight - picker.offsetHeight - 8);
    var left = Math.min(Math.max(r.right - picker.offsetWidth / 2, 8), document.documentElement.clientWidth - picker.offsetWidth - 8);
    picker.style.top = top + scrollY + 'px';
    picker.style.left = left + scrollX + 'px';
  }
  var dragging = false, pickTimer = 0;
  function refresh() {
    clearTimeout(pickTimer);
    pickTimer = setTimeout(function () {
      if (dragging || $('dialog[open]')) return;
      picked = pick();
      if (picked) place(); else picker.hidden = true;
    }, 200);
  }
  document.addEventListener('selectionchange', refresh);
  document.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && !picker.contains(e.target)) dragging = true; });
  ['pointerup', 'pointercancel', 'dragend'].forEach(function (name) {
    document.addEventListener(name, function () { if (dragging) { dragging = false; refresh(); } });
  });
  addEventListener('resize', function () { if (!picker.hidden) place(); });
  picker.addEventListener('mousedown', function (e) { e.preventDefault(); }); // 누르는 동안 선택이 풀리지 않게
  // 버튼은 문서 맨 끝에 있으므로, 글을 고른 뒤 Tab을 누르면 바로 그리로 보낸다.
  document.addEventListener('keydown', function (e) {
    if (picker.hidden || $('dialog[open]')) return;
    if (e.key === 'Escape') picker.hidden = true;
    if (e.key === 'Tab' && !e.shiftKey && !picker.contains(document.activeElement)) { e.preventDefault(); picker.firstChild.focus({ preventScroll: true }); }
  });

  // 고른 글을 가리키는 텍스트 조각. 조각의 한 토막은 한 덩어리의 글 안에 있어야 하고 낱말 단위로만 찾으므로,
  // 블록과 화면의 글이 다른 것(각주 번호, 수식)에서 끊고, 고른 자리를 낱말 끝까지 넓힌다.
  function textFragment(range) {
    var runs = [''], first = null, last = null;
    var cut = function () { if (runs[runs.length - 1]) runs.push(''); };
    (function walk(node) {
      if (node.nodeType === 3) {
        var at = runs.length - 1, base = runs[at].length;
        runs[at] += node.data;
        if (!range.intersectsNode(node)) return;
        var from = node === range.startContainer ? range.startOffset : 0, to = node === range.endContainer ? range.endOffset : node.length;
        if (to <= from) return;
        first = first || [at, base + from];
        last = [at, base + to];
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.matches('.anchor, .cited-by, .cite-figure, .fig-menu, .row-cite, .footnote-ref, .footnote-backref, .katex, .katex-display, del, script, style, svg, button, select, textarea, br')) return cut();
      var block = node.matches('p, li, tr, td, th, h1, h2, h3, h4, h5, h6, div, pre, blockquote, figure, figcaption, ul, ol, table, section, details, summary, dt, dd');
      if (block) cut();
      Array.prototype.forEach.call(node.childNodes, walk);
      if (block) cut();
    })(article);
    if (!first) return '';
    var squeeze = function (s) { return s.replace(/\s+/g, ' ').trim(); };
    var i = first[1], j = last[1];
    while (i > 0 && !/\s/.test(runs[first[0]][i - 1])) i--;
    while (j < runs[last[0]].length && !/\s/.test(runs[last[0]][j])) j++;
    var pieces = runs.slice(first[0], last[0] + 1);
    pieces[pieces.length - 1] = pieces[pieces.length - 1].slice(0, j);
    pieces[0] = pieces[0].slice(i);
    pieces = pieces.map(squeeze).filter(Boolean);
    if (!pieces.length) return '';
    var words = pieces[0].split(' '), start = pieces[0], end = '';
    if (pieces.length > 1 || words.length > 10) {
      start = words.slice(0, 5).join(' ');
      var tail = pieces[pieces.length - 1].split(' ');
      end = (pieces.length > 1 ? tail : tail.slice(5)).slice(-5).join(' ');
    }
    // 같은 말이 앞에도 있으면 바로 앞의 낱말을 함께 적어 가린다.
    var before = squeeze(runs.slice(0, first[0]).join(' ') + ' ' + runs[first[0]].slice(0, i)), prefix = '';
    if (before.toLowerCase().indexOf(start.toLowerCase()) >= 0) {
      var near = runs.slice(0, first[0]).concat(runs[first[0]].slice(0, i)).map(squeeze).filter(Boolean).pop();
      prefix = near ? near.split(' ').slice(-3).join(' ') : '';
    }
    // -, 쉼표, &는 조각의 문법이라 반드시 바꾼다. 한글은 인용문의 주소처럼 그대로 둔다.
    var encode = function (s) { return s.replace(/[^\w.~\u0080-\uffff]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }); };
    return (prefix ? encode(prefix) + '-,' : '') + encode(start) + (end ? ',' + encode(end) : '');
  }

  // 그림이나 표 하나의 인용. 단추는 여기서 붙인다(본문의 HTML이 바뀌면 보관하는 문서마다 새 판이 생긴다). 창은 문서의 인용 창을 본떠 처음 누를 때 만든다.
  (function () {
    if (!$('#cite')) return;
    var box = null, parts = JSON.parse($('#cite').dataset.parts);
    function build() {
      var dialog = $('#cite').cloneNode(true), at = document.createElement('div'), name = document.createElement('strong'), url = document.createElement('p');
      dialog.id = 'cite-figure';
      dialog.setAttribute('aria-labelledby', 'cite-figure-title');
      $('#cite-title', dialog).id = 'cite-figure-title';
      var copy = $('[data-copy]', dialog).cloneNode(true), hint = document.createElement('p');
      copy.removeAttribute('autofocus');
      name.textContent = rsT('cite.address');
      var note = document.createElement('p');
      note.className = 'note';
      at.append(name, copy, url, note);
      dialog.children[1].after(at);
      $('pre', dialog).parentNode.firstChild.textContent = rsT('cite.bibtexDocument');
      $('pre', dialog).after(hint);
      $('#cite').after(dialog);
      setupCopy(dialog);
      return { title: $('#cite-figure-title', dialog), text: $('p', dialog.children[1]), url: url, name: name, note: note, hint: hint, modal: modal(dialog, $('[data-close]', dialog)) };
    }
    // 고른 문장의 인용. 주소에 텍스트 조각(#:~:text=)을 붙여, 여는 브라우저가 그 문장을 칠한다.
    addPick(rsT('cite.selection'), function (q) {
      box = box || build();
      var fragment = (q.hash || '#') + ':~:text=' + textFragment(q.range);
      // GitHub의 원문에는 조각을 붙이지 않는다. 판이 없으면 칠할 수 있는 곳은 지금 페이지뿐이다.
      var github = /^https:\/\/github\.com\//.test(parts.version);
      var version = parts.version && parts.version + (github ? '' : fragment);
      var section = q.heading === document.title.split(' · ')[0] ? '' : ', ' + rsT('cite.title', { title: q.heading });
      box.title.textContent = rsT('cite.thisSelection');
      box.name.textContent = rsT('cite.address');
      box.note.hidden = box.hint.hidden = true;
      box.text.textContent = rsT('cite.quoted', { text: q.text }) + '\n' + [parts.head + section, parts.rest, parts.url + q.hash].filter(Boolean).join('. ') + (version ? ' ' + rsT('cite.version', { version: version }) : '');
      box.url.textContent = version && !github ? version : parts.url + fragment;
      box.modal.open();
    });
    document.querySelectorAll('.markdown figure[id] > figcaption').forEach(function (caption) {
      var number = $('.cap-n', caption), label = number ? number.textContent.replace(/:$/, '') : '';
      var name = plain(caption).trim().slice(number ? number.textContent.length : 0).trim();
      var button = document.createElement('button'), called = label || rsT('cite.title', { title: name });
      button.type = 'button'; button.className = 'cite-figure'; button.textContent = rsT('cite.button');
      button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-label', rsT('cite.named', { name: called }));
      // row를 적으면 그 행을 인용한다: {hash, name}
      var cite = function (row) {
        box = box || build();
        var hash = row ? row.hash : '#' + caption.parentNode.id, said = row ? ', ' + rsT('row.named', { row: row.name }) : '';
        // GitHub의 원문에는 그림의 자리가 없으므로 파일의 주소만 적는다.
        var lost = row && !parts.rows; // 인용한 판에서는 행을 찾을 수 없다
        var version = parts.version && parts.version + (/^https:\/\/github\.com\//.test(parts.version) || lost ? '' : hash);
        box.title.textContent = rsT('cite.thisNamed', { name: row ? rsT('row.ofFigure', { name: called, row: row.name }) : called });
        box.name.textContent = rsT(lost ? 'row.latestLink' : 'cite.address');
        box.note.hidden = !lost;
        box.note.textContent = rsT('row.latestNote');
        box.text.textContent = [parts.head + ', ' + (label ? label + ' ' : '') + rsT('cite.title', { title: name }) + said, parts.rest, parts.url + hash].filter(Boolean).join('. ') + (version ? ' ' + rsT('cite.version', { version: version }) : '');
        box.url.textContent = version && version.slice(-hash.length) === hash ? version : parts.url + hash;
        box.hint.hidden = !label;
        box.hint.textContent = rsT('cite.inText', { command: '\\cite[' + label + ']{' + parts.key + '}' });
        box.modal.open();
      };
      button.addEventListener('click', function () { cite(); });
      addToMenu(caption.parentNode, button, 2);
      setupRows(caption.parentNode, called, cite);
    });
  })();

  // ------------------------------------------------------------ 표의 행
  // 행의 주소는 #<표 이름>-row-<기본 키의 값들>이다. 정렬하거나 행이 늘어도 같은 행을 가리키게, 행 번호는 쓰지 않는다.
  // 값 사이는 -로 잇고, 값 안의 -는 ~1, ~는 ~0으로 적어 다른 행과 주소가 겹치지 않게 한다.
  function rowValues(table, row) {
    return table.closest('.csv-scroll').dataset.key.split(',').map(function (i) { return row.cells[i].textContent.trim(); });
  }
  function rowHash(id, values) {
    return '#' + id + '-row-' + values.map(function (v) {
      return v.replace(/~/g, '~0').replace(/-/g, '~1').replace(/[^\w.~\u0080-\uffff]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); });
    }).join('-');
  }
  function setupRows(figure, called, cite) {
    var table = $('.csv-scroll[data-key] > .csv-data', figure);
    if (!table) return;
    // 탭으로는 표마다 단추 하나에만 멈추고, 위아래 화살표로 행을 옮긴다.
    Array.prototype.forEach.call(table.tBodies[0].rows, function (row, i) {
      var button = document.createElement('button'), values = rowValues(table, row), name = values.join(', ');
      button.type = 'button'; button.className = 'row-cite'; button.tabIndex = i ? -1 : 0;
      button.title = rsT('row.cite'); button.setAttribute('aria-label', rsT('row.citeOf', { name: called, row: name })); button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', function () { cite({ hash: rowHash(figure.id, values), name: name }); });
      row.cells[0].prepend(button);
    });
    table.addEventListener('keydown', function (e) {
      var step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || !e.target.matches('.row-cite')) return;
      e.preventDefault();
      var all = Array.prototype.filter.call(table.querySelectorAll('.row-cite'), function (b) { return b.offsetParent; }), next = all[all.indexOf(e.target) + step];
      if (!next) return;
      e.target.tabIndex = -1; next.tabIndex = 0; next.focus();
    });
  }
  // 주소가 가리키는 행으로 간다. 없으면 다른 행으로 가지 않고 까닭을 알린다. top은 위에 붙은 막대의 높이다.
  function showRow(top) {
    document.querySelectorAll('.row-now').forEach(function (x) { x.classList.remove('row-now'); });
    document.querySelectorAll('.row-missing').forEach(function (x) { x.remove(); });
    var hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch (e) { /* 그대로 */ }
    if (hash.indexOf('-row-') < 0 || document.getElementById(hash)) return;
    var figure = Array.prototype.filter.call(document.querySelectorAll('article.markdown figure[id]'), function (f) { return hash.indexOf(f.id + '-row-') === 0; })
      .sort(function (a, b) { return b.id.length - a.id.length; })[0];
    var values = hash.slice(figure ? figure.id.length + 5 : hash.indexOf('-row-') + 5).split('-').map(function (v) { return v.replace(/~1/g, '-').replace(/~0/g, '~'); });
    var table = figure && $('.csv-scroll[data-key] > .csv-data', figure);
    var row = table && Array.prototype.filter.call(table.tBodies[0].rows, function (r) { return rowValues(table, r).join('\0') === values.join('\0'); })[0];
    if (row) {
      row.classList.add('row-now');
      row.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    var p = document.createElement('p');
    p.className = 'row-missing'; p.setAttribute('role', 'alert');
    p.textContent = rsT('row.notFound', { row: values.join(', ') }) + ' ' + rsT(!figure ? 'row.noTable'
      : !table ? 'row.noKey' : $('.csv-more', figure) ? 'row.hidden' : 'row.notInEdition');
    if (figure) figure.before(p); else { var meta = $('.page-meta'); if (!meta) return; meta.after(p); }
    p.style.scrollMarginTop = (top || 0) + 'px';
    p.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', function () { showRow(); });
  showRow();
  if (document.readyState !== 'complete') addEventListener('load', function () { setTimeout(showRow); });

  // ------------------------------------------------------------ 데이터에서 바뀐 값
  // 정식 판에서 데이터 수정일을 누르면 앞 판에서 어느 값이 바뀌었는지 보인다. 기록(_data/)이 없거나 불러오지 못하면 링크대로 GitHub으로 간다.
  (function () {
    var view = null;
    var make = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    function build() {
      var dialog = make('dialog', 'fb changes'), head = make('div', 'fb-head'), title = make('strong', '', rsT('diff.title')), close = $('#cite [data-close]').cloneNode(true), list = make('div');
      dialog.id = 'changes'; title.id = 'changes-title';
      dialog.setAttribute('aria-labelledby', title.id);
      head.append(title, close);
      dialog.append(head, list);
      body.append(dialog);
      return { list: list, modal: modal(dialog, close) };
    }
    function grid(names, rows, cls) {
      var wrap = make('div', 'changes-table'), table = make('table', cls), top = table.createTHead().insertRow(), tbody = table.createTBody();
      wrap.tabIndex = 0;
      names.forEach(function (n) { top.append(make('th', '', n)); });
      rows.forEach(function (r) { var tr = tbody.insertRow(); r.forEach(function (v) { var td = tr.insertCell(); td.append(v); }); });
      wrap.append(table);
      return wrap;
    }
    var count = function (n) { return n.toLocaleString(); };
    function section(v) {
      var box = make('section'), h = make('h3'), link = make('a', '', v.date.slice(0, 10)), c = v.counts, col = v.columns, said = [];
      link.href = 'https://github.com/' + REPO + '/commit/' + v.sha; link.target = '_blank'; link.rel = 'noopener';
      h.append(link, ' ' + v.title);
      if (c.changed) said.push(rsT('diff.summary', { cells: count(c.changed), rows: count(c.rows) }));
      if (c.added) said.push(rsT('diff.rowsAdded', { n: count(c.added) }));
      if (c.removed) said.push(rsT('diff.rowsRemoved', { n: count(c.removed) }));
      if (col.added.length) said.push(rsT('diff.columnsAdded', { columns: col.added.join(', ') }));
      if (col.removed.length) said.push(rsT('diff.columnsRemoved', { columns: col.removed.join(', ') }));
      col.renamed.forEach(function (r) { said.push(rsT('diff.columnRenamed', { before: r[0], after: r[1] })); });
      box.append(h, make('p', '', said.join(' · ') || rsT('diff.valuesSame')));
      var how = [];
      if (v.key.length) how.push(rsT('diff.comparedBy', { columns: v.key.join(', ') }) + (v.declared ? '' : rsT('diff.autoColumns')));
      if (v.note) how.push(v.note);
      if (how.length) box.append(make('p', 'changes-note', how.join(' · ')));
      var part = function (total, shown, name, table) {
        if (!total) return;
        if (name) box.append(make('h4', '', name));
        box.append(table);
        if (total > shown) box.append(make('p', 'changes-note', rsT('diff.truncated', { total: count(total), shown: count(shown) })));
      };
      part(c.changed, v.changed.length, '', grid(v.key.concat(rsT('diff.column'), rsT('diff.before'), rsT('diff.after')), v.changed.map(function (x) {
        return x[0].concat(x[1], make('del', '', x[2] || rsT('diff.empty')), make('ins', '', x[3] || rsT('diff.empty')));
      })));
      part(c.added, v.added.length, rsT('diff.addedRows'), grid(v.names, v.added, 'added'));
      part(c.removed, v.removed.length, rsT('diff.removedRows'), grid(v.oldNames, v.removed, 'removed'));
      return box;
    }
    document.querySelectorAll('.data-date a[data-changes]').forEach(function (link) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        Promise.all(link.dataset.changes.split(' ').map(function (u) { return window.rsJson(new URL(ROOT + u, location.href).href); })).then(function (files) {
          view = view || build();
          view.list.replaceChildren();
          files.forEach(function (f) {
            view.list.append(make('h2', '', f.file));
            f.versions.forEach(function (v) { view.list.append(section(v)); });
            if (f.more) view.list.append(make('p', 'changes-note', rsT('diff.earlier')));
          });
          var more = make('a', '', rsT('diff.githubHistory'));
          more.href = link.href; more.target = '_blank'; more.rel = 'noopener';
          view.list.append(more);
          view.modal.open();
        }).catch(function (e) { console.error(e); location.href = link.href; });
      });
    });
  })();

  // ------------------------------------------------------------ 표 정렬
  // 본문 표의 머리글을 누르면 오름차순 → 내림차순 → 원래 순서로 바뀐다.
  // 열의 값이 모두 숫자로 시작하면(예: 0.193, −0.267, 9.65(안현민), 17\~30) 숫자로, 아니면 한국어 순서로 정렬한다.
  var NUM = /^[+\-−]?\d[\d,]*(\.\d+)?/;
  var cellNumber = function (text) {
    var m = text.trim().match(NUM);
    return m ? parseFloat(m[0].replace('−', '-').replace(/,/g, '')) : null;
  };
  function setupSort() { document.querySelectorAll('.markdown table').forEach(function (table) {
    if (table.dataset.ready) return;
    table.dataset.ready = '1';
    if (table.closest('.nb')) return; // 칸을 합친 표가 많다
    var tbody = table.tBodies[0];
    var heads = table.tHead ? table.tHead.rows[0].cells : [];
    if (!tbody || tbody.rows.length < 2 || !heads.length) return;
    var original = Array.prototype.slice.call(tbody.rows);
    var state = { col: -1, dir: 0 };
    Array.prototype.forEach.call(heads, function (th, col) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'sort-button';
      while (th.firstChild) button.appendChild(th.firstChild);
      th.appendChild(button);
      // 각주 링크는 버튼 밖에 둔다(누르면 정렬되지 않고 각주로 가게).
      button.querySelectorAll('.footnote-ref').forEach(function (ref) { th.appendChild(ref); });
      th.setAttribute('aria-sort', 'none');
      button.addEventListener('click', function () {
        state.dir = state.col === col ? (state.dir + 1) % 3 : 1;
        state.col = col;
        Array.prototype.forEach.call(heads, function (h, i) {
          h.setAttribute('aria-sort', i === col && state.dir ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
        });
        var rows = original.slice();
        if (state.dir) {
          var text = function (row) {
            if (!row.cells[col]) return '';
            var cell = row.cells[col].cloneNode(true);
            cell.querySelectorAll('.footnote-ref').forEach(function (ref) { ref.remove(); }); // 각주 번호는 값이 아니다
            return cell.textContent.trim();
          };
          var numeric = rows.every(function (row) { return text(row) === '' || cellNumber(text(row)) !== null; });
          var sign = state.dir === 1 ? 1 : -1;
          rows.sort(function (a, b) {
            var x = text(a), y = text(b);
            // 빈 칸은 방향과 관계없이 맨 뒤에 둔다.
            if (x === '' || y === '') return (x === '') - (y === '');
            var d = numeric ? cellNumber(x) - cellNumber(y) : x.localeCompare(y, document.documentElement.lang, { numeric: true });
            return d * sign || original.indexOf(a) - original.indexOf(b);
          });
        }
        rows.forEach(function (row) { tbody.appendChild(row); });
      });
    });
  }); }
  setupSort();

  // ------------------------------------------------------------ 그래프의 데이터 보기
  // 그래프 파일(Vega-Lite, Vega)에 적힌 데이터를 표로 보인다. 단추는 빌더가 아니라 여기서 붙인다. 본문의 HTML이 바뀌면 보관하는 문서마다 새 판이 생긴다.
  var ROW_LIMIT = Number(body.dataset.csvRows) || Infinity;

  // 그래프 파일 안의 데이터 목록 [{name, url, values, format}]과, 그래프가 그것을 계산해 쓰는지(computed)
  function graphSources(spec, base) {
    var list = [], seen = {}, computed = false;
    var add = function (d, name) {
      if (!d || typeof d !== 'object') return;
      var format = d.format || {};
      if (typeof d.url === 'string') {
        var url = new URL(d.url, base), type = format.type || (/\.(csv|tsv|json)$/i.exec(url.pathname) || [])[1];
        if (!type || !/^(csv|tsv|dsv|json)$/i.test(type) || seen[url.href + JSON.stringify(format)]) return; // 지도의 TopoJSON 등은 표가 아니다
        seen[url.href + JSON.stringify(format)] = true;
        list.push({ name: decodeURIComponent(url.pathname.split('/').pop()), url: url.href, type: type.toLowerCase(), format: format });
      } else if (d.values !== undefined) {
        list.push({ name: name || d.name || '', values: d.values, type: (format.type || 'json').toLowerCase(), format: format });
      }
    };
    (function walk(x) {
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (!x || typeof x !== 'object') return;
      Object.keys(x).forEach(function (k) {
        var v = x[k];
        if (k === 'values') return; // 데이터의 행
        if (k === 'datasets' && v) { Object.keys(v).forEach(function (n) { add({ values: v[n] }, n); }); return; }
        if (k === 'transform' ? Array.isArray(v) && v.length : /^(aggregate|bin|timeUnit)$/.test(k) && v) computed = true;
        if (k === 'data') (Array.isArray(v) ? v : [v]).forEach(function (d) { add(d); });
        walk(v);
      });
    })(spec);
    return { list: list, computed: computed };
  }

  // 데이터 하나의 행. 첫 행은 머리글이다.
  function graphRows(source) {
    var text = source.url ? fetch(source.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }) : Promise.resolve(source.values);
    return text.then(function (got) {
      if (source.type !== 'json') return window.rsCsvRows(String(got), source.type === 'tsv' ? '\t' : source.type === 'dsv' ? source.format.delimiter : ',');
      if (typeof got === 'string') got = JSON.parse(got);
      if (source.format.property) got = source.format.property.split('.').reduce(function (o, k) { return o && o[k]; }, got);
      var items = (Array.isArray(got) ? got : [got]).map(function (x) { return x && typeof x === 'object' ? x : { data: x }; }), names = [];
      items.forEach(function (x) { Object.keys(x).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); }); });
      return names.length ? [names].concat(items.map(function (x) {
        return names.map(function (k) { return x[k] === undefined || x[k] === null ? '' : typeof x[k] === 'object' ? JSON.stringify(x[k]) : String(x[k]); });
      })) : [];
    });
  }

  // 펼친 CSV(csvtable.js)와 같은 모양으로 만든다. 정렬과 필터도 같은 코드가 붙인다.
  function graphTable(source, rows) {
    var box = document.createElement('div'), tools = document.createElement('div'), scroll = document.createElement('div'), table = document.createElement('table');
    box.className = 'csv-table'; tools.className = 'file-tools'; scroll.className = 'csv-scroll'; scroll.tabIndex = 0; table.className = 'csv-data';
    var total = rows.length - 1, shown = rows.slice(1, ROW_LIMIT + 1);
    if (total > shown.length) {
      var more = document.createElement('span');
      more.className = 'csv-more';
      more.textContent = rsT('csv.truncated', { total: total.toLocaleString(), shown: shown.length.toLocaleString() });
      tools.append(more);
    }
    if (source.url) {
      var link = document.createElement('a');
      link.href = source.url; link.download = source.name; link.textContent = rsT('file.downloadNamed', { name: source.name });
      tools.append(link);
    }
    var number = /^[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?$/i;
    var right = rows[0].map(function (_, c) {
      var filled = shown.map(function (r) { return (r[c] || '').trim(); }).filter(Boolean);
      return filled.length > 0 && filled.every(function (v) { return number.test(v); });
    });
    var fill = function (tr, tag, r) {
      rows[0].forEach(function (_, c) {
        var cell = document.createElement(tag);
        cell.textContent = r[c] === undefined ? '' : r[c];
        if (right[c]) cell.style.textAlign = 'right';
        tr.append(cell);
      });
    };
    fill(table.createTHead().insertRow(), 'th', rows[0]);
    var tbody = table.createTBody();
    shown.forEach(function (r) { fill(tbody.insertRow(), 'td', r); });
    scroll.append(table);
    box.append(tools, scroll);
    return box;
  }

  document.querySelectorAll('.js-run[data-preview="graph"]').forEach(function (box) {
    var figure = box.closest('figure'), url = box.rsFile || $('.file-tools a', box).href;
    window.rsJson(url).then(function (spec) {
      var found = graphSources(spec, url);
      if (!found.list.length) return;
      var button = document.createElement('button'), panel = null;
      button.type = 'button'; button.className = 'graph-data-button'; button.textContent = rsT('data.view'); button.setAttribute('aria-expanded', 'false');
      var say = function (open) {
        button.setAttribute('aria-expanded', String(open));
        button.textContent = rsT(open ? 'data.hide' : 'data.view');
      };
      button.addEventListener('click', function () {
        if (panel) {
          panel.hidden = !panel.hidden;
          say(!panel.hidden);
          return;
        }
        var mine = panel = document.createElement('div');
        panel.className = 'graph-data';
        say(true);
        (figure && figure.rsMenu ? figure : box).append(panel);
        var note = function (text) {
          var p = document.createElement('p');
          p.className = 'graph-data-note'; p.setAttribute('role', 'status'); p.textContent = text;
          return p;
        };
        panel.append(note(rsT('data.loading')));
        Promise.all(found.list.map(function (s) { return graphRows(s).then(function (rows) { return rows.length ? graphTable(s, rows) : ''; }); })).then(function (tables) {
          tables = tables.filter(Boolean);
          mine.replaceChildren.apply(mine, tables.length ? tables : [note(rsT('data.empty'))]);
          if (tables.length && found.computed) mine.prepend(note(rsT('data.computed')));
          setupFilters();
          setupSort();
        }).catch(function (e) {
          console.error(e);
          mine.replaceChildren(note(rsT('data.failed')));
          panel = null;
          say(false);
          button.addEventListener('click', function () { mine.remove(); }, { once: true });
        });
      });
      if (figure && figure.rsMenu) addToMenu(figure, button, 0); else $('.file-tools', box).prepend(button);
    }).catch(function () { /* 그래프를 그리는 쪽이 오류를 알린다 */ });
  });

  // ------------------------------------------------------------ 오른쪽 목차: 지금 읽는 절 표시
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var heads = tocLinks.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); }).filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      var current = heads.filter(function (h) { return h.getBoundingClientRect().top < innerHeight * 0.35; }).pop() || heads[0];
      document.querySelectorAll('.toc a, .fab-toc a').forEach(function (a) { a.classList.toggle('active', decodeURIComponent(a.hash.slice(1)) === current.id); });
    }, { rootMargin: '0px 0px -60% 0px' });
    heads.forEach(function (h) { spy.observe(h); });
  }

  // ------------------------------------------------------------ 검색
  var input = $('[data-search]');
  var results = $('[data-search-results]');
  var index = null;
  var topbar = $('.topbar');
  var searchOpen = $('[data-search-open]'); // 좁은 화면에서만 보인다

  function openSearch() {
    topbar.classList.add('search-open');
    searchOpen.setAttribute('aria-expanded', 'true');
    input.focus();
  }
  function closeSearch(refocus) {
    if (!topbar.classList.contains('search-open')) return;
    topbar.classList.remove('search-open');
    searchOpen.setAttribute('aria-expanded', 'false');
    input.value = '';
    show([], '');
    if (refocus) searchOpen.focus();
  }
  searchOpen.addEventListener('click', openSearch);
  $('[data-search-close]').addEventListener('click', function () { closeSearch(true); });

  function loadIndex() {
    if (index) return Promise.resolve(index);
    return fetch(ROOT + 'assets/search.json?v=' + body.dataset.ver).then(function (r) { return r.json(); }).then(function (d) { return (index = d); });
  }

  // 소문자로 바꾸되 글자 수를 지킨다(찾은 위치를 원래 글에 그대로 쓴다).
  function fold(s) {
    var low = s.toLowerCase();
    return low.length === s.length ? low : s.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); });
  }
  function split(q) {
    return fold(q).split(/\s+/).filter(function (t, i, all) { return t && all.indexOf(t) === i; });
  }
  // 글에서 찾은 말이 있는 곳들 [시작, 끝]. 겹치면 하나로 합친다.
  function spots(text, terms) {
    var low = fold(text), found = [];
    terms.forEach(function (t) {
      for (var i = low.indexOf(t); i >= 0; i = low.indexOf(t, i + t.length)) found.push([i, i + t.length]);
    });
    found.sort(function (a, b) { return a[0] - b[0]; });
    return found.reduce(function (out, s) {
      var last = out[out.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else out.push(s);
      return out;
    }, []);
  }
  function marked(el, text, terms) {
    var at = 0;
    spots(text, terms).forEach(function (s) {
      var m = document.createElement('mark'); m.textContent = text.slice(s[0], s[1]);
      el.append(text.slice(at, s[0]), m);
      at = s[1];
    });
    el.append(text.slice(at));
    return el;
  }
  function snippet(text, terms) {
    var first = spots(text, terms)[0];
    var s = first ? Math.max(0, first[0] - 30) : 0, e = (first ? first[1] : 30) + 50;
    return (s ? '…' : '') + text.slice(s, e) + (e < text.length ? '…' : '');
  }

  // 같은 대상의 다른 표기(configure.yaml의 search_aliases). 적은 그대로 찾은 것 뒤에 다른 표기로 찾은 것을 덧붙인다.
  var aliases = null, meant = {}; // meant: 여러 대상을 가리키는 표기 → 읽는 사람이 고른 대상
  function loadAliases() {
    if (aliases || !body.dataset.aliases) return Promise.resolve(aliases = aliases || []);
    return fetch(ROOT + 'assets/aliases.json?v=' + body.dataset.aliases).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }).then(function (d) { return (aliases = d); });
  }
  // {hits: 다른 표기로 찾은 것, ask: 어느 대상인지 물을 것 [{word, names}]}. seen은 이미 보인 절이다.
  function searchAliases(docs, terms, seen) {
    var ask = [], known = function (t) { return aliases.filter(function (names) { return names.some(function (n) { return fold(n) === t; }); }); };
    var phrase = terms.join(' ');
    if (terms.length > 1 && known(phrase).length) terms = [phrase]; // 띄어 쓴 이름
    var sets = [{ terms: [], notes: [] }];
    terms.forEach(function (t) {
      var found = known(t);
      if (found.length > 1 && !meant[t]) { ask.push({ word: t, all: found }); found = []; }
      var names = found.length ? (meant[t] || found[0]) : [], next = [];
      sets.forEach(function (s) {
        next.push({ terms: s.terms.concat(t), notes: s.notes });
        names.forEach(function (n) { if (fold(n) !== t) next.push({ terms: s.terms.concat(fold(n)), notes: s.notes.concat(rsT('search.alias', { word: t, name: n })) }); });
      });
      sets = next.slice(0, 60);
    });
    var hits = [];
    sets.filter(function (s) { return s.notes.length; }).forEach(function (s) {
      docs.map(function (d) { return searchDoc(d, s.terms); }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).forEach(function (h) {
        h.parts = h.parts.filter(function (p) { var id = h.d.u + '#' + p.id; return seen[id] ? false : (seen[id] = true); });
        h.terms = s.terms; h.note = s.notes.join(', ');
        if (h.parts.length) hits.push(h);
      });
    });
    return { hits: hits, ask: ask };
  }

  // 문서 하나에서 보여 줄 절을 고른다. 찾는 말이 문서 어딘가에 모두 있어야 한다.
  function searchDoc(d, terms) {
    var title = fold(d.t), whole = fold(d.x);
    var has = function (text) { return terms.filter(function (t) { return text.indexOf(t) >= 0; }); };
    if (has(title + '\n' + whole).length < terms.length) return null;
    var count = function (text) { return terms.reduce(function (n, t) { return n + text.split(t).length - 1; }, 0); };
    var parts = (d.s || [['', '', 0]]).map(function (s, i, all) {
      var text = d.x.slice(s[2], i + 1 < all.length ? all[i + 1][2] : undefined).trim();
      var name = i ? s[1] : d.t, low = fold(text);
      if (text === name || text.indexOf(name + ' ') === 0) text = text.slice(name.length).trim(); // 제목은 따로 보인다
      // 문서 제목에만 있는 말은 문서 첫머리에서만 센다.
      var own = has(i ? low : title + '\n' + low).length;
      return { id: s[0], name: s[1], text: text, own: own,
        all: own > 0 && has(title + '\n' + low).length === terms.length,
        score: count(low) + 10 * has(fold(name)).length };
    });
    var best = parts.filter(function (p) { return p.all; });
    // 찾는 말이 여러 절에 흩어져 있으면 가장 많이 나오는 절 하나를 보인다.
    if (!best.length) best = parts.filter(function (p) { return p.own; }).sort(function (a, b) { return b.own - a.own || b.score - a.score; }).slice(0, 1);
    best.sort(function (a, b) { return b.score - a.score; });
    return { d: d, parts: best.slice(0, 3), score: 10 * has(title).length + count(whole) };
  }

  var chosen = -1, shown = null; // 방향키로 고른 결과, 지금 목록을 만든 검색어
  function choose(n) {
    var all = results.querySelectorAll('[role="option"]');
    chosen = n;
    all.forEach(function (li, i) { li.setAttribute('aria-selected', i === n ? 'true' : 'false'); });
    if (all[n]) { input.setAttribute('aria-activedescendant', all[n].id); all[n].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function toggle(open) {
    results.hidden = !open;
    input.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) choose(-1);
  }

  function show(hits, q, more) {
    more = more || { hits: [], ask: [] };
    results.innerHTML = '';
    shown = q; choose(-1);
    var terms = split(q), n = 0;
    if (!terms.length) { toggle(false); return; }
    if (!hits.length && !more.hits.length && !more.ask.length) {
      var li = document.createElement('li');
      li.className = 'empty'; li.textContent = rsT('search.none');
      results.append(li);
    }
    var add = function (h) {
      var words = h.terms || terms;
      h.parts.forEach(function (part) {
        var li = document.createElement('li');
        li.id = 'search-' + n++; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        var a = document.createElement('a');
        a.tabIndex = -1;
        // find는 도착한 페이지가 읽고 주소에서 바로 지운다.
        a.href = ROOT + h.d.u + '?find=' + encodeURIComponent(h.terms ? words.join(' ') : q) + (part.id ? '#' + encodeURIComponent(part.id) : '');
        a.append(marked(document.createElement('strong'), h.d.t, words));
        if (part.name) { var s = marked(document.createElement('span'), part.name, words); s.className = 'sec'; a.append(s); }
        a.append(marked(document.createElement('span'), snippet(part.text, words), words));
        if (h.note) { var why = document.createElement('span'); why.className = 'alias'; why.textContent = h.note; a.append(why); }
        li.append(a); results.append(li);
      });
    };
    hits.slice(0, 12).forEach(add);
    // 하나의 표기가 여러 대상을 가리키면 어느 것인지 고르게 한다.
    more.ask.forEach(function (x) {
      x.all.forEach(function (names) {
        var li = document.createElement('li'), a = document.createElement('a'), strong = document.createElement('strong'), rest = document.createElement('span');
        li.id = 'search-' + n++; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        a.tabIndex = -1; a.href = '#'; a.className = 'pick-name';
        a.pickName = function () { meant[x.word] = names; };
        strong.textContent = rsT('search.findAs', { name: names[0] });
        rest.textContent = rsT('search.ambiguous', { word: x.word, names: names.join(', ') });
        a.append(strong, rest); li.append(a); results.append(li);
      });
    });
    more.hits.slice(0, 12).forEach(add);
    toggle(true);
  }

  function search() {
    Promise.all([loadIndex(), loadAliases()]).then(function (got) {
      var docs = got[0];
      var q = input.value.trim(), terms = split(q);
      if (q === shown) { toggle(!!terms.length); return; }
      var hits = terms.length ? docs.map(function (d) { return searchDoc(d, terms); }).filter(Boolean)
        .sort(function (a, b) { return b.score - a.score; }) : [], seen = {};
      hits.forEach(function (h) { h.parts.forEach(function (p) { seen[h.d.u + '#' + p.id] = true; }); });
      show(hits, q, terms.length ? searchAliases(docs, terms, seen) : null);
    });
  }
  input.addEventListener('input', function () { meant = {}; search(); });
  input.addEventListener('focus', function () { if (input.value.trim()) search(); });
  input.addEventListener('keydown', function (e) {
    if (e.isComposing) return; // 한글이나 한자를 조합하는 중에 누른 키
    if (e.key === 'Escape') { input.value = ''; show([], ''); closeSearch(true); return; }
    var links = results.hidden ? [] : results.querySelectorAll('a');
    if (!links.length) return;
    if (e.key === 'Enter') { e.preventDefault(); links[Math.max(chosen, 0)].click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); choose((chosen + 1) % links.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); choose(chosen > 0 ? chosen - 1 : links.length - 1); }
  });
  // 지금 문서 안의 결과면 새로 열지 않고 그 자리로 간다(펼친 그래프와 웹 페이지에서 바꿔 둔 값이 남는다). 비교를 보는 중이면 새로 연다.
  results.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && a.pickName) { e.preventDefault(); a.pickName(); shown = null; input.focus(); search(); return; }
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (a.pathname !== location.pathname || body.classList.contains('tm-old')) return;
    e.preventDefault();
    var q = new URLSearchParams(a.search).get('find');
    history.pushState(null, '', location.pathname + a.hash);
    toggle(false); closeSearch(false); input.blur();
    findInPage(q);
  });

  // ------------------------------------------------------------ 찾은 말 칠하기
  // 본문을 고치지 않는 CSS Custom Highlight로 칠한다. 지원하지 않는 브라우저에서는 이동만 한다.
  var painted = window.Highlight && window.CSS && CSS.highlights;
  function clearFind() { if (painted) CSS.highlights.delete('rs-find'); }

  function findInPage(q) {
    var article = $('article.markdown'), terms = split(q || ''), nodes = [], text = '';
    clearFind();
    var walk = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return n.parentElement.closest('.anchor, .page-meta, .byline, .cited-by, .cite-figure, .fig-menu, dialog, script, style, svg, .math, .mermaid, [hidden]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    } });
    while (walk.nextNode()) { nodes.push({ node: walk.currentNode, at: text.length }); text += walk.currentNode.data; }
    var k = 0;
    var ranges = spots(text, terms).map(function (s) {
      var r = document.createRange();
      while (k + 1 < nodes.length && nodes[k + 1].at <= s[0]) k++;
      r.setStart(nodes[k].node, s[0] - nodes[k].at);
      while (k + 1 < nodes.length && nodes[k + 1].at < s[1]) k++;
      r.setEnd(nodes[k].node, s[1] - nodes[k].at);
      return r;
    });
    if (painted && ranges.length) {
      var paint = new Highlight();
      ranges.forEach(function (r) { paint.add(r); });
      CSS.highlights.set('rs-find', paint);
    }

    var id = decodeURIComponent(location.hash.slice(1));
    var start = id && document.getElementById(id);
    // 바로 옮긴다. 부드럽게 움직이는 동안에는 찾은 말의 위치를 잴 수 없다.
    if (start) start.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
    // 절이 길어 찾은 말이 화면 밖에 있으면 거기까지 내려간다. 접힌 「코드 보기」 안에만 있으면 편다.
    var heads = Array.prototype.slice.call(article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id], .footnotes'));
    var next = heads.filter(function (h) {
      return start ? !h.contains(start) && start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING : h.tagName !== 'H1';
    })[0];
    var inside = ranges.filter(function (r) {
      return (!start || r.comparePoint(start, 0) <= 0) && (!next || r.comparePoint(next, 0) > 0);
    });
    var seen = function (r) { return r.getClientRects().length > 0; };
    var target = inside.filter(seen)[0];
    if (!target && inside[0]) {
      var folded = inside[0].startContainer.parentElement.closest('details:not([open])');
      if (folded) { folded.open = true; target = seen(inside[0]) ? inside[0] : null; }
    }
    if (!target) return;
    var box = target.getBoundingClientRect();
    if (box.top < topbar.offsetHeight || box.bottom > innerHeight) scrollTo({ top: scrollY + box.top - innerHeight / 3, behavior: 'instant' });
  }

  (function () {
    var here = new URL(location.href), q = here.searchParams.get('find');
    if (q === null) return;
    // 복사하거나 인용할 주소에 검색어가 남지 않게 한다.
    here.searchParams.delete('find');
    history.replaceState(history.state, '', here);
    var moved = false, events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    var stop = function () { moved = true; };
    events.forEach(function (n) { addEventListener(n, stop, { passive: true }); });
    var go = function () {
      events.forEach(function (n) { removeEventListener(n, stop); });
      if (!moved) findInPage(q); // 읽는 사람이 이미 움직였으면 화면을 옮기지 않는다
    };
    // 수식과 그림이 자리를 잡은 뒤에 옮긴다.
    if (document.readyState === 'complete') go(); else addEventListener('load', function () { setTimeout(go); });
  })();

  document.addEventListener('click', function (e) {
    if (e.target.closest('.search, [data-search-open]')) return;
    toggle(false);
    closeSearch(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') clearFind();
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (searchOpen.offsetParent) openSearch(); else input.focus();
    }
  });

  // ------------------------------------------------------------ 오른쪽 아래 버튼: 목차, 맨 위, 맨 아래
  var tocBtn = $('[data-fab-toc-btn]');
  var tocPanel = $('[data-fab-toc]');
  var pageToc = $('.toc');
  if (pageToc && pageToc.innerHTML.trim()) {
    tocPanel.innerHTML = pageToc.innerHTML;
    tocBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      tocPanel.hidden = !tocPanel.hidden;
      tocBtn.setAttribute('aria-expanded', String(!tocPanel.hidden));
    });
    tocPanel.addEventListener('click', function (e) {
      if (e.target.closest('a')) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', function (e) {
      if (!tocPanel.hidden && !e.target.closest('.fab')) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
    });
  } else {
    tocBtn.hidden = true;
  }

  // 좁은 화면: 버튼을 하나로 접어 두고 누르면 펼친다(넓은 화면에서는 CSS가 늘 펼쳐 둔다).
  var fab = $('[data-fab]');
  var menuBtn = $('[data-fab-menu]');
  function setFabOpen(open) {
    fab.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.title = rsT(open ? 'fab.close' : 'fab.open');
    menuBtn.setAttribute('aria-label', menuBtn.title);
    if (!open) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
  }
  menuBtn.addEventListener('click', function () { setFabOpen(!fab.classList.contains('open')); });
  document.addEventListener('click', function (e) {
    // 목차에서 고르거나 제안하기를 열거나 바깥을 누르면 접는다. 맨 위·맨 아래는 이어서 누를 수 있게 둔다.
    if (fab.classList.contains('open') && (!e.target.closest('.fab') || e.target.closest('.fab-toc a, .fb-open'))) setFabOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !fab.classList.contains('open')) return;
    if (fab.contains(document.activeElement)) menuBtn.focus();
    setFabOpen(false);
  });

  var topBtn = $('[data-fab-top]');
  var bottomBtn = $('[data-fab-bottom]');
  topBtn.addEventListener('click', function () { scrollTo({ top: 0 }); });
  bottomBtn.addEventListener('click', function () { scrollTo({ top: document.documentElement.scrollHeight }); });
  function updateScrollButtons() {
    var y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    topBtn.classList.toggle('dim', y < 40);
    bottomBtn.classList.toggle('dim', y > max - 40);
  }
  addEventListener('scroll', updateScrollButtons, { passive: true });
  addEventListener('resize', updateScrollButtons);
  updateScrollButtons();

  // ------------------------------------------------------------ 앞 판과 비교
  // 정식 판에서 버튼을 누를 때 그 문서의 비교(_diff.json)를 불러온다. 지금 본문은 떼어 두었다가 그대로 되돌린다(독자가 바꾼 값도 남는다).
  (function () {
    var opener = $('[data-compare]'), article = $('article.markdown');
    var make = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    // 타임머신의 주소(?v=커밋)로 들어오면, 지금 보이는 것이 그 판이 아니라는 것을 알린다.
    var wanted = new URLSearchParams(location.search).get('v');
    if (wanted && /^[0-9a-f]{7,40}$/i.test(wanted) && $('.page-meta', article)) {
      var gone = make('p', 'tm-bar', rsT('version.gone', { version: wanted.slice(0, 10) }) + ' ');
      var at = make('a', '', rsT('version.viewOnGithub'));
      at.href = 'https://github.com/' + REPO + '/blob/' + wanted + '/' + DOC.split('/').map(encodeURIComponent).join('/');
      gone.setAttribute('role', 'alert'); gone.append(at); $('.page-meta', article).after(gone);
    }
    var KEEP = '.byline, .page-meta, .cite, .tm-bar, .old-version, .beta-note';
    var live = null, bar = null, nav = null, data = null, hold = null, changes = [], at = 0;
    var libs = null;
    // 지금 문서에 수식이나 다이어그램이 없어도 이전 판에 있으면 그때 불러온다.
    var loading = {};
    // 지난 판과 견주는 페이지(_compare/)가 본문을 넣은 뒤에 부른다. 표와 그림을 살리고 바뀐 곳을 옮겨 다니게 한다.
    window.rsViewDiff = function (at, found) {
      libs = found;
      bar = at;
      body.classList.add('tm-old');
      nav = navBox();
      bar.append(nav);
      setToc(toc());
      changes = findChanges();
      nav.hidden = !changes.length;
      decorate();
      if (changes.length) go(0);
    };
    if (!opener) return;
    libs = JSON.parse(opener.dataset.libs);
    function library(name) {
      return loading[name] = loading[name] || Promise.all(Object.keys(libs[name]).map(function (url) {
        return new Promise(function (done) {
          var css = /\.css$/.test(url), el = document.createElement(css ? 'link' : 'script');
          if (css) { el.rel = 'stylesheet'; el.href = url; } else el.src = url;
          el.integrity = libs[name][url]; el.crossOrigin = 'anonymous';
          el.onload = el.onerror = done;
          document.head.appendChild(el);
        });
      }));
    }
    function decorate() {
      setupMenus();
      setupFilters();
      setupSort();
      if ($('.math:not(.rendered)', article)) (window.katex ? Promise.resolve() : library('math')).then(window.rsRenderMath);
      if ($('pre.mermaid', article)) (window.mermaid ? Promise.resolve() : library('mermaid')).then(window.rsRenderMermaid);
    }

    // 바뀐 곳: 같은 문단·항목·행 안의 표시는 한 곳이다. 사이에 그대로인 내용이 없으면
    // 같은 표나 목록에서 이어진 표시와, 뺀 글 바로 뒤에 더한 글도 한 곳으로 묶는다.
    function findChanges() {
      var UNIT = 'p, li, tr, figcaption, h1, h2, h3, h4, h5, h6', LIST = 'table, ul, ol', groups = [], last = null;
      article.querySelectorAll('ins, del').forEach(function (el) {
        if (el.closest(KEEP) || el.parentElement.closest('ins, del') || !(el.textContent.trim() || el.firstElementChild)) return;
        var joined = false;
        if (last) {
          var unit = el.closest(UNIT);
          joined = !!unit && unit === last.closest(UNIT);
          var list = el.closest(LIST);
          var replaced = el.tagName === 'INS' && groups[groups.length - 1].every(function (x) { return x.tagName === 'DEL'; });
          if (!joined && (replaced || (list && list === last.closest(LIST)))) {
            var range = document.createRange();
            range.setStartAfter(last); range.setEndBefore(el);
            var between = range.cloneContents();
            between.querySelectorAll(KEEP + ', .anchor, .footnote-backref').forEach(function (x) { x.remove(); });
            joined = !between.textContent.trim() && !between.querySelector('img, svg, hr');
          }
        }
        if (joined) groups[groups.length - 1].push(el); else groups.push([el]);
        last = el;
      });
      return groups;
    }
    function release() { if (hold) hold(); hold = null; }
    function go(i) {
      release();
      article.querySelectorAll('.tm-now').forEach(function (el) { el.classList.remove('tm-now'); });
      at = (i + changes.length) % changes.length;
      changes[at].forEach(function (el) { el.classList.add('tm-now'); });
      nav.firstChild.textContent = rsT('compare.position', { total: changes.length, at: at + 1 });
      var target = changes[at][0];
      var show = function () {
        target.style.scrollMarginTop = bar.offsetHeight + 'px'; // 위에 붙는 막대에 가리지 않게
        target.scrollIntoView({ block: 'start', inline: 'nearest' });
      };
      show();
      // 다이어그램과 수식이 늦게 그려져 자리가 밀리면 다시 맞춘다. 독자가 움직이면 그만둔다.
      if (!window.ResizeObserver) return;
      var watch = new ResizeObserver(show), events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
      var timer = setTimeout(release, 3000);
      hold = function () {
        watch.disconnect(); clearTimeout(timer);
        events.forEach(function (e) { removeEventListener(e, release, true); });
      };
      events.forEach(function (e) { addEventListener(e, release, { capture: true, passive: true }); });
      watch.observe(article);
    }
    function navBox() {
      var box = make('div', 'tm-nav'), text = make('span');
      text.setAttribute('role', 'status');
      box.append(text);
      [[rsT('compare.previous'), '↑', -1], [rsT('compare.next'), '↓', 1]].forEach(function (d) {
        var b = make('button', '', d[1] + ' ' + d[0]);
        b.type = 'button'; b.setAttribute('aria-label', d[0]);
        b.addEventListener('click', function () { go(at + d[2]); });
        box.append(b);
      });
      return box;
    }

    function clear(into) {
      var top = true;
      Array.prototype.slice.call(article.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && n.matches(KEEP)) { top = false; return; }
        if (into) (top ? into.head : into.tail).appendChild(n); else n.remove();
      });
    }
    function toc() {
      var ul = make('ul');
      article.querySelectorAll('h2[id], h3[id]').forEach(function (h) {
        if (h.closest('del')) return;
        var copy = h.cloneNode(true);
        copy.querySelectorAll('.anchor, .footnote-ref, del').forEach(function (x) { x.remove(); });
        var li = make('li', 'l' + h.tagName[1]), a = make('a', '', copy.textContent.trim());
        a.href = '#' + h.id; li.append(a); ul.append(li);
      });
      return ul.children.length ? '<p class="toc-title">' + rsT('nav.onThisPage') + '</p>' + ul.outerHTML : '';
    }
    function setToc(html) { [$('.toc'), $('[data-fab-toc]')].forEach(function (el) { if (el) el.innerHTML = html; }); }
    function restore() {
      release();
      changes = [];
      if (!live) return;
      clear();
      article.prepend(live.head);
      article.append(live.tail);
      setToc(live.toc);
      live = null;
      bar.remove(); bar = null;
      body.classList.remove('tm-old');
      opener.setAttribute('aria-pressed', 'false');
    }
    function show() {
      live = { head: document.createDocumentFragment(), tail: document.createDocumentFragment(), toc: ($('.toc') || {}).innerHTML || '' };
      clear(live);
      var t = document.createElement('template');
      t.innerHTML = data.html || '';
      // 제목은 정보 줄 위에 둔다. 지워진 옛 제목도 새 제목 바로 아래에 붙인다.
      var titles = document.createDocumentFragment();
      for (var h1 = t.content.firstElementChild; h1 && h1.tagName === 'H1' && (!titles.children.length || h1.querySelector(':scope > del:only-child')); h1 = t.content.firstElementChild) titles.append(h1);
      bar = make('div', 'tm-bar');
      var text = make('span', '', data.from + ' → ' + data.to + (data.major ? ' · ' + rsT('compare.restructured') : ''));
      text.setAttribute('role', 'status');
      var before = make('a', '', rsT('editions.textOf', { version: data.from })), back = make('button', '', rsT('compare.toText'));
      before.href = opener.dataset.from; back.type = 'button';
      back.addEventListener('click', function () { restore(); opener.focus({ preventScroll: true }); });
      nav = navBox();
      bar.append(text, nav, before, back);
      // 크게 바뀐 문서는 색칠하지 않고 지금 본문을 그대로 보인다.
      if (data.major) {
        article.prepend(live.head.cloneNode(true));
        article.append(live.tail.cloneNode(true));
      } else {
        article.prepend(titles);
        article.append(t.content);
      }
      $('.page-meta', article).after(bar);
      body.classList.add('tm-old');
      opener.setAttribute('aria-pressed', 'true');
      setToc(toc());
      changes = data.major ? [] : findChanges();
      nav.hidden = !changes.length;
      if (!data.major) decorate();
      if (changes.length) go(0);
    }
    opener.setAttribute('aria-pressed', 'false');
    opener.addEventListener('click', function () {
      if (live) return restore();
      (data ? Promise.resolve(data) : fetch(new URL('_diff.json', location.href)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }))
        .then(function (d) { data = d; if (!live) show(); })
        .catch(function () {
          var p = make('p', 'tm-bar', rsT('compare.failed'));
          p.setAttribute('role', 'alert'); $('.page-meta', article).after(p);
          setTimeout(function () { p.remove(); }, 6000);
        });
    });
  })();

  // ------------------------------------------------------------ 베타 링크
  if ($('[data-beta-link]')) $('[data-beta-link]').addEventListener('click', function () {
    var button = this, url = button.dataset.betaLink, done = function (label) {
      button.textContent = label;
      setTimeout(function () { button.textContent = rsT('editions.copyBetaLink'); }, 1500);
    };
    var show = function () { window.prompt(rsT('editions.betaLink'), url); };
    if (!navigator.clipboard) return show();
    navigator.clipboard.writeText(url).then(function () { done(rsT('action.copied')); }, show);
  });

  // ------------------------------------------------------------ 제안하기
  var dialog = $('[data-fb]');
  if (!dialog) return; // 제안하기가 없는 사이트
  var form = $('[data-fb-form]');
  var countBadges = document.querySelectorAll('[data-fb-count]'); // 제안하기 버튼과 접힌 버튼
  var issuesBox = $('[data-fb-issues]');
  var list = $('[data-fb-list]');
  var CACHE_KEY = 'rs-open-issues:' + (VIA_GITHUB ? 'all:' : '') + REPO;
  var CACHE_MS = 5 * 60 * 1000;


  var box = modal(dialog, $('[data-fb-close]'));
  function openDialog() {
    box.open();
    if (!form.hidden) form.elements.body.focus();
  }

  // 문장을 골라 제안하기: 고른 글을 폼의 인용 칸에 넣는다.
  // 인용문, 가까운 제목, 보고 있던 판은 보낼 때 제안 내용 앞에 붙이므로 접수처는 달라지지 않는다.
  var quoteBox = $('[data-fb-quote]');
  var BODY_MAX = 10000; // 접수처의 한도(relay의 LIMITS.body)
  var quote = null;

  // GitHub에서 서식, 태그, 목록으로 읽히지 않게 한다.
  function escapeMd(text) {
    return text.replace(/[\\`*_{}\[\]<>#|~$&]/g, '\\$&').replace(/^([-+=])/gm, '\\$1').replace(/^(\d+)([.)])/gm, '$1\\$2');
  }
  function mdLink(text, url) {
    return '[' + escapeMd(text) + '](' + url.replace(/[()@]/g, function (c) { return '%' + c.charCodeAt(0).toString(16); }) + ')';
  }
  function quoted() {
    if (!quote) return '';
    return escapeMd(quote.text).split('\n').map(function (l) { return '> ' + l; }).join('\n>\n')
      + '\n\n' + rsT('feedback.location') + ' ' + mdLink(quote.heading, quote.page + quote.hash)
      + (quote.version ? ' · ' + rsT('feedback.version') + ' ' + mdLink(quote.version, quote.versionUrl + (/^https:\/\/github\.com\//.test(quote.versionUrl) ? '' : quote.hash)) : '') + '\n\n';
  }
  function setQuote(q) {
    quote = q;
    quoteBox.hidden = !q;
    form.elements.body.maxLength = BODY_MAX - quoted().length;
    if (!q) return;
    $('blockquote', quoteBox).textContent = q.text;
    $('.note', quoteBox).textContent = rsT('cite.title', { title: q.heading }) + (q.version ? ' · ' + rsT('feedback.version') + ' ' + q.version : '');
  }
  $('[data-fb-unquote]').addEventListener('click', function () { setQuote(null); form.elements.body.focus(); });
  addPick(rsT('feedback.suggestHere'), function (q) {
    setQuote(q);
    status.textContent = '';
    openDialog();
  });

  $('[data-fb-open]').addEventListener('click', openDialog);

  // 이 문서에 들어온 제안: 공개 저장소의 「제안」 이슈를 읽어 이 문서 것만 고른다.
  function pageUrls() {
    var here = location.origin + location.pathname;
    var decoded = here;
    try { decoded = decodeURI(here); } catch (e) { /* 그대로 */ }
    return [here, decoded];
  }

  function belongsHere(issue) {
    var text = issue.body || '';
    if (text.indexOf('<!-- doc: ' + DOC + ' -->') >= 0) return true;
    var decodedText = text;
    try { decodedText = decodeURI(text); } catch (e) { /* 그대로 */ }
    return pageUrls().some(function (u) {
      return text.indexOf('(' + u + ')') >= 0 || decodedText.indexOf('(' + u + ')') >= 0;
    });
  }

  function fetchIssues() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (c && Date.now() - c.at < CACHE_MS) return Promise.resolve(c.issues);
    } catch (e) { /* 캐시 무시 */ }
    // 주소로 연 이슈에는 외부 사람이 라벨을 붙일 수 없어, 라벨 없이 읽고 본문의 표시로 고른다.
    var url = 'https://api.github.com/repos/' + REPO + '/issues?state=open&per_page=100' + (VIA_GITHUB ? '' : '&labels=' + encodeURIComponent('제안'));
    return fetch(url, { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (all) {
        var issues = all.filter(function (i) { return !i.pull_request; }).map(function (i) {
          return { n: i.number, t: i.title, s: i.state, u: i.html_url, d: i.created_at, b: i.body };
        });
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), issues: issues })); } catch (e) { /* 무시 */ }
        return issues;
      });
  }

  function renderIssues() {
    fetchIssues().then(function (issues) {
      var mine = issues.filter(function (i) { return belongsHere({ body: i.b }); });
      list.innerHTML = '';
      countBadges.forEach(function (b) { b.hidden = mine.length === 0; b.textContent = mine.length; });
      $('[data-fb-open]').classList.toggle('has-issues', mine.length > 0);
      issuesBox.hidden = mine.length === 0;
      mine.forEach(function (i) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = i.u; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = i.t.replace(/^\[(?:제안|지적|Suggestion)\]\s*/, '') + ' #' + i.n;
        var date = document.createElement('time');
        date.textContent = i.d.slice(0, 10);
        li.append(a, date);
        list.append(li);
      });
    }).catch(function () { /* 목록을 못 읽어도 폼은 그대로 쓴다 */ });
  }
  renderIssues();

  var consent = form.elements.consent;
  var contactBox = $('[data-fb-contact]');
  var noContact = $('[data-fb-no-contact]');
  var status = $('[data-fb-status]');
  var submit = $('button[type=submit]', form);

  if (consent) consent.addEventListener('change', function () {
    contactBox.hidden = !consent.checked;
    noContact.hidden = consent.checked;
    if (!consent.checked) form.elements.contact.value = '';
  });

  // 이보다 긴 주소는 GitHub이 거절한다(로그인하기 전에는 7,000자 안팎부터).
  var URL_MAX = 6000;
  function openIssue() {
    var title = document.title.split(' · ')[0];
    var evidence = form.elements.evidence.value.trim();
    var head = '**' + rsT('feedback.document') + '**: [' + title.replace(/[\[\]]/g, '') + '](' + location.origin + location.pathname + ')\n\n';
    var content = '### ' + rsT('feedback.body') + '\n\n' + quoted() + form.elements.body.value.trim() + (evidence ? '\n\n### ' + rsT('feedback.evidence') + '\n\n' + evidence : '');
    var mark = DOC ? '\n\n<!-- doc: ' + DOC + ' -->' : '';
    function address(text) {
      return 'https://github.com/' + REPO + '/issues/new?title=' + encodeURIComponent(('[' + rsT('feedback.prefix') + '] ' + title).slice(0, 200).toWellFormed())
        + '&body=' + encodeURIComponent((head + text + mark).toWellFormed());
    }
    function show(url, message) {
      status.textContent = message + ' ';
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = rsT('feedback.openIssuePage');
      status.append(a);
      sessionStorage.removeItem(CACHE_KEY);
    }
    var url = address(content);
    if (url.length <= URL_MAX) {
      window.open(url, '_blank', 'noopener');
      show(url, rsT('feedback.submitOnPage'));
      return;
    }
    // 긴 글은 주소에 담지 못하므로 복사해 두고 붙여 넣게 한다. 복사가 끝난 뒤에 창을 열면 팝업 차단에 걸리므로 링크로 보인다.
    var short = address(rsT('feedback.pasteHere'));
    Promise.resolve().then(function () { return navigator.clipboard.writeText(content); }).then(function () {
      show(short, rsT('feedback.copied'));
    }, function () {
      show(short, rsT('feedback.tooLong'));
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    // 인용문만 있는 제안이 되지 않게 한다.
    if (!form.elements.body.value.trim()) { status.textContent = rsT('feedback.writeBody'); form.elements.body.focus(); return; }
    if (VIA_GITHUB) { openIssue(); return; } // 등록했는지 알 수 없으므로 적은 글은 남겨 둔다
    var payload = {
      repo: REPO,
      doc_path: DOC,
      page_url: location.origin + location.pathname,
      page_title: document.title.split(' · ')[0],
      body: quoted() + form.elements.body.value.trim(),
      evidence: form.elements.evidence.value,
      consent: consent.checked,
      contact: consent.checked ? form.elements.contact.value : '',
      website: form.elements.website.value
    };
    submit.disabled = true;
    status.textContent = rsT('feedback.sending');
    fetch(ENDPOINT + '/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
    }).then(function (r) {
      if (!r.ok) {
        status.textContent = rsT(r.data.error ? RELAY_MESSAGES[r.data.error] || r.data.error : 'feedback.failed');
        return;
      }
      form.reset();
      setQuote(null);
      contactBox.hidden = true; noContact.hidden = false;
      status.textContent = rsT('feedback.thanks') + ' ';
      if (r.data.url) {
        var a = document.createElement('a');
        a.href = r.data.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = rsT('feedback.viewIssue');
        status.append(a);
      }
      sessionStorage.removeItem(CACHE_KEY);
      setTimeout(renderIssues, 1500);
    }).catch(function () {
      status.textContent = rsT('feedback.unreachable');
    }).finally(function () {
      submit.disabled = false;
    });
  });
})();
