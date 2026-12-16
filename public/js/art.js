// رسوم عُمانية متجهية: القلعة، السفينة (الداو)، الخنجر، وخريطة عُمان المبسّطة

export const castleSVG = (w = 120) => `
<svg viewBox="0 0 120 100" width="${w}" height="${w * 100 / 120}" aria-hidden="true">
  <rect x="0" y="88" width="120" height="12" fill="#d8c09b"/>
  <path d="M18 88V40h84v48z" fill="#d9b98a"/>
  <path d="M18 40h84" stroke="#b8935e" stroke-width="2"/>
  ${[22, 34, 46, 58, 70, 82, 94].map((x) => `<path d="M${x - 3} 40v-6h6v6z" fill="#c9a571"/>`).join('')}
  <rect x="4" y="28" width="22" height="60" rx="3" fill="#cfab78"/>
  <rect x="94" y="28" width="22" height="60" rx="3" fill="#cfab78"/>
  <path d="M2 28h26l-2-6H4z M92 28h26l-2-6H94z" fill="#b8935e"/>
  ${[6, 12, 18, 24].map((x) => `<rect x="${x - 2}" y="17" width="4" height="5" fill="#b8935e"/><rect x="${x + 88}" y="17" width="4" height="5" fill="#b8935e"/>`).join('')}
  <path d="M48 88V64a12 12 0 0 1 24 0v24z" fill="#6b3d1f"/>
  <path d="M60 52v36" stroke="#4a2914" stroke-width="1.5"/>
  ${[60, 68, 76].map((y) => `<circle cx="54" cy="${y}" r="1.4" fill="#e3c27a"/><circle cx="66" cy="${y}" r="1.4" fill="#e3c27a"/>`).join('')}
  <rect x="12" y="44" width="6" height="10" rx="3" fill="#6b3d1f"/><rect x="102" y="44" width="6" height="10" rx="3" fill="#6b3d1f"/>
  <path d="M60 22v-14" stroke="#5b4636" stroke-width="1.5"/>
  <!-- علم سلطنة عُمان: أبيض فوق، أحمر في الوسط، أخضر تحت، وشريط أحمر عمودي عند السارية يعلوه الشعار الأبيض -->
  <path d="M60 8h14v3H60z" fill="#fff" stroke="#e6d9c4" stroke-width=".3"/><path d="M60 11h14v3H60z" fill="#b5121b"/><path d="M60 14h14v3H60z" fill="#0b6e3a"/><path d="M60 8h3.8v9H60z" fill="#b5121b"/>
  <path d="M60.5 8.7l2.8 2.9M63.3 8.7l-2.8 2.9M61.9 8.4v3.4M61.2 9.1h1.4" stroke="#fff" stroke-width=".55" stroke-linecap="round"/>
</svg>`;

export const shipSVG = (w = 120) => `
<svg viewBox="0 0 120 100" width="${w}" height="${w * 100 / 120}" aria-hidden="true">
  <path d="M0 86q15-6 30 0t30 0 30 0 30 0v14H0z" fill="#3d8fb0"/>
  <path d="M8 70h104l-14 16H24z" fill="#8a5a33"/>
  <path d="M8 70h104l-3 4H11z" fill="#6b4226"/>
  <path d="M14 74h92" stroke="#c9a571" stroke-width="1.5"/>
  <path d="M104 70l12-12" stroke="#6b4226" stroke-width="3" stroke-linecap="round"/>
  <path d="M58 70V12" stroke="#5b3a21" stroke-width="3"/>
  <path d="M60 12L102 62H34z" fill="#fbf4e6" stroke="#d8c09b" stroke-width="1.5"/>
  <path d="M60 12l-4 54" stroke="#d8c09b" stroke-width="1"/>
  <path d="M30 70V40" stroke="#5b3a21" stroke-width="2"/>
  <path d="M31 40L50 64H14z" fill="#f2e6cf" stroke="#d8c09b"/>
  <path d="M58 12h12v3H58z" fill="#b5121b"/>
</svg>`;

