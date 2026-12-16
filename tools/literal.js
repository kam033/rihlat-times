// محلّل ثابت لقيم JavaScript الحرفية (كائنات، مصفوفات، نصوص، أعداد) — لا ينفّذ أي كود.
// القوالب التي تحتوي ${...} تُعاد كما هي في {__tpl: "<النص الخام>"} لمراجعتها لاحقًا.
const fs = require('fs');
const BS = String.fromCharCode(92);

function parseLiteral(src, start) {
  let i = start;
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (src[i] === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
      break;
    }
  };
  const err = (m) => { throw new Error(m + ' at ' + i + ': ' + JSON.stringify(src.slice(i, i + 60))); };
  function str(q) {
    i++;
    let out = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === BS) {
        const n = src[i + 1];
        const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
        if (n === 'u') {
          if (src[i + 2] === '{') { const e = src.indexOf('}', i); out += String.fromCodePoint(parseInt(src.slice(i + 3, e), 16)); i = e + 1; continue; }
          out += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; continue;
        }
        if (n === 'x') { out += String.fromCharCode(parseInt(src.slice(i + 2, i + 4), 16)); i += 4; continue; }
        if (n === '\n') { i += 2; continue; }
        out += map[n] !== undefined ? map[n] : n; i += 2; continue;
      }
      out += src[i++];
    }
    i++;
    return out;
  }
  function tpl() {
    const s = i; i++;
    let raw = '', dyn = false, depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (depth === 0 && c === '`') break;
      if (c === BS) { raw += src[i] + src[i + 1]; i += 2; continue; }
      if (depth === 0 && c === '$' && src[i + 1] === '{') { dyn = true; depth = 1; raw += '${'; i += 2; continue; }
      if (depth > 0) {
        if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '`') { // قالب متداخل
          const s2 = i; tpl(); raw += src.slice(s2, i); continue;
        } else if (c === '"' || c === "'") { const s2 = i; str(c); raw += src.slice(s2, i); continue; }
      }
      raw += c; i++;
    }
    i++;
    if (!dyn) return raw.replace(new RegExp(BS + BS + '(.)', 'g'), '$1');
    return { __tpl: src.slice(s, i) };
  }
  function rawExpr(s) {
    i = s; let depth = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '"' || ch === "'") { str(ch); continue; }
      if (ch === '`') { tpl(); continue; }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) { if (depth === 0) break; depth--; }
      else if (ch === ',' && depth === 0) break;
      i++;
    }
    return { __expr: src.slice(s, i).trim() };
  }
  function value() {
    ws();
    const s = i;
    let v;
    try { v = literal(); } catch (e) { return rawExpr(s); }
    ws();
    // قيمة حرفية يتبعها استدعاء أو عملية ← تعبير غير حرفي
    if (src[i] === '.' || src[i] === '(' || src[i] === '+' || src[i] === '[' || src[i] === '?' || src[i] === '*' || src[i] === '-' || src[i] === '/') return rawExpr(s);
    return v;
  }
  function literal() {
    ws();
    const c = src[i];
    if (c === '{') {
      i++; const o = {};
      for (;;) {
        ws();
        if (src[i] === '}') { i++; return o; }
        let k;
        if (src[i] === '"' || src[i] === "'") k = str(src[i]);
        else if (src[i] === '[') err('computed key');
        else { const m = /^[A-Za-z_$][\w$]*|^\d+/.exec(src.slice(i, i + 80)); if (!m) err('key'); k = m[0]; i += k.length; }
        ws();
        if (src[i] === ',' || src[i] === '}') { o[k] = { __ref: k }; if (src[i] === ',') i++; continue; } // اختصار {a}
        if (src[i] !== ':') err('expected :');
        i++;
        o[k] = value();
        ws();
        if (src[i] === ',') i++;
      }
    }
    if (c === '[') {
      i++; const a = [];
      for (;;) {
        ws();
        if (src[i] === ']') { i++; return a; }
        a.push(value()); ws();
        if (src[i] === ',') i++;
      }
    }
    if (c === '"' || c === "'") return str(c);
    if (c === '`') return tpl();
    const num = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i, i + 40));
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    for (const [w, v] of [['true', true], ['false', false], ['null', null], ['undefined', undefined]]) {
      if (src.startsWith(w, i) && !/[\w$]/.test(src[i + w.length])) { i += w.length; return v; }
    }
    // تعبير غير حرفي (استدعاء دالة، متغير، دالة سهمية...): نحفظ نصه الخام حتى الفاصلة على المستوى نفسه
    const s = i; let depth = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '"' || ch === "'") { str(ch); continue; }
      if (ch === '`') { tpl(); continue; }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) { if (depth === 0) break; depth--; }
      else if (ch === ',' && depth === 0) break;
      i++;
    }
    return { __expr: src.slice(s, i).trim() };
  }
  const v = value();
  return { value: v, end: i };
}

function extractVar(src, name) {
  const m = new RegExp('(?:const|let|var)\\s+' + name + '\\s*=\\s*').exec(src);
  if (!m) return null;
  return parseLiteral(src, m.index + m[0].length).value;
}

module.exports = { parseLiteral, extractVar };
