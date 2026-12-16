'use strict';
// منظّف HTML بقائمة سماح: يُبقي التنسيق والجداول والصور ورسوم SVG، ويحذف السكربتات والأحداث والروابط الخطرة.
const TAGS = new Set(('p b strong i em u br span div sup sub small mark table thead tbody tr th td ul ol li img figure figcaption h4 h5 hr ' +
  'svg g path circle rect line polyline polygon ellipse text tspan defs marker title desc lineargradient stop pattern clippath use').split(' '));
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|foreignObject)\b[\s\S]*?<\/\1\s*>/gi;
const ATTRS = new Set(('class dir lang title alt width height colspan rowspan role aria-label aria-hidden style ' +
  'viewbox xmlns fill stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity ' +
  'x y x1 y1 x2 y2 cx cy r rx ry d points transform font-size font-weight font-family text-anchor dominant-baseline ' +
  'marker-end marker-start markerwidth markerheight refx refy orient id offset stop-color patternunits preserveaspectratio letter-spacing').split(' '));

function cleanStyle(v) {
  return /url\s*\(|expression|javascript:|@import|behavior/i.test(v) ? '' : v;
}

function sanitize(html) {
  if (html == null) return '';
  let s = String(html).replace(DROP_WITH_CONTENT, '').replace(/<!--[\s\S]*?-->/g, '');
  return s.replace(/<\/?([a-zA-Z][\w:-]*)([^>]*)>/g, (all, tag, rest) => {
    const t = tag.toLowerCase();
    if (!TAGS.has(t)) return '';
    if (all.startsWith('</')) return `</${t}>`;
    const attrs = [];
    for (const m of rest.matchAll(/([a-zA-Z_:][\w:.-]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = m[1].toLowerCase();
      let val = m[3] ?? m[4] ?? m[5] ?? '';
      if (name.startsWith('on') || !ATTRS.has(name) && !(t === 'img' && name === 'src') && !(t === 'use' && name === 'href')) continue;
      if (name === 'src') { if (!/^\/api\/media\/[\w.-]+$/.test(val)) continue; }
      if (name === 'href') { if (!/^#[\w-]+$/.test(val)) continue; }
      if (name === 'style') val = cleanStyle(val);
      attrs.push(`${name}="${val.replace(/"/g, '&quot;')}"`);
    }
    const selfClose = /\/\s*$/.test(rest) ? ' /' : '';
    return `<${t}${attrs.length ? ' ' + attrs.join(' ') : ''}${selfClose}>`;
  });
}

module.exports = { sanitize };
