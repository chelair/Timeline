// 只读常规 OOXML 工作簿。按中央目录读取指定 XML，图片、外部关系和宏均不加载。
const { readFileSync } = require('node:fs');
const { inflateRawSync } = require('node:zlib');
const { posix } = require('node:path');

function archive(file) {
  const data = readFileSync(file);
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw Error('无法读取 XLSX，请另存为未加密的标准 .xlsx');
  const entries = new Map();
  let at = data.readUInt32LE(end + 16);
  for (let i = 0; i < data.readUInt16LE(end + 10); i++) {
    if (data.readUInt32LE(at) !== 0x02014b50) throw Error('工作簿 ZIP 目录无效或为 ZIP64');
    const len = data.readUInt16LE(at + 28);
    entries.set(data.toString('utf8', at + 46, at + 46 + len), at);
    at += 46 + len + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return (name) => {
    const p = entries.get(name);
    if (p === undefined) throw Error('工作簿缺少 ' + name);
    const method = data.readUInt16LE(p + 10);
    const header = data.readUInt32LE(p + 42);
    const start = header + 30 + data.readUInt16LE(header + 26) + data.readUInt16LE(header + 28);
    const body = data.subarray(start, start + data.readUInt32LE(p + 20));
    if (method !== 0 && method !== 8) throw Error('不支持此工作簿压缩方式');
    return (method ? inflateRawSync(body, { maxOutputLength: 128 * 1024 * 1024 }) : body).toString('utf8');
  };
}

function decode(s) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return s.replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, k) =>
    entities[k] ?? String.fromCodePoint(Number(k.slice(1).replace(/^x/, '0x'))));
}
// 只取 OOXML 中不自嵌套的元素，兼容命名空间前缀、自闭合单元格和多段富文本。
function* elements(xml, name) {
  const tag = '(?:[\\w-]+:)?' + name;
  const re = new RegExp('<' + tag + '(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</' + tag + '>)', 'g');
  for (const [, attrs, body = ''] of xml.matchAll(re)) {
    const a = {};
    for (const [, k, , v] of attrs.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) a[k] = decode(v);
    yield { a, body };
  }
}
const first = (xml, name) => elements(xml, name).next().value;
function rich(xml) {
  return Array.from(elements(xml.replace(/<(?:\w+:)?rPh\b[^>]*>.*?<\/(?:\w+:)?rPh>/gs, ''), 't'),
    ({ body }) => decode(body)).join('').replace(/_x000D_/gi, '\r');
}
function dateStyles(xml) {
  const custom = new Set();
  for (const { a } of elements(xml, 'numFmt')) {
    if (/[yd年月日]/i.test(a.formatCode.replace(/"[^"]*"|\[[^\]]+\]|\\./g, ''))) custom.add(a.numFmtId);
  }
  return Array.from(elements(first(xml, 'cellXfs')?.body || '', 'xf'), ({ a }) =>
    custom.has(a.numFmtId) || /^(1[4-7]|22|2[7-9]|3[0-6]|5[0-8])$/.test(a.numFmtId));
}
function workbook(file) {
  const read = archive(file);
  const xml = read('xl/workbook.xml');
  const rels = new Map();
  for (const { a } of elements(read('xl/_rels/workbook.xml.rels'), 'Relationship')) {
    if (a.TargetMode === 'External') continue;
    const name = posix.resolve('/xl', a.Target).slice(1);
    rels.set(a.Id, name);
    rels.set(a.Type.split('/').at(-1), name);
  }
  const optional = (key) => rels.has(key) ? read(rels.get(key)) : '';
  const strings = Array.from(elements(optional('sharedStrings'), 'si'), ({ body }) => rich(body));
  const dates = dateStyles(optional('styles'));
  const from1904 = ['1', 'true'].includes(first(xml, 'workbookPr')?.a.date1904);
  const sheets = new Map(Array.from(elements(xml, 'sheet'), ({ a }) => [a.name.trim(), rels.get(a['r:id'])]));
  function cell({ a, body }) {
    if (a.t === 'inlineStr') return rich(body);
    const value = first(body, 'v')?.body;
    if (a.t === 'e' || (value == null && first(body, 'f'))) throw Error(a.r + ' 公式或数值异常，请核实并重新计算');
    if (!value) return '';
    if (a.t === 's') {
      if (strings[value] === undefined) throw Error(a.r + ' 未找到共享字符串');
      return strings[value];
    }
    if (a.t === 'b') return value === '1';
    if (a.t && a.t !== 'n') return decode(value);
    const n = Number(value);
    if (!dates[a.s]) return n;
    const offset = from1904 ? 24107 : n < 60 ? 25568 : 25569;
    return new Date(Math.round((n - offset) * 86400000)).toISOString().slice(0, n % 1 ? 19 : 10);
  }
  return (aliases) => {
    const matches = aliases.filter((s) => sheets.has(s));
    if (matches.length !== 1) throw Error('请在布局中指定唯一页签 ' + aliases.join(' / ') + '，现有 ' + [...sheets.keys()].join('、'));
    const name = matches[0];
    const sheet = read(sheets.get(name));
    const rows = new Map();
    const merges = [], horizontal = new Set();
    for (const c of elements(sheet, 'c')) {
      const [, col, n] = /^([A-Z]+)(\d+)$/.exec(c.a.r);
      const value = cell(c);
      if (value === '') continue;
      if (!rows.has(+n)) rows.set(+n, {});
      rows.get(+n)[col] = value;
    }
    for (const { a } of elements(sheet, 'mergeCell')) {
      const [, col, top, last, bottom] = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(a.ref);
      if (col === last) merges.push({ col, top: +top, bottom: +bottom, ref: a.ref });
      else if (top === bottom) horizontal.add(+top);
    }
    return { name, rows, merges, horizontal };
  };
}
module.exports = { workbook };
