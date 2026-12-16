// رخصة الانتقال وشهادة الإنجاز: تُرسم على لوحة Canvas (تشكيل عربي سليم) ثم تُصدَّر إلى PDF
import { loadScript, LIBS, fmtDate, S } from './ui.js';
import { shipSVG, khanjarSVG, castleSVG } from './art.js';

function svgImage(svgStr) {
  return new Promise((resolve) => {
    const s = svgStr.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  });
}

function star(ctx, x, y, r, color) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color;
  for (let k = 0; k < 2; k++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-r / 2, -r / 2, r, r); }
  ctx.restore();
}

function frame(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fbf4e6'); g.addColorStop(1, '#f1e2c6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#7a1712'; ctx.lineWidth = 26; ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = '#b8862b'; ctx.lineWidth = 4; ctx.strokeRect(62, 62, W - 124, H - 124);
  // شريط زخرفي من المعيّنات
  ctx.fillStyle = '#e3c27a';
  for (let x = 90; x < W - 80; x += 34) {
    for (const y of [80, H - 80]) { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore(); }
  }
  for (const [x, y] of [[62, 62], [W - 62, 62], [62, H - 62], [W - 62, H - 62]]) { star(ctx, x, y, 44, '#7a1712'); star(ctx, x, y, 26, '#e3c27a'); }
  // ألوان العلم
  const bw = 160;
  [['#b5121b', 0], ['#ffffff', 1], ['#0b6e3a', 2]].forEach(([c, i]) => { ctx.fillStyle = c; ctx.fillRect(W / 2 - bw * 1.5 + i * bw, H - 46, bw, 12); });
}

function text(ctx, s, x, y, font, color, align = 'center') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.direction = 'rtl'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

