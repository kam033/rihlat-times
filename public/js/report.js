// تقرير نتيجة الطالب PDF (صفحة A4 طولية): البيانات، الدرجة، حالة التأهل، جدول الأسئلة، والإتقان حسب المجال
import { loadScript, LIBS, S, fmtDateTime } from './ui.js';

const W = 1240, H = 1754;
function font(w, px) { const fam = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'; return `${w} ${px}px ${fam}`; }

/** يرسم صفحة التقرير ويعيد اللوحات (صفحة لكل 26 سؤالًا) */
export function drawReport(att) {
  const r = att.result || {}, J = S.JOURNEYS[att.journey] || { tracks: {} }, st = att.student || {};
  const rows = att.questions.map((q, i) => {
    const sc = (r.scores || {})[q.id] || { parts: {} };
    let got = 0, max = 0, pend = false;
    q.parts.forEach((p, k) => { const x = sc.parts && sc.parts[k]; max += +p.pts || 1; if (!x || x.pending) pend = true; else got += +x.points || 0; });
    return { n: i + 1, domain: J.tracks[q.domain] || q.domain || '', cog: S.COG[q.cog] || '', got, max, pend };
  });
  const dom = {};
  rows.forEach((x) => { if (x.pend) return; const d = dom[x.domain] = dom[x.domain] || { got: 0, max: 0 }; d.got += x.got; d.max += x.max; });
  const per = 26, pages = [];
  for (let p = 0; p * per < Math.max(1, rows.length); p++) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#fffdf7'; x.fillRect(0, 0, W, H); x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'middle';
    // الترويسة
    x.fillStyle = '#7a1712'; x.fillRect(0, 0, W, 150);
    x.fillStyle = '#b5121b'; x.fillRect(0, 150, W / 3, 10); x.fillStyle = '#ffffff'; x.fillRect(W / 3, 150, W / 3, 10); x.fillStyle = '#0b6e3a'; x.fillRect((2 * W) / 3, 150, W / 3, 10);
    x.fillStyle = '#fff'; x.font = font(900, 52); x.fillText('تقرير نتيجة — رحلة تايمز', W - 60, 62);
    x.font = font(500, 28); x.fillText(`${att.journeyName || ''} • ${att.stageName || ''}${att.trackName ? ' • ' + att.trackName : ''}`, W - 60, 118);
    let y = 210;
    if (p === 0) {
      const line = (k, v) => { x.fillStyle = '#6b5a4a'; x.font = font(600, 26); x.fillText(k, W - 60, y); x.fillStyle = '#2b1d14'; x.font = font(700, 28); x.fillText(v || '—', W - 260, y); y += 46; };
      line('الطالب/ـة:', st.name); line('المدرسة:', [st.school, st.section ? 'الشعبة ' + st.section : ''].filter(Boolean).join(' — ')); line('تاريخ التسليم:', att.submittedAt ? fmtDateTime(att.submittedAt) : '');
      // بطاقات الدرجة
      y += 10; const cards = [['الدرجة', r.percent != null ? `${S.fmt(r.percent)}٪` : '—', '#7a1712'], ['المجموع', r.total != null ? `${S.fmt(r.total)} من ${S.fmt(r.max)}` : '—', '#0e5a7a'], ['حالة التأهل', r.passed == null ? 'بانتظار التصحيح' : r.passed ? 'ناجح ✓' : 'لم يبلغ الحد', r.passed ? '#0b6e3a' : '#b42318']];
      const cw = (W - 120 - 40) / 3;
      cards.forEach(([k, v, col], i) => { const cx = W - 60 - i * (cw + 20) - cw; x.fillStyle = '#fff'; x.strokeStyle = '#e3d6bf'; x.lineWidth = 2; x.beginPath(); x.roundRect(cx, y, cw, 130, 18); x.fill(); x.stroke(); x.textAlign = 'center'; x.fillStyle = '#6b5a4a'; x.font = font(600, 24); x.fillText(k, cx + cw / 2, y + 36); x.fillStyle = col; x.font = font(900, 40); x.fillText(v, cx + cw / 2, y + 88); x.textAlign = 'right'; });
      y += 160;
      x.fillStyle = '#6b5a4a'; x.font = font(500, 22); x.fillText(`حد النجاح ${S.fmt(att.passPercent || 60)}٪`, W - 60, y); y += 40;
      // الإتقان حسب المجال
      const ent = Object.entries(dom);
      if (ent.length) {
        x.fillStyle = '#0e5a7a'; x.font = font(800, 30); x.fillText('الإتقان حسب مجال المحتوى', W - 60, y); y += 44;
        for (const [k, v] of ent) { const pc = v.max ? Math.round((v.got / v.max) * 100) : 0; x.fillStyle = '#2b1d14'; x.font = font(600, 24); x.fillText(k, W - 60, y); x.fillStyle = '#eee'; x.fillRect(220, y - 12, 560, 24); x.fillStyle = pc >= 70 ? '#0b6e3a' : pc >= 40 ? '#b8862b' : '#b42318'; x.fillRect(220 + 560 - (560 * pc) / 100, y - 12, (560 * pc) / 100, 24); x.textAlign = 'left'; x.fillStyle = '#2b1d14'; x.fillText(pc + '٪', 120, y); x.textAlign = 'right'; y += 42; }
        y += 10;
      }
    }
    // جدول الأسئلة
    x.fillStyle = '#0e5a7a'; x.font = font(800, 30); x.fillText(p ? 'تفاصيل الأسئلة (تابع)' : 'تفاصيل الأسئلة', W - 60, y); y += 40;
    const cols = [[W - 60, 'السؤال'], [W - 220, 'المجال'], [W - 560, 'المجال المعرفي'], [W - 820, 'الدرجة'], [W - 1000, 'الحالة']];
    x.fillStyle = '#efe3cc'; x.fillRect(60, y - 22, W - 120, 44); x.fillStyle = '#2b1d14'; x.font = font(800, 22); cols.forEach(([cx, t]) => x.fillText(t, cx, y)); y += 46;
    for (const row of rows.slice(p * per, (p + 1) * per)) {
      if ((row.n % 2) === 0) { x.fillStyle = '#faf5ea'; x.fillRect(60, y - 20, W - 120, 40); }
      const stt = row.pend ? ['بانتظار التصحيح', '#0e5a7a'] : row.got >= row.max ? ['صحيح ✓', '#0b6e3a'] : row.got > 0 ? ['جزئي', '#b8862b'] : ['خطأ', '#b42318'];
      x.font = font(600, 22); x.fillStyle = '#2b1d14';
      x.fillText(String(row.n), cols[0][0], y); x.fillText(row.domain, cols[1][0], y); x.fillText(row.cog, cols[2][0], y); x.fillText(row.pend ? '—' : `${S.fmt(row.got)} / ${S.fmt(row.max)}`, cols[3][0], y);
      x.fillStyle = stt[1]; x.font = font(800, 22); x.fillText(stt[0], cols[4][0], y); y += 40;
    }
    // التذييل
    x.fillStyle = '#9b8b78'; x.font = font(500, 20); x.textAlign = 'center';
    x.fillText(`رحلة تايمز — أُنشئ هذا التقرير في ${fmtDateTime(Date.now())} • صفحة ${p + 1}`, W / 2, H - 50);
    pages.push(c);
  }
  return pages;
}

/** ينزّل التقرير ملف PDF */
export async function downloadReport(att) {
  await loadScript(LIBS.jspdf);
  const { jsPDF } = window.jspdf, pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawReport(att).forEach((c, i) => { if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297); });
  const st = att.student || {};
  pdf.save(`تقرير-${att.stageName || ''}-${st.name || ''}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
}
