// GeoJSON 지도. site.js가 지도를 처음 그릴 때만 불러온다.
// 지도를 옮기고 키우는 일은 Leaflet이 한다. 바탕의 해안선(land.json)은 Natural Earth 1:50m이고, 바깥 지도 서버는 부르지 않는다.
window.rsDrawMap = (function () {
  var LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet';
  var FILES = [
    ['link', LEAFLET + '.css', 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H'],
    ['script', LEAFLET + '.js', 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH'],
  ];
  var LAND = new URL('land.json' + new URL(document.currentScript.src).search, document.currentScript.src).href;
  var leaflet = null, land = null;

  function once() {
    leaflet = leaflet || Promise.all(FILES.map(function (f) {
      return new Promise(function (done, fail) {
        var el = document.createElement(f[0]);
        if (f[0] === 'link') { el.rel = 'stylesheet'; el.href = f[1]; } else el.src = f[1];
        el.integrity = f[2]; el.crossOrigin = 'anonymous';
        el.onload = done;
        el.onerror = function () { el.remove(); fail(new Error(rsT('지도 라이브러리(Leaflet)를 불러오지 못했습니다'))); };
        document.head.appendChild(el);
      });
    })).catch(function (e) { leaflet = null; throw e; });
    return leaflet;
  }
  function coast() {
    land = land || fetch(LAND).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { land = null; throw new Error(rsT('지도의 해안선을 불러오지 못했습니다')); });
    return land;
  }

  function features(data) {
    if (data && data.type === 'FeatureCollection') return data.features;
    if (data && data.type === 'Feature') return [data];
    if (data && (data.coordinates || data.geometries)) return [{ type: 'Feature', properties: {}, geometry: data }];
    throw new Error(rsT('GeoJSON이 아닙니다'));
  }

  function check(list) {
    var visit = function (c) {
      if (typeof c[0] !== 'number') return c.forEach(visit);
      if (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) throw new Error(rsT('좌표가 범위를 벗어났습니다(경도 -180~180, 위도 -90~90, 경도가 먼저): {value}', { value: c.slice(0, 2).join(', ') }));
    };
    list.forEach(function geometry(g) {
      if (g.type === 'Feature') { if (g.geometry) geometry(g.geometry); }
      else if (g.geometries) g.geometries.forEach(geometry);
      else visit(g.coordinates);
    });
  }

  // 속성 가운데 값이 있는 것: [[이름, 글], ...]
  function facts(f) {
    var p = f.properties || {};
    return Object.keys(p).filter(function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ''; })
      .map(function (k) { return [k, typeof p[k] === 'object' ? JSON.stringify(p[k]) : String(p[k])]; });
  }

  return function (data, theme, div) {
    var list = features(data).filter(function (f) { return f.geometry; });
    if (!list.length) throw new Error(rsT('지도에 그릴 것이 없습니다'));
    check(list);
    // 화면 낭독기와 정적 그림의 설명에는 도형마다 첫 속성의 값을 쓴다.
    var names = list.map(facts).filter(function (x) { return x.length; }).map(function (x) { return x[0][1]; });
    div.setAttribute('role', 'region');
    div.setAttribute('aria-label', rsT('지도') + (names.length ? ': ' + names.slice(0, 20).join(', ') + (names.length > 20 ? ' ' + rsT('외 {n}곳', { n: names.length - 20 }) : '') : ''));

    return Promise.all([once(), coast()]).then(function (got) {
      if (!div.isConnected) return null; // 그 사이 다시 그렸거나 미리보기를 닫았다
      var L = window.L, color = theme.palette[0];
      var map = L.map(div, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: .25, zoomDelta: 1, minZoom: 1, maxZoom: 14, fadeAnimation: false,
        zoomAnimation: !matchMedia('(prefers-reduced-motion: reduce)').matches });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
      // 글을 읽으며 내리는 휠을 지도가 가로채지 않게, 지도를 한 번 누른 뒤에만 휠로 키운다.
      map.on('click focus', function () { map.scrollWheelZoom.enable(); }).on('mouseout blur', function () { map.scrollWheelZoom.disable(); });
      L.geoJSON(got[1], { interactive: false, attribution: rsT('해안선: Natural Earth'), style: { className: 'rs-land', weight: 1, fillOpacity: 1 } }).addTo(map);

      var content = function (f) {
        var t = document.createElement('table');
        facts(f).forEach(function (x) {
          var tr = t.insertRow(), th = document.createElement('th');
          th.textContent = x[0]; tr.append(th);
          tr.insertCell().textContent = x[1];
        });
        return t;
      };
      // 넓은 것부터 그려 점이 면에 가리지 않게 한다.
      var rank = function (f) { return /Polygon/.test(f.geometry.type) ? 0 : /Line/.test(f.geometry.type) ? 1 : 2; };
      var layer = L.geoJSON(list.slice().sort(function (a, b) { return rank(a) - rank(b); }), {
        style: { color: color, weight: 2, fillOpacity: .25 },
        pointToLayer: function (f, at) { return L.circleMarker(at, { radius: 5 }); },
        onEachFeature: function (f, item) { if (facts(f).length) item.bindPopup(function () { return content(f); }); },
      });
      layer.eachLayer(function dot(item) {
        if (item.eachLayer) item.eachLayer(dot);
        else if (item instanceof L.CircleMarker) item.setStyle({ color: theme.bg, weight: 1, fillColor: color, fillOpacity: 1 });
      });
      layer.addTo(map);
      // 한 점이거나 아주 좁으면 둘레가 보이게 넓힌다.
      var b = layer.getBounds();
      var w = Math.max(1 - (b.getEast() - b.getWest()), 0) / 2, h = Math.max(1 - (b.getNorth() - b.getSouth()), 0) / 2;
      b = L.latLngBounds([b.getSouth() - h, b.getWest() - w], [b.getNorth() + h, b.getEast() + w]);
      var fit = function () { map.fitBounds(b, { padding: [36, 28], animate: false }); };
      fit();
      // 숨어 있는 동안에는 크기가 0이라 맞출 수 없다. 처음 보일 때 한 번 맞춘다.
      if (!div.clientWidth) new ResizeObserver(function (_, me) { if (div.clientWidth) { me.disconnect(); map.invalidateSize(); fit(); } }).observe(div);
      // 키보드로도 점과 면의 정보를 열 수 있게 한다.
      layer.eachLayer(function key(item) {
        if (item.eachLayer && !item.getElement) return item.eachLayer(key);
        var el = item.getElement && item.getElement();
        if (!el || !item.getPopup()) return;
        el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button');
        el.setAttribute('aria-label', facts(item.feature)[0][1]);
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.openPopup(); } if (e.key === 'Escape') item.closePopup(); });
      });
      return map;
    });
  };
})();