/** مستوى الشهادة حسب الدرجة: برونزية 60–69، فضية 70–79، ذهبية 80–89، ماسية 90–100 */
export function certTier(p) {
  const v = +p || 0;
  if (v >= 90) return { key: 'diamond', name: 'الماسية', icon: '💎', color: '#1b7fa8' };
  if (v >= 80) return { key: 'gold', name: 'الذهبية', icon: '🥇', color: '#b8862b' };
  if (v >= 70) return { key: 'silver', name: 'الفضية', icon: '🥈', color: '#7d8a96' };
  if (v >= 60) return { key: 'bronze', name: 'البرونزية', icon: '🥉', color: '#a0613a' };
  return null;
}
export async function drawCertificate(kind, d, settings) {
  try { await Promise.all(['700 64px "Reem Kufi"', '700 40px Tajawal', '500 30px Tajawal'].map((f) => document.fonts.load(f))); } catch { /* نستخدم الخط البديل */ }
  const W = 1754, H = 1240;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  frame(ctx, W, H);
  const head = '"Reem Kufi", Tajawal, sans-serif', body = 'Tajawal, "Segoe UI", Tahoma, sans-serif';
  text(ctx, settings.competitionName, W / 2, 150, `700 40px ${head}`, '#7a1712');
  text(ctx, (d.school || settings.schoolName) + (d.grade ? ' — ' + (S.GRADES[d.grade] || '') : ''), W / 2, 205, `500 28px ${body}`, '#5b4636');
  const art = await svgImage(kind === 'license' ? shipSVG(240) : khanjarSVG(240));
  const castle = await svgImage(castleSVG(150));
  if (art) ctx.drawImage(art, W / 2 - 120, 235, 240, kind === 'license' ? 200 : 240);
  if (castle && kind === 'license') { ctx.globalAlpha = .25; ctx.drawImage(castle, 140, 260, 220, 183); ctx.drawImage(castle, W - 360, 260, 220, 183); ctx.globalAlpha = 1; }
  const top = kind === 'license' ? 470 : 510;
  if (kind === 'license') {
    text(ctx, 'رخصة الانتقال إلى المرحلة الثانية', W / 2, top, `700 70px ${head}`, '#0e5a7a');
    text(ctx, 'تشهد إدارة المسابقة بأن الطالب/ة', W / 2, top + 95, `500 32px ${body}`, '#2b1d14');
    text(ctx, d.name, W / 2, top + 175, `800 66px ${body}`, '#7a1712');
    text(ctx, `اجتاز/ت مرحلة القلعة العُمانية في ${d.journeyName || "الرحلة"} — مسار ${d.trackName} بدرجة ${S.fmt(d.percent, 1)}٪`, W / 2, top + 260, `500 34px ${body}`, '#2b1d14');
    text(ctx, `وتأهّل/ت للإبحار على متن السفينة العُمانية بتاريخ ${fmtDate(d.date)}`, W / 2, top + 315, `500 34px ${body}`, '#2b1d14');
  } else {
    const tier = certTier(d.percent);
    text(ctx, tier ? `الشهادة ${tier.name} — وسام الخنجر العُماني` : 'شهادة إنجاز — وسام الخنجر العُماني', W / 2, top, `700 62px ${head}`, tier ? tier.color : '#7a1712');
    if (tier) { ctx.save(); ctx.fillStyle = tier.color; ctx.globalAlpha = 0.14; ctx.beginPath(); ctx.arc(W - 260, 360, 110, 0, Math.PI * 2); ctx.arc(260, 360, 110, 0, Math.PI * 2); ctx.fill(); ctx.restore(); text(ctx, tier.icon, W - 260, 380, `700 120px ${body}`, tier.color); text(ctx, tier.icon, 260, 380, `700 120px ${body}`, tier.color); }
    text(ctx, 'تُمنح هذه الشهادة للطالب/ة', W / 2, top + 95, `500 32px ${body}`, '#2b1d14');
    text(ctx, d.name, W / 2, top + 175, `800 66px ${body}`, '#0e5a7a');
    text(ctx, `لإتمامه/ا ${d.journeyName || "الرحلة"} واجتياز الاختبار النهائي في ${d.subjectName || ""} بدرجة ${S.fmt(d.percent, 1)}٪`, W / 2, top + 260, `500 34px ${body}`, '#2b1d14');
    text(ctx, `بتاريخ ${fmtDate(d.date)}`, W / 2, top + 315, `500 32px ${body}`, '#2b1d14');
  }
  text(ctx, `«${settings.licensePhrase}»`, W / 2, H - 230, `700 40px ${head}`, '#0b6e3a');
  ctx.strokeStyle = '#8a7562'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W - 520, H - 140); ctx.lineTo(W - 200, H - 140); ctx.moveTo(200, H - 140); ctx.lineTo(520, H - 140); ctx.stroke();
  text(ctx, 'إدارة المسابقة', W - 360, H - 115, `500 26px ${body}`, '#5b4636');
  text(ctx, 'إدارة المدرسة', 360, H - 115, `500 26px ${body}`, '#5b4636');
  return c;
}

export async function downloadPdf(canvas, filename) {
  await loadScript(LIBS.jspdf);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210);
  pdf.save(filename);
}

/** وسام رقمي باسم الطالب (SVG) */
export function badgeSVG(name) {
  return `<svg viewBox="0 0 300 340" width="260" role="img" aria-label="وسام الخنجر العُماني">
    <path d="M110 220l-40 110 50-25 30 35 10-120zM190 220l40 110-50-25-30 35-10-120z" fill="#b5121b"/>
    <path d="M118 226l-30 84 32-16" fill="#0b6e3a"/>
    <circle cx="150" cy="150" r="122" fill="#b8862b"/>
    <circle cx="150" cy="150" r="108" fill="#fbf1dc" stroke="#e3c27a" stroke-width="4"/>
    <g transform="translate(60 52) scale(1.5)">${khanjarSVG(120).replace(/<\/?svg[^>]*>/g, '')}</g>
    <path id="arcText" d="M60 160a90 90 0 0 1 180 0" fill="none"/>
    <text font-family="Reem Kufi, Tajawal" font-size="20" font-weight="700" fill="#7a1712"><textPath href="#arcText" startOffset="50%" text-anchor="middle">وسام الخنجر العُماني</textPath></text>
    <rect x="40" y="252" width="220" height="40" rx="10" fill="#7a1712"/>
    <text x="150" y="279" text-anchor="middle" font-family="Tajawal" font-size="18" font-weight="800" fill="#fff">${String(name).replace(/[<&>"]/g, '')}</text>
  </svg>`;
}
