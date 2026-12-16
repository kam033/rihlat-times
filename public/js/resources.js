// المصادر الرسمية لاختبارات TIMSS وPIRLS (روابط خارجية، تُفتح في نافذة جديدة)
export const OFFICIAL = [
  { name: 'TIMSS & PIRLS', desc: 'المركز الدولي للدراستين (كلية بوسطن): الأطر والتقارير والنتائج الرسمية', url: 'https://timssandpirls.bc.edu/' },
  { name: 'IEA — TIMSS', desc: 'الرابطة الدولية لتقييم التحصيل التربوي: صفحة دراسة TIMSS', url: 'https://www.iea.nl/studies/iea/timss' },
  { name: 'IEA — PIRLS', desc: 'الرابطة الدولية لتقييم التحصيل التربوي: صفحة دراسة PIRLS للقراءة', url: 'https://www.iea.nl/studies/iea/pirls' },
  { name: 'NCES', desc: 'المركز الوطني الأمريكي لإحصاءات التعليم: أسئلة TIMSS المنشورة ونماذجها', url: 'https://nces.ed.gov/timss/released-questions.asp' },
  { name: 'TIMSS 2023', desc: 'نتائج دورة TIMSS 2023 الدولية', url: 'https://timss2023.org/' },
  { name: 'PIRLS 2021', desc: 'نتائج دورة PIRLS 2021 الدولية', url: 'https://pirls2021.org/' },
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** بطاقة المصادر الرسمية */
export function officialCard() {
  return `<section class="card" style="margin-top:12px"><h2 style="margin-top:0">🌐 المصادر الرسمية لاختبارات TIMSS وPIRLS</h2>
    <p class="small muted">مواقع رسمية باللغة الإنجليزية، تُفتح في نافذة جديدة.</p>
    <div class="table-wrap"><table><thead><tr><th>المنصة</th><th>المحتوى</th><th>الرابط</th></tr></thead><tbody>
    ${OFFICIAL.map((r) => `<tr><td><b dir="ltr">${esc(r.name)}</b></td><td>${esc(r.desc)}</td><td><a class="btn sm sea" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">الدخول ↗</a></td></tr>`).join('')}
    </tbody></table></div></section>`;
}
