// 데이터 사전. datapackage.json(Frictionless Data Package)에 적은 열의 뜻을 표와 그래프 아래에 보이고, 값이 적은 규칙에 맞는지 본다.
import { table } from './csvtable.js';
import { esc, isObject, isOutside, join, loose, parent } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

const FILE = 'datapackage.json';
const BIG = 20_000_000;  // 이보다 큰 데이터는 값을 보지 않는다
const EXAMPLES = 3, KINDS = 10;  // 알림 하나에 적을 값, 파일 하나에 적을 알림의 수

const list = v => Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
const text = v => typeof v === 'string' ? v.trim() : '';
const json = data => { try { return JSON.parse(loose(data)); } catch { return undefined; } };
/** 값만 적거나 {value, label}로 적는 목록(categories, missingValues)을 [{value, label}]로. */
const labelled = v => list(v).map(x => isObject(x) ? { value: x.value, label: text(x.label) } : { value: x, label: '' });

/** 데이터 묶음의 파일들. 규격대로 datapackage.json이 있는 폴더 아래만 받는다. */
const pathsOf = (resource, dir) => list(resource.path).filter(p => typeof p === 'string' && !isOutside(p) && !p.split('/').includes('..')).map(p => join(dir, p));

/** 열을 적은 것. 다른 파일에 두었으면 읽는다. 없거나 읽을 수 없으면 null. */
function schemaOf(resource, dir, read) {
  let schema = resource.schema;
  if (typeof schema === 'string') {
    const data = isOutside(schema) || schema.split('/').includes('..') ? null : read(join(dir, schema));
    schema = data ? json(data) : null;
  }
  if (!isObject(schema) || !Array.isArray(schema.fields)) return null;
  return { ...schema, fields: schema.fields.filter(f => isObject(f) && typeof f.name === 'string') };
}

/** 기본 키(primaryKey)로 적은 열 이름. 없으면 빈 목록 */
export const primaryKeyOf = dict => list(dict?.schema.primaryKey).map(n => String(n).trim());

/** 데이터 파일을 설명한 {resource, schema}. 그 폴더부터 위로 올라가며 가장 가까운 것을 쓴다. read(경로)는 파일의 내용이나 null이다. */
export function find(file, read) {
  for (let dir = parent(file); ; dir = parent(dir)) {
    const data = read(join(dir, FILE)), pack = data ? json(data) : null;
    for (const resource of isObject(pack) ? list(pack.resources) : []) {
      if (!isObject(resource) || !pathsOf(resource, dir).includes(file)) continue;
      const schema = schemaOf(resource, dir, read);
      if (schema) return { resource, schema };
    }
    if (dir === '.') return null;
  }
}

/** 저장소의 datapackage.json에 적은 파일들과 datapackage.json, 열을 적은 파일. {files, missing: 없는 파일, outside: 저장소 밖의 주소} */
export function packedFiles(names, read) {
  const files = new Set(), missing = new Set(), outside = new Set(), all = new Set(names);
  for (const file of names.filter(f => f.split('/').at(-1) === FILE && !f.split('/').some(s => /^[._]/.test(s) || s === 'node_modules'))) {
    const dir = parent(file), pack = json(read(file)), resources = isObject(pack) ? list(pack.resources).filter(isObject) : [];
    for (const r of resources) {
      const inside = pathsOf(r, dir);
      for (const p of list(r.path)) if (typeof p === 'string' && !inside.includes(join(dir, p))) outside.add(p);
      for (const p of inside) (all.has(p) ? files : missing).add(p);
      if (typeof r.schema === 'string' && !isOutside(r.schema) && !r.schema.split('/').includes('..') && all.has(join(dir, r.schema))) files.add(join(dir, r.schema));
      if (inside.some(p => all.has(p))) files.add(file);
    }
  }
  return { files: [...files], missing: [...missing], outside: [...outside] };
}

