// drawMap(데이터, 옵션): js run, js static 블록의 지도. site.js가 처음 쓸 때만 불러온다.
// 데이터와 옵션(label, color, size, bounds, land)은 python run의 draw_map(site/geo.py)과 같다. 한쪽을 바꾸면 다른 쪽도 바꾼다.
// 지도를 옮기고 키우는 일은 Leaflet이 한다. 바탕의 해안선(land.json)은 Natural Earth 1:50m이고, 바깥 지도 서버는 부르지 않는다.
window.rsDrawMap = (function () {
  var LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet';
  var FILES = [
    ['link', LEAFLET + '.css', 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H'],
    ['script', LEAFLET + '.js', 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH'],
  ];
  var LAND = new URL('land.json' + new URL(document.currentScript.src).search, document.currentScript.src).href;
  var LON = ['lon', 'lng', 'longitude', '경도'], LAT = ['lat', 'latitude', '위도'];
  var leaflet = null, land = null;

  function once() {
    leaflet = leaflet || Promise.all(FILES.map(function (f) {
      return new Promise(function (done, fail) {
        var el = document.createElement(f[0]);
        if (f[0] === 'link') { el.rel = 'stylesheet'; el.href = f[1]; } else el.src = f[1];
        el.integrity = f[2]; el.crossOrigin = 'anonymous';
        el.onload = done;
        el.onerror = function () { el.remove(); fail(new Error('지도 라이브러리(Leaflet)를 불러오지 못했습니다')); };
        document.head.appendChild(el);
      });
    })).catch(function (e) { leaflet = null; throw e; });
    return leaflet;
  }
  function coast() {
    land = land || fetch(LAND).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { land = null; throw new Error('지도의 해안선을 불러오지 못했습니다'); });
    return land;
  }

  // GeoJSON, 또는 경도·위도 열이 있는 행의 배열(csv()의 결과) → 도형 목록
  function features(data) {
    if (Array.isArray(data)) {
      if (!data.length) throw new Error('drawMap: 데이터가 비어 있습니다');
      if (data.every(function (d) { return d && (Array.isArray(d) || d.type === 'FeatureCollection' || (d.type === 'Feature' && d.geometry !== undefined) || Array.isArray(d.coordinates) || Array.isArray(d.geometries)); })) return [].concat.apply([], data.map(features));
      var keys = Object.keys(data[0]), pick = function (names) { return keys.filter(function (k) { return names.indexOf(k.toLowerCase()) >= 0; })[0]; };
      var x = pick(LON), y = pick(LAT);
      if (!x || !y) throw new Error('drawMap: 경도(lon)와 위도(lat) 열이 없습니다');
      return data.map(function (row, i) {
        var p = {}, at = [row[x], row[y]];
        if (!at.every(function (v) { return typeof v === 'number' && isFinite(v); })) throw new Error('drawMap: ' + (i + 1) + '번째 행의 좌표가 숫자가 아닙니다');
        keys.forEach(function (k) { if (k !== x && k !== y) p[k] = row[k]; });
        return { type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: at } };
      });
    }
    if (data && data.type === 'FeatureCollection') return data.features;
    if (data && data.type === 'Feature') return [data];
    if (data && (data.coordinates || data.geometries)) return [{ type: 'Feature', properties: {}, geometry: data }];
    throw new Error('drawMap: GeoJSON이나 경도·위도 열이 있는 표가 아닙니다');
  }

  function check(list) {
    var visit = function (c) {
      if (typeof c[0] !== 'number') return c.forEach(visit);
      if (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 85) throw new Error('drawMap: 좌표가 범위를 벗어났습니다(경도 -180~180, 위도 -85~85, 경도가 먼저): ' + c.slice(0, 2).join(', '));
    };
    list.forEach(function geometry(g) {
      if (g.type === 'Feature') { if (g.geometry) geometry(g.geometry); }
      else if (g.geometries) g.geometries.forEach(geometry);
      else visit(g.coordinates);
    });
  }

  var KNOWN = ['label', 'color', 'size', 'bounds', 'land', 'popup', 'height'];
  return function (data, options, theme, div) {
    var o = Object.assign({ size: 5, land: true, popup: true, height: 420 }, options);
    Object.keys(o).forEach(function (k) { if (KNOWN.indexOf(k) < 0) throw new Error('drawMap: 모르는 옵션 ' + k + '(쓸 수 있는 것: ' + KNOWN.join(', ') + ')'); });
    var list = features(data).filter(function (f) { return f.geometry; });
    if (!list.length) throw new Error('drawMap: 데이터가 비어 있습니다');
    check(list);
    var has = function (f, k) { var v = (f.properties || {})[k]; return v !== undefined && v !== null && v !== ''; };
    var popup = o.popup === true ? null : [].concat(o.popup || []);
    ['label', 'color'].map(function (k) { return [k, o[k]]; }).concat((popup || []).map(function (k) { return ['popup', k]; })).forEach(function (x) {
      if (x[1] && !list.some(function (f) { return has(f, x[1]); })) throw new Error('drawMap: ' + x[0] + '에 적은 속성이 데이터에 없습니다: ' + x[1]);
    });
    var kinds = [];
    if (o.color) list.forEach(function (f) { if (has(f, o.color) && kinds.indexOf(String(f.properties[o.color])) < 0) kinds.push(String(f.properties[o.color])); });
    if (kinds.length > theme.palette.length) throw new Error('drawMap: color의 갈래는 ' + theme.palette.length + '개까지입니다(' + kinds.length + '개)');
    var colorOf = function (f) { return !o.color ? theme.palette[0] : has(f, o.color) ? theme.palette[kinds.indexOf(String(f.properties[o.color]))] : theme.soft; };

    div.style.height = typeof o.height === 'number' ? o.height + 'px' : o.height;
    var names = o.label ? list.filter(function (f) { return has(f, o.label); }).map(function (f) { return f.properties[o.label]; }) : [];
    div.setAttribute('role', 'region');
    div.setAttribute('aria-label', '지도' + (names.length ? ': ' + names.slice(0, 20).join(', ') + (names.length > 20 ? ' 외 ' + (names.length - 20) + '곳' : '') : ''));
    if (kinds.length) {
      var legend = document.createElement('p');
      legend.className = 'rs-map-legend';
      kinds.forEach(function (k, i) {
        var item = document.createElement('span'), dot = document.createElement('i');
        dot.style.background = theme.palette[i];
        item.append(dot, k); legend.append(item);
      });
      div.after(legend);
    }

    return Promise.all([once(), o.land ? coast() : null]).then(function (got) {
      if (!div.isConnected) return null; // 그 사이 다시 실행했다
      var L = window.L;
      var map = L.map(div, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: .25, zoomDelta: 1, minZoom: 1, maxZoom: 14, fadeAnimation: false,
        zoomAnimation: !matchMedia('(prefers-reduced-motion: reduce)').matches });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
      // 글을 읽으며 내리는 휠을 지도가 가로채지 않게, 지도를 한 번 누른 뒤에만 휠로 키운다.
      map.on('click focus', function () { map.scrollWheelZoom.enable(); }).on('mouseout blur', function () { map.scrollWheelZoom.disable(); });
      if (got[1]) L.geoJSON(got[1], { interactive: false, attribution: '해안선: Natural Earth', style: { className: 'rs-land', weight: 1, fillOpacity: 1 } }).addTo(map);

      var content = function (f) {
        var t = document.createElement('table');
        (popup || Object.keys(f.properties || {})).forEach(function (k) {
          if (!has(f, k)) return;
          var v = f.properties[k], tr = t.insertRow(), th = document.createElement('th');
          th.textContent = k; tr.append(th);
          tr.insertCell().textContent = typeof v === 'object' ? JSON.stringify(v) : v;
        });
        return t.rows.length ? t : null;
      };
      // 넓은 것부터 그려 점이 면에 가리지 않게 한다.
      var rank = function (f) { return /Polygon/.test(f.geometry.type) ? 0 : /Line/.test(f.geometry.type) ? 1 : 2; };
      var layer = L.geoJSON(list.slice().sort(function (a, b) { return rank(a) - rank(b); }), {
        style: function (f) { return { color: colorOf(f), weight: 2, fillOpacity: .25 }; },
        pointToLayer: function (f, at) { return L.circleMarker(at, { radius: o.size, color: theme.bg, weight: 1, fillColor: colorOf(f), fillOpacity: 1 }); },
        onEachFeature: function (f, item) {
          if (/Point/.test(f.geometry.type)) item.options.style = null;
          if (o.label && has(f, o.label)) item.bindTooltip(String(f.properties[o.label]).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }),
            { permanent: true, direction: rank(f) === 2 ? 'right' : 'center', offset: rank(f) === 2 ? [o.size, 0] : [0, 0], className: 'rs-map-label' });
          if (o.popup !== false && content(f)) item.bindPopup(function () { return content(f); });
        },
      });
      // 점에는 style이 적용되지 않게(테두리는 바탕색) 다시 정한다.
      layer.eachLayer(function dot(item) {
        if (item.eachLayer) item.eachLayer(dot);
        else if (item instanceof L.CircleMarker) item.setStyle({ color: theme.bg, weight: 1, fillOpacity: 1 });
      });
      layer.addTo(map);
      var b = o.bounds ? L.latLngBounds([o.bounds[1], o.bounds[0]], [o.bounds[3], o.bounds[2]]) : layer.getBounds();
      if (!o.bounds) {
        // 한 점이거나 아주 좁으면 둘레가 보이게 넓힌다.
        var w = Math.max(1 - (b.getEast() - b.getWest()), 0) / 2, h = Math.max(1 - (b.getNorth() - b.getSouth()), 0) / 2;
        b = L.latLngBounds([b.getSouth() - h, b.getWest() - w], [b.getNorth() + h, b.getEast() + w]);
      }
      var fit = function () { map.fitBounds(b, { padding: o.bounds ? [0, 0] : [36, 28], animate: false }); };
      fit();
      // 이름은 점의 오른쪽, 왼쪽, 위, 아래 가운데 다른 이름과 점을 가리지 않는 첫 자리에 둔다. 자리가 없으면 숨기고, 키우면 다시 나온다.
      var tips = [], dots = [];
      layer.eachLayer(function each(item) {
        if (item.eachLayer) return item.eachLayer(each);
        if (item instanceof L.CircleMarker) dots.push(item);
      });
      layer.eachLayer(function (item) { if (item.getTooltip && item.getTooltip()) tips.push({ tip: item.getTooltip(), dot: item instanceof L.CircleMarker }); });
      tips.sort(function (a, b) { return b.dot - a.dot; });
      var tidy = function () {
        var used = dots.map(function (d) { var p = map.latLngToContainerPoint(d.getLatLng()), r = o.size; return { left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r }; });
        var origin = div.getBoundingClientRect();
        tips.forEach(function (t) {
          var el = t.tip.getElement();
          if (!el) return;
          var ok = (t.dot ? ['right', 'left', 'top', 'bottom'] : ['center', 'top', 'bottom']).some(function (side) {
            t.tip.options.direction = side;
            t.tip.options.offset = L.point(!t.dot ? [0, 0] : side === 'right' ? [o.size - 4, 0] : side === 'left' ? [4 - o.size, 0] : [0, side === 'top' ? 4 - o.size : o.size - 4]);
            t.tip.update();
            var r = el.getBoundingClientRect(), x = origin.left + div.clientLeft, y = origin.top + div.clientTop;
            var box = { left: r.left - x + 2, right: r.right - x - 2, top: r.top - y + 3, bottom: r.bottom - y - 3 };
            if (used.some(function (u) { return box.left < u.right && u.left < box.right && box.top < u.bottom && u.top < box.bottom; })) return false;
            used.push(box);
            return true;
          });
          el.style.visibility = ok ? '' : 'hidden';
        });
      };
      map.on('zoomend resize', tidy);
      tidy();
      // 숨어 있는 동안에는 크기가 0이라 맞출 수 없다. 처음 보일 때 한 번 맞춘다.
      if (!div.clientWidth) new ResizeObserver(function (_, me) { if (div.clientWidth) { me.disconnect(); map.invalidateSize(); fit(); tidy(); } }).observe(div);
      // 키보드로도 점과 면의 정보를 열 수 있게 한다.
      layer.eachLayer(function key(item) {
        if (item.eachLayer && !item.getElement) return item.eachLayer(key);
        var el = item.getElement && item.getElement();
        if (!el || !item.getPopup()) return;
        el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button');
        var first = item.feature && (o.label && has(item.feature, o.label) ? item.feature.properties[o.label] : content(item.feature).rows[0].cells[1].textContent);
        el.setAttribute('aria-label', first || '정보 보기');
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.openPopup(); } if (e.key === 'Escape') item.closePopup(); });
      });
      return map;
    });
  };
})();
