'use strict';
/* البيانات الأولية: حسابات تجريبية، مواعيد مفتوحة للتجربة، واستيراد بنوك أسئلة TIMSS من مجلد content */
const fs = require('fs');
const path = require('path');

module.exports = function seed({ createUser, setStage, getStage, insertQuestion, validateQuestion, CONTENT_DIR, JKEYS, now }) {
  const t = now();
  const school = 'مدرسة الإمام جابر بن زيد للتعليم الأساسي';
  // على الخادم المنشور تُؤخذ كلمات المرور من متغيرات البيئة (لا تُكتب في الكود العام)
  const ADMIN_PW = process.env.ADMIN_PASSWORD || 'admin123', GRADER_PW = process.env.GRADER_PASSWORD || 'grader123';
  createUser({ username: 'admin', password: ADMIN_PW, role: 'admin', name: 'مدير المسابقة' });
  createUser({ username: 'musahih', password: GRADER_PW, role: 'grader', name: 'المصحح' });
  createUser({ username: 'talib4', password: '1234', role: 'student', name: 'مريم بنت سالم البلوشية', grade: '4', section: '1', school });
  createUser({ username: 'talib8', password: '1234', role: 'student', name: 'سالم بن خالد الحارثي', grade: '8', section: '2', school });

  // مواعيد تجريبية: كل المراحل مفتوحة الآن، والاختبار النهائي يُغلق بعد 30 يومًا
  for (const j of JKEYS) {
    setStage(j, 'castle', { ...getStage(j, 'castle'), openAt: t - 864e5 });
    setStage(j, 'ship', { ...getStage(j, 'ship'), openAt: t - 60000 });
    setStage(j, 'khanjar', { ...getStage(j, 'khanjar'), openAt: t - 60000, closeAt: t + 30 * 864e5, feedbackMode: 'immediate' });
  }

  // الأسئلة السليمة تُنشر مباشرة، وما عليه ملاحظات يبقى مسودة للمراجعة
  let ok = 0, drafts = 0, bad = 0;
  for (const j of JKEYS) {
    const file = path.join(CONTENT_DIR, j + '.json');
    if (!fs.existsSync(file)) continue;
    for (const item of JSON.parse(fs.readFileSync(file, 'utf8'))) {
      try {
        const d = validateQuestion(item);
        const pub = !d.issues.length;
        insertQuestion(d, pub);
        pub ? ok++ : drafts++;
      } catch (e) {
        // سؤال غير مكتمل البنية: يُحفظ مسودة بملاحظة دون أجزاء غير صالحة
        bad++;
        insertQuestion({ ...item, parts: item.parts || [], issues: [...(item.issues || []), 'بنية غير مكتملة: ' + e.message] }, false);
      }
    }
  }
  console.log(`أُنشئت البيانات الأولية: ${ok} سؤالًا منشورًا، ${drafts + bad} مسودة للمراجعة.`);
  console.log('الحسابات: admin/' + (process.env.ADMIN_PASSWORD ? '(من ADMIN_PASSWORD)' : 'admin123') + ' · musahih/' + (process.env.GRADER_PASSWORD ? '(من GRADER_PASSWORD)' : 'grader123') + ' · talib4/1234 (الرابع) · talib8/1234 (الثامن)');
};
