(function () {
  var library = window.rsKit.library, fetched = window.rsKit.fetched, drawing = window.rsKit.drawing;
  var ABC = [['abcjs@6.7.3/dist/abcjs-basic-min.js', 'sha384-7FwdlK0Td0gOOtFTcUymgFHmpCKEObB1/99Ddjh7jBsLNTJJWVUqZ90IDtMBQtdm']];
  var OSMD = [['opensheetmusicdisplay@3.0.0/build/opensheetmusicdisplay.min.js', 'sha384-BvGELjnvuscwJK84Xwt8yzm5PQJJNINcqI9zCpdZAnNrd8L9OAJISKpw3Vtw5nf6']];
  var DOT = [['@viz-js/viz@3.32.0/dist/viz-global.js', 'sha384-jEBQYD8dVT8bgi10SyP4TCqUsQLP9ZrVF6hEsMzSnB6juQYl/LerH0Zt4xb0bbHD']];
  var TOPO = [['topojson-client@3.1.0/dist/topojson-client.min.js', 'sha384-Ukv1p/xTma6P4/2bY5KzWBw+ydSpXmhCMtyciIQVDJ1RmOxtCYNMF1uXT9T63H67']];
  var KML = [['@tmcw/togeojson@7.1.4/dist/togeojson.umd.js', 'sha384-19gzTZb6yS6knptNA9h4CfAUWNJe2tycYj7DA0G4pfxBgZ/mjwAzS1BiJnnkuBft']];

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
})();