/** 데이터의 출처(resource의 sources) [{title, path: 저장소 안의 파일}이나 {title, url}]. 열을 적지 않은 데이터도 된다. */
export function sourcesOf(file, read) {
  for (let dir = parent(file); ; dir = parent(dir)) {
    const data = read(join(dir, FILE)), pack = data ? json(data) : null;
    const found = isObject(pack) && list(pack.resources).find(r => isObject(r) && Array.isArray(r.sources) && pathsOf(r, dir).includes(file));
    if (found) {
      return found.sources.filter(isObject).map(s => {
        const p = text(s.path), title = text(s.title);
        if (/^https?:\/\//i.test(p)) return { title, url: p };
        return p && !isOutside(p) && !p.split('/').includes('..') ? { title, path: join(dir, p) } : { title };
      }).filter(s => s.title || s.path || s.url);
    }
    if (dir === '.' || dir.startsWith('..')) return [];
  }
}


// ---------------------------------------------------------------- 보이기

const TYPES = { integer: 'column.integer', number: 'column.number', boolean: 'column.boolean', date: 'column.date', time: 'column.time', datetime: 'column.datetime', year: 'column.year', yearmonth: 'column.yearmonth', duration: 'column.duration', geopoint: 'column.geopoint', list: 'column.list' };

/** 열의 규칙을 짧은 말로. */
function rules(field) {
  const c = isObject(field.constraints) ? field.constraints : {}, out = [];
  if (Object.hasOwn(TYPES, field.type ?? '')) out.push(tr(TYPES[field.type]));
  for (const [key, said] of [['minimum', 'column.min'], ['exclusiveMinimum', 'column.exclusiveMin'], ['maximum', 'column.max'], ['exclusiveMaximum', 'column.exclusiveMax']]) if (c[key] !== undefined) out.push(tr(said, { value: c[key] }));
  const values = field.categories ? labelled(field.categories) : labelled(c.enum);
  if (values.length) out.push(tr('column.allowed', { values: values.map(v => v.label ? `${v.value}(${v.label})` : v.value).join(', ') }));
  if (c.required === true) out.push(tr('column.required'));
  if (c.unique === true) out.push(tr('column.unique'));
  const missing = labelled(field.missingValues).filter(v => v.value !== '');
  if (missing.length) out.push(missingText(missing));
  return out.join(' · ');
}

const missingText = values => tr('column.missing', { values: values.map(v => v.label ? `${v.value}(${v.label})` : v.value).join(', ') });

/** 열 제목에 마우스를 올리면 뜨는 글: 열 이름 → 글. */
export const hints = found => new Map((found?.schema.fields ?? []).map(f => [f.name.trim(), [text(f.title), text(f.description)].filter(Boolean).join(': ')]).filter(([, hint]) => hint));

/** 접어 둔 「열 설명」. 뜻을 적은 열이 하나도 없으면 빈 글이다. name을 주면 어느 파일의 것인지 적는다. */
export function render(found, name = '') {
  if (!hints(found).size) return '';
  const { resource, schema } = found, about = text(resource.description), missing = labelled(schema.missingValues).filter(v => v.value !== '');
  const rows = schema.fields.map(f => {
    const title = text(f.title), said = text(f.description), rule = rules(f);
    return `<dt>${esc(f.name)}${title && title !== f.name ? ` <span>${esc(title)}</span>` : ''}</dt><dd>${said ? `<p>${esc(said)}</p>` : ''}${rule ? `<p class="data-rule">${esc(rule)}</p>` : ''}</dd>`;
  });
  return `<details class="data-dict"><summary>${tr('column.title')}${name ? `: ${esc(name)}` : ''}</summary>${about ? `<p>${esc(about)}</p>` : ''}<dl>${rows.join('\n')}</dl>`
    + `${missing.length ? `<p class="data-rule">${esc(missingText(missing))}</p>` : ''}</details>\n`;
}


// ---------------------------------------------------------------- 값 검사

const escapeRe = s => s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
const NOT = { integer: '정수가', number: '수가', boolean: '참·거짓이', date: '날짜(2026-01-31)가', time: '시각(09:30:00)이', datetime: '날짜와 시각(2026-01-31T09:30:00)이', year: '연도(2026)가', yearmonth: '연월(2026-01)이' };
const ZONE = '(Z|[+-]\\d\\d:\\d\\d)?', TIME = '([01]\\d|2[0-3]):[0-5]\\d:([0-5]\\d|60)(\\.\\d+)?';
const TIMES = { time: new RegExp(`^${TIME}${ZONE}$`), datetime: new RegExp(`^\\d{4}-\\d\\d-\\d\\dT${TIME}${ZONE}$`), yearmonth: /^\d{4}-(0[1-9]|1[0-2])$/, year: /^-?\d{4,}$/, date: /^\d{4}-\d\d-\d\d$/ };

/** 있는 날짜인가(2월 30일이 아닌가). */
const realDay = s => { const d = new Date(`${s.slice(0, 10)}T00:00:00Z`); return !isNaN(d) && d.toISOString().startsWith(s.slice(0, 10)); };

/** 칸의 글을 견줄 수 있는 값으로 바꾸는 함수. 형식에 맞지 않으면 undefined를 돌려준다. 볼 수 없는 형식이면 null. */
function reader(field) {
  const { type } = field, custom = field.format && field.format !== 'default';
  if (type === 'integer' || type === 'number') {
    const group = text(field.groupChar), point = text(field.decimalChar) || '.';
    const good = type === 'integer' ? /^[+-]?\d+$/ : /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
    return s => {
      if (field.bareNumber === false) s = s.replace(/^[^\d+\-.]+|[^\d.]+$/g, '');
      if (type === 'number' && /^(nan|-?inf)$/i.test(s)) return /nan/i.test(s) ? NaN : s[0] === '-' ? -Infinity : Infinity;
      if (group) s = s.replaceAll(group, '');
      if (type === 'number' && point !== '.') s = s.includes('.') ? '' : s.replace(point, '.');
      return good.test(s) ? Number(s) : undefined;
    };
  }
  if (type === 'boolean') {
    const yes = list(field.trueValues ?? ['true', 'True', 'TRUE', '1']), no = list(field.falseValues ?? ['false', 'False', 'FALSE', '0']);
    return s => yes.includes(s) ? true : no.includes(s) ? false : undefined;
  }
  if (Object.hasOwn(TIMES, type ?? '')) {
    if (custom) return null;  // %d/%m/%y처럼 따로 적은 꼴
    return s => {
      if (!TIMES[type].test(s) || /^date/.test(type) && !realDay(s)) return undefined;
      return type === 'year' ? Number(s) : type === 'datetime' ? Date.parse(s.replace(/:60(?=\D|$)/, ':59')) : s;
    };
  }
  return !type || type === 'string' || type === 'any' ? s => s : null;
}

/** 열 하나의 규칙 [{say: 어긋났을 때의 말, bad: (값, 글) => 어긋났는가}]. */
function checksOf(field, read, problem) {
  const c = isObject(field.constraints) ? field.constraints : {}, out = [];
  const limit = v => typeof v === 'number' && field.type !== 'datetime' ? v : read(String(v));
  if (read && ['integer', 'number', 'date', 'time', 'datetime', 'year', 'yearmonth'].includes(field.type)) {
    for (const [key, say, bad] of [['minimum', '보다 작은 값', (v, x) => v < x], ['maximum', '보다 큰 값', (v, x) => v > x],
      ['exclusiveMinimum', ' 이하인 값', (v, x) => v <= x], ['exclusiveMaximum', ' 이상인 값', (v, x) => v >= x]]) {
      if (c[key] === undefined) continue;
      const x = limit(c[key]);
      if (x === undefined) problem(`${key}를 읽을 수 없습니다: ${c[key]}`);
      else out.push({ say: `${c[key]}${say}`, bad: v => bad(v, x) });
    }
  }
  for (const values of [c.enum, field.categories && labelled(field.categories).map(v => v.value)]) {
    if (!Array.isArray(values)) continue;
    const words = new Set(values.map(String)), known = new Set(read ? values.map(v => typeof v === 'string' ? read(v) : v) : []);
    known.delete(undefined);
    out.push({ say: '적어 둔 값이 아닌 것', bad: (v, s) => !words.has(s) && !known.has(v) });
  }
  if (!field.type || field.type === 'string' || field.type === 'any') {
    if (typeof c.pattern === 'string') {
      try {
        const re = new RegExp(`^(?:${c.pattern})$`, 'u');
        out.push({ say: 'pattern에 맞지 않는 값', bad: (_, s) => !re.test(s) });
      } catch { problem(`pattern을 읽을 수 없습니다: ${c.pattern}`); }
    }
    if (Number.isInteger(c.minLength)) out.push({ say: `${c.minLength}자보다 짧은 값`, bad: (_, s) => [...s].length < c.minLength });
    if (Number.isInteger(c.maxLength)) out.push({ say: `${c.maxLength}자보다 긴 값`, bad: (_, s) => [...s].length > c.maxLength });
  }
  return out;
}

const quoteAll = all => all.map(n => `「${n}」`).join(', ');

/** 같은 잘못을 모아 센다. lines()는 「잘못 3개(2행 값, …)」의 목록이다. */
function tally() {
  const found = new Map();
  return {
    add(say, row, value) {
      if (!found.has(say)) found.set(say, { n: 0, some: [] });
      const f = found.get(say);
      if (++f.n <= EXAMPLES) f.some.push(`${row}행${value === undefined ? '' : ` ${value.length > 40 ? value.slice(0, 40) + '…' : value}`}`);
    },
    lines: () => [...found].map(([say, { n, some }]) => `${say} ${n.toLocaleString('en-US')}개(${some.join(', ')}${n > some.length ? ', …' : ''})`),
  };
}

/** 값이 없다는 표시로 쓰는 글. */
const missingOf = (field, schema) => {
  const given = field?.missingValues ?? schema?.missingValues;
  return new Set(given === undefined ? [''] : labelled(given).map(v => String(v.value).trim()));
};

/** 표가 적은 것과 다른 점을 글의 목록으로. first는 첫 행의 번호(CSV는 머리글 다음인 2). */
export function check({ names, rows }, schema, first = 2) {
  const out = [], { add, lines } = tally(), { fieldsMatch } = schema, match = Array.isArray(fieldsMatch) ? fieldsMatch[0] : fieldsMatch;
  const fields = schema.fields.map(f => ({ ...f, name: f.name.trim() })), known = fields.map(f => f.name);
  const gone = known.filter(n => !names.includes(n)), extra = names.filter(n => !known.includes(n));
  if (gone.length && (!['superset', 'partial'].includes(match) || gone.length === known.length)) out.push(`적어 둔 열이 데이터에 없습니다: ${quoteAll(gone)}`);
  if (extra.length && !['subset', 'partial'].includes(match)) out.push(`데이터의 열을 적어 두지 않았습니다: ${quoteAll(extra)}`);

  const empty = new Map(), readers = new Map(), keyOf = name => (rows_, i) => readers.get(name)?.(rows_[i]) ?? rows_[i];
  for (const field of fields) {
    const i = names.indexOf(field.name);
    if (i < 0 || empty.has(field.name)) continue;
    const say = s => `「${field.name}」 열: ${s}`, read = reader(field), checks = checksOf(field, read, p => out.push(say(p)));
    const missing = missingOf(field, schema);
    const c = isObject(field.constraints) ? field.constraints : {}, seen = new Set();
    empty.set(field.name, missing);
    readers.set(field.name, read);
    rows.forEach((r, n) => {
      const s = r[i], row = first + n;
      if (missing.has(s)) {
        if (c.required === true) add(say('빈 칸'), row);
        return;
      }
      const v = read ? read(s) : s;
      if (v === undefined) return add(say(`${NOT[field.type]} 아닌 값`), row, s);
      for (const x of checks) if (x.bad(v, s)) add(say(x.say), row, s);
      if (c.unique === true) {
        if (seen.has(v)) add(say('겹치는 값'), row, s);
        seen.add(v);
      }
    });
  }
  // 행을 가려내는 열. primaryKey는 비어 있으면 안 되고, uniqueKeys는 빈 칸이 든 행을 세지 않는다.
  for (const [key, primary] of [[list(schema.primaryKey), true], ...list(schema.uniqueKeys).map(k => [list(k), false])]) {
    const at = key.map(n => names.indexOf(String(n).trim()));
    if (!key.length || at.includes(-1)) continue;
    const what = quoteAll(key), seen = new Set();
    rows.forEach((r, n) => {
      if (at.some((i, k) => empty.get(names[i])?.has(r[i]) ?? r[i] === '')) return primary && add(`${what}: 행을 가리는 열의 빈 칸`, first + n);
      const id = JSON.stringify(at.map(i => String(keyOf(names[i])(r, i))));
      if (seen.has(id)) add(`${what}: 겹치는 행`, first + n, at.map(i => r[i]).join(', '));
      seen.add(id);
    });
  }
  return [...out, ...lines()];
}


// ---------------------------------------------------------------- 다른 데이터를 가리키는 열

/** 행에서 key 열들의 값을 이어 견줄 글로 만드는 함수. 하나라도 비었으면 null을 돌려준다. 표에 없는 열이 있으면 {gone: 그 이름들}. */
function keyReader(names, schema, key) {
  const gone = key.filter(n => !names.includes(n));
  if (gone.length) return { gone };
  const columns = key.map(name => {
    const field = schema?.fields.find(f => f.name.trim() === name);
    return { i: names.indexOf(name), read: field && reader(field), missing: missingOf(field, schema) };
  });
  return { id: r => columns.some(c => c.missing.has(r[c.i])) ? null : JSON.stringify(columns.map(c => String(c.read?.(r[c.i]) ?? r[c.i]))), at: columns.map(c => c.i) };
}

/** 행 하나를 가려내는 기본 키의 자리(왼쪽부터 0). 적지 않았거나, 전체 자료에서 비었거나 겹치는 행이 있으면 빈 목록이다. found는 표다. */
export function keyColumns(dict, found) {
  const key = primaryKeyOf(dict);
  if (!key.length || !found) return [];
  const { gone, id, at } = keyReader(found.names, dict.schema, key), ids = gone ? [null] : found.rows.map(id);
  return ids.includes(null) || new Set(ids).size < ids.length ? [] : at;
}

/** 데이터 파일을 표로 읽는다. 볼 수 없는 형식이거나 너무 크면 undefined, 표가 아니면 null. */
function tableOf(p, data, resource) {
  const dialect = isObject(resource.dialect) ? resource.dialect : {}, comma = /\.tsv$/i.test(p) ? '\t' : ',';
  if (!/\.(csv|tsv|json)$/i.test(p) || data.length > BIG || dialect.header === false || (dialect.delimiter ?? comma) !== comma) return undefined;
  return table(data, p);
}

/** foreignKeys를 보는 함수를 만든다. 가리킨 값이 없거나 견줄 수 없으면 글의 목록으로 돌려준다. pack은 datapackage.json의 내용이다. */
function foreignChecker(pack, dir, read) {
  const known = new Map();
  /** 가리킨 데이터에 있는 값들 {ids, where}. 일부라도 읽지 못하면 없는 값인지 알 수 없으므로 {why}. */
  const targetOf = (resource, key) => {
    const paths = pathsOf(resource, dir), schema = schemaOf(resource, dir, read), ids = new Set();
    if (!paths.length || paths.length < list(resource.path).length) return { why: '가리킨 데이터가 저장소 안의 파일이 아닙니다' };
    for (const p of paths) {
      const data = read(p), found = data && tableOf(p, data, resource);
      if (!found) return { why: `${p}를 읽을 수 없습니다` };
      const { gone, id } = keyReader(found.names, schema, key);
      if (gone) return { why: `${p}에 ${quoteAll(gone)} 열이 없습니다` };
      for (const r of found.rows) ids.add(id(r));
    }
    return { ids, where: paths.join(', ') };
  };
  return ({ names, rows }, resource, schema, first) => {
    const { add, lines } = tally(), out = [];
    for (const foreign of list(schema.foreignKeys)) {
      const ref = isObject(foreign) && isObject(foreign.reference) ? foreign.reference : {}, [key, to] = [foreign?.fields, ref.fields].map(v => list(v).map(n => String(n).trim()));
      const cannot = why => out.push(`${key.length ? `${quoteAll(key)}: ` : ''}foreignKeys를 검사하지 못했습니다. ${why}`);
      if (!key.length || key.length !== to.length) {
        cannot('fields와 reference.fields에 같은 수의 열을 적어야 합니다');
        continue;
      }
      // 이름을 적지 않으면 자기 자신을 가리킨다.
      const target = ref.resource === undefined || ref.resource === '' ? resource : pack.resources.find(r => isObject(r) && r.name === ref.resource);
      if (!target) {
        cannot(`이름이 ${ref.resource}인 데이터가 없습니다`);
        continue;
      }
      const { gone, id, at } = keyReader(names, schema, key);
      if (gone) {
        cannot(`데이터에 ${quoteAll(gone)} 열이 없습니다`);
        continue;
      }
      const name = JSON.stringify([pack.resources.indexOf(target), to]);
      if (!known.has(name)) known.set(name, targetOf(target, to));
      const { why, ids, where } = known.get(name);
      if (why) {
        cannot(why);
        continue;
      }
      rows.forEach((r, n) => {
        const v = id(r);
        if (v !== null && !ids.has(v)) add(`${quoteAll(key)}: ${where}의 ${quoteAll(to)}에 없는 값`, first + n, at.map(i => r[i]).join(', '));
      });
    }
    return [...out, ...lines()];
  };
}

/** 저장소의 datapackage.json을 모두 읽어, 어긋난 것을 알린다. onDisk(경로)는 사이트에 넣지 않은 파일이라도 있는지 본다. */
export function checkAll(files, read, onDisk, notice) {
  for (const file of files.filter(f => f.split('/').at(-1) === FILE)) {
    const dir = parent(file), pack = json(read(file));
    if (!isObject(pack) || !Array.isArray(pack.resources)) {
      notice(`${file}: 읽을 수 없습니다. JSON이고 resources에 데이터 목록이 있어야 합니다`);
      continue;
    }
    const foreign = foreignChecker(pack, dir, read);
    for (const resource of pack.resources.filter(isObject)) {
      const schema = schemaOf(resource, dir, read);
      if (typeof resource.schema === 'string' && !schema) notice(`${file}: 열을 적은 파일을 읽을 수 없습니다(저장소 안의 JSON만 읽습니다): ${resource.schema}`);
      for (const p of pathsOf(resource, dir)) {
        const data = read(p);
        if (!data) {
          if (!onDisk(p)) notice(`${file}: 데이터 파일이 없습니다: ${p}`);
          continue;
        }
        const found = schema ? tableOf(p, data, resource) : undefined;
        if (found === undefined) continue;
        if (!found) {
          notice(`${p}: 표로 읽을 수 없어 ${file}에 적은 것과 견주지 못했습니다`);
          continue;
        }
        const first = /\.json$/i.test(p) ? 1 : 2, said = [...check(found, schema, first), ...foreign(found, resource, schema, first)];
        for (const s of said.slice(0, KINDS)) notice(`${p}: ${s}`);
        if (said.length > KINDS) notice(`${p}: 그 밖에 ${said.length - KINDS}가지가 ${file}에 적은 것과 다릅니다`);
      }
    }
  }
}