export const khanjarSVG = (w = 120) => `
<svg viewBox="0 0 120 120" width="${w}" height="${w}" aria-hidden="true">
  <circle cx="60" cy="60" r="56" fill="#fbf1dc" stroke="#b8862b" stroke-width="4"/>
  <circle cx="60" cy="60" r="48" fill="none" stroke="#e3c27a" stroke-width="1.5" stroke-dasharray="3 4"/>
  <g transform="rotate(-18 60 60)">
    <rect x="50" y="18" width="20" height="10" rx="5" fill="#8a5a33"/>
    <rect x="53" y="26" width="14" height="14" rx="3" fill="#c9a571"/>
    <path d="M48 40h24v8H48z" fill="#b8862b"/>
    <path d="M52 48h16q2 18 10 30q6 10 2 22q-4 6-12 2q4-10-2-20q-8-14-14-34z" fill="#c0c7cc" stroke="#7d868c" stroke-width="1.2"/>
    <path d="M50 48h20v6H50z" fill="#d6a43a"/>
    ${[56, 62, 68, 74].map((y, i) => `<circle cx="${61 + i * 2}" cy="${y + 4}" r="1.3" fill="#d6a43a"/>`).join('')}
  </g>
  <path d="M30 98q30 12 60 0" stroke="#b5121b" stroke-width="5" fill="none"/>
</svg>`;

export const lockSVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 11V8a6 6 0 0 1 12 0v3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor"/></svg>`;
export const checkSVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12l4 4 10-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

export const STAGE_ART = { castle: castleSVG, ship: shipSVG, khanjar: khanjarSVG };

// خريطة عُمان المبسّطة — الإسقاط: x=(خط الطول−51.5)×45 ، y=(26.6−خط العرض)×45
const OMAN = 'M218.7,74.3 L236.3,101.3 L288,130.5 L319.5,135 L333,150.8 L360,181.4 L373.5,184.5 L355.5,234 L328.5,274.5 L279,315 L247.5,346.5 L229.5,382.5 L189,391.5 L144,434 L117,432 L72,448 L22.5,342 L157.5,297 L184.5,207 L166.5,175.5 L193.5,117 L202.5,81 Z';
const MUSANDAM = 'M207,9 L220.5,11 L225,22.5 L216,45 L207,31.5 Z';
export const STATION_POS = { castle: { x: 271, y: 165, city: 'نزوى' }, ship: { x: 361, y: 181, city: 'صور' }, khanjar: { x: 319, y: 134.5, city: 'مسقط' } };

export function mapSVG(stages) {
  const col = { completed: '#0b6e3a', current: '#b8862b', awaiting_release: '#0e5a7a', pending: '#0e5a7a', failed: '#b42318', locked: '#9b8a78' };
  const st = (k) => stages[k].state;
  const node = (k, art) => {
    const p = STATION_POS[k], s = st(k), c = col[s] || col.locked, locked = s === 'locked';
    return `<g class="station ${locked ? 'locked' : ''}" data-station="${k}" tabindex="0" role="button" aria-label="${window.Shared.STAGES[k].name}">
      ${s === 'current' ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="26" fill="${c}"/>` : ''}
      <circle class="ring" cx="${p.x}" cy="${p.y}" r="26" fill="#fffdf8" stroke="${c}" stroke-width="4"/>
      <g transform="translate(${p.x - 20} ${p.y - 18})" ${locked ? 'opacity=".45"' : ''}>${art(40)}</g>
      ${s === 'completed' ? `<circle cx="${p.x + 20}" cy="${p.y - 20}" r="9" fill="#0b6e3a"/><path d="M${p.x + 16} ${p.y - 20}l3 3 6-6" stroke="#fff" stroke-width="2.4" fill="none"/>` : ''}
      ${locked ? `<circle cx="${p.x + 20}" cy="${p.y - 20}" r="9" fill="#7d6e60"/><rect x="${p.x + 16}" y="${p.y - 20}" width="8" height="6" fill="#fff"/><path d="M${p.x + 17.5} ${p.y - 20}v-2a2.5 2.5 0 0 1 5 0v2" stroke="#fff" fill="none"/>` : ''}
      <text x="${p.x}" y="${k === 'khanjar' ? p.y - 48 : p.y + 44}" text-anchor="middle" font-size="13" font-weight="800" fill="#2b1d14" font-family="Tajawal">${window.Shared.STAGES[k].short}</text>
      <text x="${p.x}" y="${k === 'khanjar' ? p.y - 33 : p.y + 59}" text-anchor="middle" font-size="10.5" fill="#5b4636" font-family="Tajawal">${p.city}</text>
    </g>`;
  };
  const doneA = st('castle') === 'completed', doneB = st('ship') === 'completed';
  return `<svg class="map" viewBox="0 0 400 470" role="img" aria-label="خريطة الرحلة على أرض عُمان">
    <defs><pattern id="sea" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 8q4-3 8 0t8 0" stroke="#9ccbdc" fill="none"/></pattern></defs>
    <rect width="400" height="470" fill="url(#sea)"/>
    <path d="${OMAN}" fill="#efdfc3" stroke="#b8935e" stroke-width="2"/>
    <path d="${MUSANDAM}" fill="#efdfc3" stroke="#b8935e" stroke-width="2"/>
    <path d="M60 400 Q120 340 200 360 T 300 300" stroke="#e2cba5" stroke-width="10" fill="none" opacity=".6"/>
    <text x="300" y="420" font-size="14" fill="#2d6f8c" font-family="Tajawal" font-weight="700">بحر العرب</text>
    <text x="270" y="60" font-size="12" fill="#2d6f8c" font-family="Tajawal" font-weight="700">خليج عُمان</text>
    <path d="M271 165 Q320 190 361 181" stroke="${doneA ? '#0b6e3a' : '#7d6e60'}" stroke-width="3" stroke-dasharray="${doneA ? '0' : '6 6'}" fill="none"/>
    <path d="M361 181 Q392 150 319 134.5" stroke="${doneB ? '#0e5a7a' : '#7d6e60'}" stroke-width="3" stroke-dasharray="${doneB ? '0' : '6 6'}" fill="none"/>
    ${node('castle', castleSVG)}${node('ship', shipSVG)}${node('khanjar', khanjarSVG)}
    <g transform="translate(30 30)"><circle r="16" fill="#fffdf8" stroke="#b8935e"/><path d="M0-13L4 0H-4z" fill="#b5121b"/><path d="M0 13L4 0H-4z" fill="#5b4636"/><text y="-19" text-anchor="middle" font-size="10" font-family="Tajawal">ش</text></g>
  </svg>`;
}

export const doorSVG = (label, glyph) => `
<svg viewBox="0 0 120 140" aria-hidden="true">
  <path d="M8 138V54a52 52 0 0 1 104 0v84z" fill="#cfab78"/>
  <path d="M18 138V58a42 42 0 0 1 84 0v80z" fill="#7a4a26"/>
  <path d="M60 16v122" stroke="#4a2914" stroke-width="2"/>
  ${[60, 80, 100, 120].map((y) => `<circle cx="30" cy="${y}" r="2" fill="#e3c27a"/><circle cx="50" cy="${y}" r="2" fill="#e3c27a"/><circle cx="70" cy="${y}" r="2" fill="#e3c27a"/><circle cx="90" cy="${y}" r="2" fill="#e3c27a"/>`).join('')}
  <circle cx="60" cy="56" r="20" fill="#fbf1dc" stroke="#b8862b" stroke-width="3"/>
  <text x="60" y="64" text-anchor="middle" font-size="20" font-weight="800" fill="#7a1712" font-family="Tajawal">${glyph}</text>
</svg>`;
