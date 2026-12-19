// واجهة إنجليزية: قاموس يترجم نصوص واجهة المنصة عند ظهورها، ويقلب الاتجاه إلى اليسار.
// محتوى الأسئلة والنصوص القرائية يبقى بالعربية وباتجاه اليمين.
const KEY = 'rihla-lang';
let store = null;
try { store = window.localStorage; } catch { /* تجاهل */ }
export const lang = () => { try { return (store && store.getItem(KEY)) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; } };
export function setLang(l) { try { store && store.setItem(KEY, l); } catch { /* تجاهل */ } location.reload(); }

const D = {
  // الشريط العلوي والدخول
  'الخريطة': 'Map', 'جواز الرحلة': 'Journey passport', 'خروج': 'Log out', 'اسم المستخدم': 'Username', 'كلمة المرور': 'Password',
  'دخول': 'Log in', '🔑 دخول سريع برمز المدرسة': '🔑 Quick login with school code', '🔑 دخول سريع': '🔑 Quick login',
  'اختر مدرستك واكتب رمزها، ثم اختر شعبتك واسمك، واكتب رمزك.': 'Choose your school and type its code, then choose your class and name, and type your code.',
  'المدرسة': 'School', 'جارٍ التحميل…': 'Loading…', 'رمز المدرسة': 'School code', 'تحقق': 'Check', '✓ تحقق': '✓ Check', 'الشعبة': 'Class',
  'اسمك': 'Your name', 'رمزك (كلمة مرورك)': 'Your code (password)', '→ الدخول باسم المستخدم': '← Log in with username', 'اختر المدرسة': 'Choose a school',
  'لم تُفعَّل رموز المدارس بعد': 'School codes are not enabled yet', 'العودة': 'Back', 'رحلة تايمز': 'TIMSS Journey',
  'بعلمك وطموحك تُسهم في بناء مستقبل عُمان.': 'With your knowledge and ambition, you help build Oman’s future.',
  '«بعلمك وطموحك تُسهم في بناء مستقبل عُمان.»': '“With your knowledge and ambition, you help build Oman’s future.”',
  'مدير النظام': 'System admin', 'معلم': 'Teacher', 'المعلم': 'Teacher', 'المديرية والمشرف': 'Directorate & supervisor', 'حساب مدرسة': 'School account',
  'الطالب': 'Student', 'الإدارة': 'Administration',
  // الرحلات والمراحل والمواد
  'الصف الرابع': 'Grade 4', 'الصف الثامن': 'Grade 8', 'صفك:': 'Your grade:', 'المسار:': 'Track:',
  'رحلة الرياضيات': 'Math journey', 'رحلة العلوم': 'Science journey', 'رحلة القراءة': 'Reading journey', 'رحلة PISA': 'PISA journey', 'رحلة ICILS': 'ICILS journey',
  'الرياضيات': 'Mathematics', 'العلوم': 'Science', 'القراءة': 'Reading', 'المعرفة في الحياة': 'Literacy for life', 'الثقافة الرقمية': 'Digital literacy',
  'الأعداد': 'Number', 'الجبر': 'Algebra', 'الهندسة': 'Geometry', 'القياس والهندسة': 'Measurement & geometry', 'البيانات': 'Data', 'البيانات والاحتمالات': 'Data & probability',
  'علوم الحياة': 'Life science', 'العلوم الفيزيائية': 'Physical science', 'علوم الأرض': 'Earth science', 'الأحياء': 'Biology', 'الفيزياء والكيمياء': 'Physics & chemistry',
  'نصوص أدبية': 'Literary texts', 'نصوص معلوماتية': 'Informational texts',
  'الرياضيات في الحياة': 'Math in life', 'العلوم في الحياة': 'Science in life', 'القراءة في الحياة': 'Reading in life',
  'الثقافة المعلوماتية': 'Information literacy', 'التفكير الحاسوبي': 'Computational thinking', 'الأمان والتواصل الرقمي': 'Digital safety & communication',
  'معرفة': 'Knowing', 'تطبيق': 'Applying', 'استدلال': 'Reasoning', 'سهل': 'Easy', 'متوسط': 'Medium', 'صعب': 'Hard',
  'القلعة': 'Castle', 'القلعة العُمانية': 'Omani castle', 'السفينة': 'Ship', 'السفينة العُمانية': 'Omani ship', 'الخنجر': 'Khanjar', 'الخنجر العُماني': 'Omani khanjar',
  'القلعة – الأعداد': 'Castle – Number', 'القلعة – الجبر': 'Castle – Algebra', 'القلعة – الهندسة': 'Castle – Geometry', 'اختبار المعلم': 'Teacher test',
  'اختيار من متعدد': 'Multiple choice', 'اختيار أكثر من إجابة': 'Multiple answers', 'إجابة عددية': 'Numeric answer', 'عدة إجابات عددية': 'Several numeric answers',
  'إجابة قصيرة': 'Short answer', 'إجابة مفتوحة': 'Open answer', 'إجابة مقالية': 'Extended answer', 'رسم على السبورة': 'Draw on the board', 'رسم من السبورة': 'Drawing from the board',
  'توصيل وتصنيف': 'Matching & sorting', 'جدول اختيارات': 'Choice table',
  // الصفحة الرئيسية للطالب
  'لم يُحدَّد صفك بعد. راجع إدارة المسابقة.': 'Your grade is not set yet. Contact the competition admin.',
  '📺 فيديوهات المراجعة': '📺 Review videos', 'وضع التمرين': 'Practice mode', '🪜 التدريب المتدرّج': '🪜 Step-by-step training', 'الرحلة ثلاثية الأبعاد': '3D journey',
  'انقر على المحطة المتاحة للدخول إليها مباشرة.': 'Click an available station to enter it.', 'تابع المحاولة': 'Continue attempt', 'عرض الرخصة': 'View licence',
  'الخريطة ثنائية الأبعاد': '2D map', 'انقر على باب أو اختره من الأزرار أسفل المشهد.': 'Click a door or choose it from the buttons below the scene.', '→ الخريطة': '← Map',
  'محاولاتك': 'Your attempts', 'البدء': 'Started', 'الحالة': 'Status', 'الدرجة': 'Score', 'متابعة': 'Continue', 'التفاصيل': 'Details', '🪢 شاهد شدّ الحبل': '🪢 Watch the tug of war',
  'لم تبدأ أي محاولة بعد. جرّب': 'You have not started an attempt yet. Try', 'أولًا.': 'first.', 'بوابة القلعة مفتوحة! 🎉': 'The castle gate is open! 🎉', 'نلت': 'You earned',
  'رخصة الانتقال إلى المرحلة الثانية': 'the licence to move to stage two', 'عرض الرخصة وتنزيلها': 'View and download the licence', 'تمرين أولًا': 'Practice first',
  'جارية': 'In progress', 'ناجحة (يكتمل التصحيح لاحقًا)': 'Passed (grading completes later)', 'لم تبلغ حد النجاح': 'Below the pass mark', 'بانتظار التصحيح': 'Awaiting grading',
  'بانتظار نشر النتيجة': 'Awaiting result release', 'ناجحة': 'Passed', 'مكتملة': 'Completed', 'متاحة الآن': 'Available now', 'مقفلة': 'Locked', 'لم تُجتز': 'Not passed',
  'تُفتح بعد اجتياز مرحلة القلعة والحصول على رخصة الانتقال.': 'Opens after passing the castle stage and getting the licence.',
  'تُفتح بعد اجتياز مرحلة السفينة.': 'Opens after passing the ship stage.',
  'محاولتك بانتظار تصحيح الإجابات المفتوحة. ستظهر النتيجة بعد اعتمادها.': 'Your attempt is waiting for open answers to be graded. The result will appear once approved.',
  'اختر بابك في القلعة لتبدأ.': 'Choose your castle door to start.', 'ابدأ': 'Start', 'أكملت هذه المحطة.': 'You completed this station.', 'هذه المحطة غير متاحة الآن.': 'This station is not available now.',
  'ادخل القلعة': 'Enter the castle', 'تفاصيل القلعة': 'Castle details', 'اصعد إلى السفينة': 'Board the ship', 'ادخل قاعة الاختبار النهائي': 'Enter the final exam hall',
  'باب الأسئلة غير متاح الآن.': 'The questions door is not available now.', 'ادخل': 'Enter', 'هذا الباب غير متاح الآن.': 'This door is not available now.', 'انطلق 🪢': 'Go 🪢',
  'تعذّر تشغيل المشهد ثلاثي الأبعاد على هذا الجهاز، فعُرضت الخريطة.': 'The 3D scene could not run on this device, so the map is shown.',
  'تعذّر تشغيل المشهد ثلاثي الأبعاد على هذا الجهاز.': 'The 3D scene could not run on this device.',
  'نعم، هذا صفي': 'Yes, this is my grade', 'أربعة أبواب': 'Four doors', 'ثلاثة أبواب': 'Three doors', 'ادخل من هذا الباب': 'Enter through this door',
  'ابدأ محاولة جديدة': 'Start a new attempt', 'ابدأ المحاولة': 'Start the attempt',
  '📝 اختبارات معلمي': '📝 My teachers’ tests', 'تابع الاختبار': 'Continue test', 'ابدأ الاختبار': 'Start test', 'نتيجتي': 'My result',
  'مفتوح': 'Open', 'مجدول': 'Scheduled', 'مغلق': 'Closed', 'دقيقة': 'min', 'بلا مؤقت': 'No timer', '• يُفتح': '• opens', '• يُغلق': '• closes', '• أفضل درجة': '• best score',
  // النتيجة والشهادات
  '🧊 اعرض الشكل ثلاثي الأبعاد': '🧊 Show the shape in 3D', '🎬 مشهد حي': '🎬 Live scene', '🎥 فيديو مولّد': '🎥 Generated video', '🧊 شاهده ثلاثي الأبعاد وجرّبه بيدك': '🧊 See it in 3D and try it yourself',
  'الإتقان حسب مجال المحتوى': 'Mastery by content domain', 'الإتقان حسب المجال المعرفي في TIMSS': 'Mastery by TIMSS cognitive domain',
  '📺 فيديوهات مقترحة لمراجعة هذه المجالات': '📺 Suggested videos to review these domains', 'حالة التأهل': 'Qualification status', '📄 تقرير النتيجة PDF': '📄 Result report PDF',
  'التغذية الراجعة لكل سؤال': 'Feedback for each question', 'عرض رخصة الانتقال': 'View the transfer licence', 'أبحرت السفينة نحو محطة الخنجر ⛵': 'The ship sailed to the khanjar station ⛵',
  'العودة إلى الخريطة': 'Back to the map', '🎬 شاهد شدّ الحبل كمشهد سينمائي ثلاثي الأبعاد': '🎬 Watch the tug of war as a 3D film', 'ختم القلعة': 'Castle stamp',
  'رخصة الإبحار': 'Sailing licence', 'عرض وتنزيل': 'View & download', 'وسام الخنجر العُماني': 'Omani khanjar medal', 'وسام الخنجر العُماني 🎖': 'Omani khanjar medal 🎖',
  'الوسام والشهادة': 'Medal & certificate', 'الدرجة النهائية': 'Final score', 'الوسام': 'Medal', 'المركز': 'Rank', 'لوحة المراكز': 'Leaderboard', '→ جواز الرحلة': '← Journey passport',
  'الاسم': 'Name', 'المسار': 'Track', 'الشهادة': 'Certificate', 'لم يُمنح بعد': 'Not awarded yet', 'تُمنح عند اجتياز القلعة': 'Awarded when you pass the castle',
  'يُمنح عند بلوغ حد النجاح النهائي': 'Awarded on reaching the final pass mark', 'لم تُنشر بعد': 'Not published yet', 'لم يبلغ حد النجاح النهائي': 'Below the final pass mark',
  'يظهر بعد اعتماد الترتيب ونشره': 'Shown after the ranking is approved and published', 'أحسنت! أداؤك جيد في كل المجالات.': 'Well done! You did well in every domain.',
  'ناجح ✓': 'Passed ✓', 'لم يبلغ الحد': 'Below the mark', 'الخطوة التالية': 'Next step', 'تابع المحاولة في': 'Continue the attempt in', 'اصعد إلى السفينة الآن ⛵': 'Board the ship now ⛵',
  'ادخل محطة الخنجر 🗡️': 'Enter the khanjar station 🗡️', 'حتى الآن': 'so far', 'محسومة': 'decided', 'تمرين': 'Practice', '(أنت)': '(you)', '(تمرين)': '(practice)',
  'جارٍ إعداد الرخصة…': 'Preparing the licence…', 'إغلاق': 'Close', 'تنزيل PDF': 'Download PDF', 'جارٍ إعداد الشهادة…': 'Preparing the certificate…', 'تنزيل شهادة الإنجاز PDF': 'Download achievement certificate PDF',
  // التدريب والفيديوهات
  '🎬 حوّل أي صورة إلى مشهد حي': '🎬 Turn any image into a live scene', 'لم تُضف فيديوهات لهذا المجال بعد.': 'No videos for this domain yet.', 'المجال': 'Domain', 'كل المجالات': 'All domains',
  'جارٍ اختيار الأسئلة…': 'Choosing questions…', 'صحيح ✓': 'Correct ✓', 'صحيح جزئيًا': 'Partly correct', 'خطأ ✗': 'Wrong ✗', '🧊 تعلّمه بالدرس ثلاثي الأبعاد': '🧊 Learn it with the 3D lesson',
  'المستوى 1: سهل': 'Level 1: easy', 'المستوى 2: متوسط': 'Level 2: medium', 'المستوى 3: صعب': 'Level 3: hard', 'في فيديوهات المراجعة': 'in the review videos',
  '🏆 أتممت المستوى الصعب! أنت مستعد للاختبار.': '🏆 You finished the hard level! You are ready for the test.', 'أسئلة جديدة من المستوى نفسه': 'New questions at the same level',
  'أقل من 70٪: تدرّب مرة أخرى بأسئلة جديدة من المستوى نفسه.': 'Below 70%: practise again with new questions at the same level.',
  // شاشة الأسئلة
  'تسليم': 'Submit', 'تسليم الإجابات': 'Submit answers', 'السؤال': 'Question', 'السبورة': 'Board', 'الملف': 'File', 'الملف المرجعي': 'Reference file', 'جنبًا إلى جنب': 'Side by side',
  '✂ إرسال جزء إلى السبورة': '✂ Send a part to the board', 'إرسال إلى السبورة': 'Send to board', 'إلغاء': 'Cancel', '✎ السبورة': '✎ Board', 'السابق': 'Previous', 'التالي': 'Next',
  '✎ أرسل الشكل إلى السبورة': '✎ Send the figure to the board', '🧊 اعرضه ثلاثي الأبعاد': '🧊 Show in 3D', 'انتهى الوقت': 'Time is up', 'سُلِّمت إجاباتك المحفوظة تلقائيًا.': 'Your saved answers were submitted automatically.',
  'عرض النتيجة': 'Show result', 'انتهى التمرين': 'Practice finished', 'درجتك التقريبية:': 'Your approximate score:', 'لا توجد أسئلة في هذه المحاولة.': 'There are no questions in this attempt.',
  'محفوظ': 'Saved', 'إنهاء التمرين': 'End practice', 'جارٍ الحفظ…': 'Saving…', 'غير متصل — سنعيد المحاولة': 'Offline — we will retry', 'تعذّر الحفظ — سنعيد المحاولة': 'Save failed — we will retry',
  'بلا حد زمني': 'No time limit', 'بقيت خمس دقائق.': 'Five minutes left.', 'بقيت دقيقة واحدة! إجاباتك تُحفظ تلقائيًا.': 'One minute left! Your answers are saved automatically.',
  'انتهى وقت التمرين.': 'Practice time is over.', 'هل تريد تسليم إجاباتك الآن؟ لا يمكن التعديل بعد التسليم.': 'Submit your answers now? You cannot change them afterwards.',
  'تعذّر حفظ آخر التعديلات. تحقّق من الاتصال ثم أعد المحاولة.': 'Could not save the latest changes. Check the connection and try again.',
  'يُصحَّح يدويًا': 'Graded by hand', 'رسمك يُصحَّح يدويًا في المحاولة الرسمية': 'Your drawing is graded by hand in the official attempt', '✓ صحيحة': '✓ Correct', 'صحيحة جزئيًا': 'Partly correct',
  '✗ غير صحيحة': '✗ Incorrect', 'الشرح:': 'Explanation:', '▶ شاهد شرح السؤال بالفيديو': '▶ Watch the video explanation', 'ملاحظة المصحح:': 'Grader note:', 'اختر كل الإجابات الصحيحة.': 'Choose all correct answers.',
  '✎ افتح السبورة': '✎ Open the board', 'شرح السؤال': 'Question explanation', 'بانتظار المراجعة': 'Awaiting review', '· صُحّح آليًا': '· auto-graded', 'أو': 'or',
  'تُقبل الأرقام العربية والإنجليزية والكسور مثل ١/٢.': 'Arabic or English digits and fractions like 1/2 are accepted.', 'لم نتمكّن من قراءة العدد. تحقّق من الكتابة.': 'We could not read the number. Check what you typed.',
  'أجب بالرسم على السبورة؛ يُحفظ رسمك مع هذا السؤال.': 'Answer by drawing on the board; your drawing is saved with this question.', 'لم يُرسم شيء.': 'Nothing drawn.',
  'تعذّر الاتصال بالخادم. تحقّق من الإنترنت.': 'Could not reach the server. Check your internet.', 'حدث خطأ غير متوقع': 'An unexpected error occurred', 'تأكيد': 'Confirm', 'حفظ': 'Save',
  '(بتوقيت عُمان)': '(Oman time)', 'الآن': 'now', 'درجة': 'point', 'درجات': 'points', 'فيديو الشرح': 'Explanation video',
  // شد الحبل
  '🪢 استعد لشدّ الحبل!': '🪢 Get ready for the tug of war!', 'بطلك': 'Your hero', 'خصمك': 'Your opponent', 'اختر الوحش': 'Choose the monster', 'ابدأ شدّ الحبل 🪢': 'Start the tug of war 🪢',
  '↻ أعد اللعب': '↻ Play again', 'تخطَّ ⏭': 'Skip ⏭', '🏆 فزت!': '🏆 You won!', 'حاول مرة أخرى 💪': 'Try again 💪', 'سحبة! 💪': 'Pull! 💪', 'شدّ قوي! 💪': 'Strong pull! 💪',
  'حلّ المسألة لتشدّ الحبل!': 'Solve the problem to pull the rope!', '🔑 افتح باب الأسئلة': '🔑 Open the questions door', '↻ أعد شدّ الحبل': '↻ Tug again',
  '🏅 مجموعة الوحوش': '🏅 Monster collection', '🪢 بوابة الأسئلة: شدّ الحبل': '🪢 Questions gate: tug of war', 'لم يُهزم بعد': 'Not defeated yet', 'قوة': 'Power',
  'البطل العُماني': 'Omani hero', 'البطلة العُمانية': 'Omani heroine', 'مقترح لمسارك': 'Suggested for your track',
  // لوحة الإدارة
  'الرئيسية': 'Home', 'بنك الأسئلة': 'Question bank', 'الرحلات والمواعيد': 'Journeys & dates', 'المستخدمون': 'Users', 'التصحيح': 'Grading', 'اختباراتي': 'My tests',
  'الترتيب والنتائج': 'Ranking & results', 'تحليل الإتقان': 'Mastery analysis', 'الإعدادات': 'Settings',
  'الأسئلة المنشورة': 'Published questions', 'الطلبة النشطون': 'Active students', 'المراحل المفتوحة والقادمة': 'Open & upcoming stages', 'متوسط الأداء': 'Average performance',
  '📈 تقدم الطلبة': '📈 Student progress', 'متوسط درجات المحاولات المصححة في كل أسبوع': 'Average score of graded attempts per week',
  'لا توجد محاولات مصححة في الأسابيع الستة الأخيرة.': 'No graded attempts in the last six weeks.', 'هذا الأسبوع': 'This week', 'آخر 30 يومًا': 'Last 30 days',
  'كل المحاولات المصححة': 'All graded attempts', 'مجدولة': 'Scheduled', 'مغلقة': 'Closed', 'مفتوحة': 'Open',
  'إدارة المنصة والصلاحيات والاختبارات': 'Platform, permissions & tests', 'التدريب والإجابة ومتابعة النتائج': 'Training, answering & results', 'التصحيح ومتابعة التحسن': 'Grading & progress',
  'التقارير وقياس الأثر': 'Reports & impact', 'بنك الأسئلة والفيديوهات': 'Questions & videos', 'تحديد مواعيد المراحل': 'Stage scheduling', 'تحليل الإتقان وقياس الأثر': 'Mastery & impact',
  'تحليل النتائج وقياس الأثر': 'Results & impact', 'ترتيب الطلبة والمدارس': 'Student & school ranking', 'متابعة الطلبة والإنجاز في المدرسة': 'Student follow-up in the school',
  'متابعة المدارس واعتماد الأسئلة والتقارير': 'Schools, question approval & reports', 'مراجعة الأسئلة واعتمادها': 'Review & approve questions', 'نتائج طلبة المدرسة': 'School results',
  'أدِر الرحلات والمواعيد وتابع تقدم الطلبة في اختبارات TIMSS.': 'Manage journeys and dates and follow student progress in TIMSS and reading.',
  'تابع المدارس، واعتمد الأسئلة، واطّلع على التقارير وقياس الأثر.': 'Follow schools, approve questions and see reports and impact.',
  'تابع طلبة مدرستك ونتائجهم وتقدمهم.': 'Follow your school’s students, results and progress.', 'صحّح الإجابات المفتوحة وتابع تقدم الطلبة.': 'Grade open answers and follow student progress.',
  "لوحة مدير النظام": "Admin dashboard",
  "لوحة المعلم": "Teacher dashboard",
  "لوحة المشرف": "Supervisor dashboard",
  "لوحة المدرسة": "School dashboard",
  "وزارة التعليم — سلطنة عُمان": "Ministry of Education — Sultanate of Oman",
  "🏫 وزارة التعليم — سلطنة عُمان": "🏫 Ministry of Education — Sultanate of Oman",
  "📊 تحليل الأداء": "📊 Performance analysis",
  "الإتقان حسب المجال المعرفي في كل الرحلات": "Mastery by cognitive domain across journeys",
  "📋 إدارة الاختبارات": "📋 Test management",
  "🗓️ المراحل المجدولة": "🗓️ Scheduled stages",
  "المرحلة": "Stage",
  "الصف": "Grade",
  "المادة": "Subject",
  "تُفتح": "Opens",
  "تُغلق": "Closes",
  "🛡️ الأدوار والصلاحيات": "🛡️ Roles & permissions",
  "🧪 حسابات تجريبية": "🧪 Demo accounts",
  "للتجربة والمحاكاة دون بيانات شخصية حقيقية.": "For trial and simulation, with no real personal data.",
  "معلم/مصحح": "Teacher/grader",
  "لا توجد.": "None.",
  "لم تُحدَّد مواعيد للمراحل بعد.": "No stage dates set yet.",
  "نُسخ اسم المستخدم": "Username copied",
  "🌐 المصادر الرسمية لاختبارات TIMSS وPIRLS": "🌐 Official TIMSS & PIRLS resources",
  "مواقع رسمية باللغة الإنجليزية، تُفتح في نافذة جديدة.": "Official English-language sites; they open in a new window.",
  "المنصة": "Platform",
  "المحتوى": "Content",
  "الرابط": "Link",
  "الدخول ↗": "Open ↗",
  "نتائج دورة TIMSS 2023 الدولية": "TIMSS 2023 international results",
  "نتائج دورة PIRLS 2021 الدولية": "PIRLS 2021 international results",
  "➕ اختبار جديد": "➕ New test",
  "اختر بابًا:": "Choose a door:",
  "باب الأعداد": "Number door",
  "⭐ باب الجبر": "⭐ Algebra door",
  "باب الجبر": "Algebra door",
  "باب الهندسة": "Geometry door",
  "باب البيانات والاحتمالات": "Data & probability door",
  "باب البيانات": "Data door",
  "تخطَّ المشهد ⏭": "Skip scene ⏭",
  "↻ أعد المشهد": "↻ Replay scene",
  "🎥 الكاميرا": "🎥 Camera",
  "استعد لشدّ الحبل بالعلم والمعرفة": "Get ready for a tug of war of knowledge",
  "📐 رحلة الرياضيات": "📐 Math journey",
  "🔬 رحلة العلوم": "🔬 Science journey",
  "📖 رحلة القراءة": "📖 Reading journey",
  "🌍 رحلة PISA": "🌍 PISA journey",
  "💻 رحلة ICILS": "💻 ICILS journey",
  "1. القلعة العُمانية": "1. Omani castle",
  "2. السفينة العُمانية": "2. Omani ship",
  "3. الخنجر العُماني": "3. Omani khanjar",
  "أسئلة": "questions",
  "سؤال": "question",
  "حد النجاح": "pass mark",
  "المحاولات": "attempts",
  "محاولة": "attempts",
  "طالبًا": "students",
  "طلاب": "students",
  "محاولة جارية الآن": "attempts in progress now",
  "من إجمالي": "out of",
  "متوسط الأداء العام": "Overall average",
  "الأسبوع": "Week",
  "وصول سريع": "Quick access",
  "الأدوار": "Roles",
  "الصلاحيات": "Permissions",
  "جميع الحقوق محفوظة": "All rights reserved",
  "بحث": "Search",
  "الكل": "All",
  "نعم": "Yes",
  "لا": "No",
  "رجوع": "Back",
  "إرسال": "Send",
  "تنزيل": "Download",
  "طباعة": "Print",
  "عرض": "View",
  "إضافة": "Add",
  "تحديث": "Refresh",
  "ابنِ اختبارًا من بنك الأسئلة المعتمد لشعبة أو مدرسة، وحدّد زمنه وموعده. يظهر لطلبتك في صفحتهم الرئيسية، ويُصحَّح آليًا، والإجابات المفتوحة تصلك في «التصحيح».": "Build a test from the approved question bank for a class or school and set its duration and window. It appears on your students’ home page, is auto-graded, and open answers reach you under “Grading”.",
  "لم تنشئ أي اختبار بعد. اضغط «➕ اختبار جديد».": "You have not created a test yet. Press “➕ New test”.",
  'لوحة المديرية والمشرف': 'Supervisor dashboard', 'لوحة الإدارة': 'Admin dashboard', 'المراحل': 'Stages', 'الإعدادات العامة': 'General settings',
  "🧮 الحاسبة والمسودة": "🧮 Calculator & scratchpad",
  "🧮 الأدوات": "🧮 Tools",
  "الحاسبة": "Calculator",
  "المسودة": "Scratchpad",
  "✏️ قلم": "✏️ Pen",
  "🧽 ممحاة": "🧽 Eraser",
  "مسح الكل": "Clear all",
  "كل الأسئلة": "All questions",
  "غير المحلولة فقط": "Unsolved only",
  "⏱️ اختبار محاكٍ": "⏱️ Mock test",
  "أسئلة من كل المجالات والمستويات، بمؤقت وتقرير تشخيصي في النهاية.": "Questions from all domains and levels, timed, with a diagnostic report at the end.",
  "ابدأ الاختبار المحاكي": "Start the mock test",
  "تسليم الاختبار": "Submit test",
  "💡 تلميح": "💡 Hint",
  "تلميح:": "Hint:",
  "نقاط هذا السؤال تصبح 5 بدل 10.": "This question is now worth 5 points instead of 10.",
  "حسب المجال": "By domain",
  "حسب المستوى المعرفي": "By cognitive level",
  "اختبار محاكٍ جديد": "New mock test",
  "مبتدئ طموح": "Ambitious beginner",
  "مستكشف": "Explorer",
  "متمكّن": "Proficient",
  "خبير": "Expert",
  "بطل تايمز": "TIMSS champion",
  "نقطة": "points",
  "إنجازك:": "Your progress:",
  "استعد لـ": "Get ready for",
  "بثقة": "with confidence",
  "خطوة بخطوة": "step by step",
  "الإشعارات": "Notifications",
  "🔔 الإشعارات": "🔔 Notifications",
  "لا توجد إشعارات بعد.": "No notifications yet.",
  "جديد": "New",
  "اقرأ": "Read",
  "إعلان": "Announcement",
  "تذكير": "Reminder",
  "تهنئة": "Congratulations",
  "عاجل": "Urgent",
  "المشرف": "Supervisor",
  "إدارة المدرسة": "School administration",
  "رسم الطالب معروض في السبورة وفوق الشكل.": "The student's drawing is shown on the board and on the figure.",
  "رسم الطالب معروض فوق الشكل.": "The student's drawing is shown on the figure.",
  "أجب بالرسم على السبورة أو بالقلم 🖊️ فوق الشكل؛ يُحفظ رسمك مع هذا السؤال.": "Answer by drawing on the board or with the pen 🖊️ on the figure; your drawing is saved with this question.",
  "🖊️ ارسم على الشكل": "🖊️ Draw on the figure",
  "أدوات القلم": "Pen tools",
  "لون": "Colour",
  "خط رفيع": "Thin line",
  "خط عريض": "Thick line",
  "ممحاة": "Eraser",
  "تراجع": "Undo",
  "✓ تم": "✓ Done",
  "مسح كل ما رسمته على هذا الشكل؟": "Clear everything you drew on this figure?",
  "🖊️ رسم الطالب على الشكل": "🖊️ Student drawing on figure",
  "عُمان": "Oman",
  "منصة تدريب تفاعلية للصفين الرابع والثامن في الرياضيات والعلوم، بأسئلة على نمط الاختبار الدولي وتصحيح فوري وتقارير للمعلم والمشرف.": "An interactive practice platform for grades 4 and 8 in mathematics and science, with international-style questions, instant marking and reports for teachers and supervisors.",
  "سؤال بنمط TIMSS": "TIMSS-style questions",
  "درسًا ثلاثي الأبعاد": "3D lessons",
  "لغتان: عربي / English": "Languages: Arabic / English",
  "رحلة بمراحل": "A journey in stages",
  "القلعة ثم السفينة ثم الخنجر، مع تدريب متدرّج بثلاثة مستويات": "Castle, then ship, then khanjar — with practice in three levels",
  "شاشة اختبار مثل eTIMSS": "An eTIMSS-style test screen",
  "مؤقت، تنقّل بين الأسئلة، علامة للمراجعة، أدوات القياس والرسم": "Timer, question navigator, flag for review, measuring and drawing tools",
  "تقارير دقيقة": "Precise reports",
  "إتقان حسب المجال والمستوى المعرفي، ومقارنة المدارس والشعب": "Mastery by domain and cognitive level, and comparison of schools and classes",
  "أو جرّب بدون حساب": "or try it without an account",
  "رياضيات وعلوم": "Math & science",
  "الزائر يتدرّب ويختبر اختبارًا محاكيًا، ولا تُحفظ نتائجه في التقارير.": "Guests can practise and take mock tests; their results are not kept in reports.",
  "إظهار كلمة المرور": "Show password",
  "📤 مشاركة النتيجة": "📤 Share result",
  "📱 واتساب": "📱 WhatsApp",
  "✈️ تيليجرام": "✈️ Telegram",
  "📧 البريد": "📧 Email",
  "📋 نسخ النص": "📋 Copy text",
  "📲 مشاركة من الجهاز": "📲 Share from device",
  "نُسخ النص ✓": "Text copied ✓",
  "تعذّر النسخ، انسخه يدويًا.": "Could not copy; please copy it manually.",
  "👁️ معاينة الطالب": "👁️ Student preview",
  "🔙 إنهاء المعاينة": "🔙 End preview",
  "👁️ عرض المنصة كما يراها الطالب:": "👁️ See the platform as a student sees it:",
  "معاينة الصف الرابع": "Preview grade 4",
  "معاينة الصف الثامن": "Preview grade 8",
  "📈 ملخص الأداء": "📈 Performance summary",
  "🖨️ تصدير التقرير PDF": "🖨️ Export report PDF",
  "محاولة مصححة": "graded attempts",
  "متوسط الدرجات": "Average score",
  "نسبة النجاح": "Pass rate",
  "توزيع التقديرات (عدد المحاولات)": "Score distribution (number of attempts)",
  "🆚 مقارنة المدارس": "🆚 Compare schools",
  "🆚 مقارنة الشعب": "🆚 Compare classes",
  "المتوسط": "Average",
  "أقل من 40%": "Below 40%",
  "85% فأكثر": "85% and above",
  "اختر مدرسة من القائمة أعلاه للمقارنة بين شعبها. النجاح حسب نسبة النجاح المحددة لكل مرحلة.": "Choose a school above to compare its classes. Passing uses the pass mark set for each stage.",
  "المقارنة بين شعب المدرسة المختارة. النجاح حسب نسبة النجاح المحددة لكل مرحلة.": "Comparing the classes of the selected school. Passing uses the pass mark set for each stage.",
  "لا توجد محاولات مصححة بعد ضمن هذا التصفية.": "No graded attempts yet for this filter.",
  "بدون مدرسة": "No school",
  "بدون شعبة": "No class",
  "🏳️ علّم للمراجعة": "🏳️ Flag for review",
  "🚩 معلَّم للمراجعة": "🚩 Flagged for review",
  "الحالي": "Current",
  "أُجيب": "Answered",
  "جزئي": "Partly answered",
  "زاره ولم يُجب": "Visited, not answered",
  "لم يُزر": "Not visited",
  "🚩 للمراجعة": "🚩 For review",
  "📋 مراجعة قبل التسليم": "📋 Review before submitting",
  "الأسئلة المُجاب عنها:": "Questions answered:",
  "⭕ أسئلة لم تُجب عنها:": "⭕ Unanswered questions:",
  "🚩 أسئلة علّمتها للمراجعة:": "🚩 Questions you flagged for review:",
  "✓ أجبت عن جميع الأسئلة.": "✓ You answered all the questions.",
  "اضغط رقم أي سؤال للعودة إليه. لا يمكن تعديل الإجابات بعد التسليم.": "Click any question number to go back to it. Answers cannot be changed after submitting.",
  "العودة إلى الأسئلة": "Back to the questions",
  "تسليم الآن": "Submit now",
  "🎓 زائر — الصف الرابع": "🎓 Guest — Grade 4", "🎓 زائر — الصف الثامن": "🎓 Guest — Grade 8",
  "بدون حساب: تدريب واختبار محاكٍ في الرياضيات والعلوم، تختار فيه المادة وعدد الأسئلة.": "No account needed: practice and mock tests in math and science — choose the subject and number of questions.",
  "👤 وضع الزائر — تدريب فقط": "👤 Guest mode — practice only", "تسجيل الدخول": "Log in", "زائر": "Guest",
  "الزائر يستطيع التدريب والاختبار المحاكي فقط. سجّل الدخول لبقية المنصة.": "Guests can only practise and take mock tests. Log in for the rest of the platform.",
  "— أجب عن الأسئلة الخمسة ثم اضغط «تحقق». يمكنك طلب 💡 تلميح لأي سؤال.": "— Answer the five questions, then press “Check”. You can ask for a 💡 hint on any question.",
  "راجع هذا الموضوع في فيديوهات المراجعة ثم جرّب أسئلة جديدة.": "Review this topic in the review videos, then try new questions.",
  "راجع هذا الموضوع ثم جرّب أسئلة جديدة.": "Review this topic, then try new questions.",
  "— أقل من 70٪: تدرّب مرة أخرى بأسئلة جديدة من المستوى نفسه.": "— Below 70%: practise again with new questions at the same level.",
  "كسبت": "You earned",
  "ركّز في تدريبك القادم على:": "Focus your next practice on:",
  ". اختر المجال من القائمة أعلاه وتدرّب على المستوى المناسب.": ". Choose the domain from the list above and practise at the right level.",
  "أداء متوازن في كل المجالات. أحسنت!": "Balanced performance in all domains. Well done!",
  "(سُلّم تلقائيًا عند انتهاء الوقت)": "(submitted automatically when time ran out)",
  "أعلى مستوى!": "Top level!",
  "خمسة أسئلة في كل مستوى. إذا أجبت عن 70٪ فأكثر صعدت إلى المستوى التالي، وإلا تدرّبت بأسئلة جديدة من المستوى نفسه. التدريب لا يؤثر في درجاتك أو مراحلك، لكنه يمنحك نقاطًا: 10 للإجابة الصحيحة، و5 إذا استعنت بالتلميح.": "Five questions per level. If you get 70% or more you move up to the next level; otherwise you practise with new questions from the same level. Practice does not affect your grades or stages, but it earns you points: 10 for a correct answer, and 5 if you used the hint.",
  "سؤال تدريب": "practice questions",
  '+ اختبار جديد': '+ New test', 'النتائج': 'Results', 'تعديل': 'Edit', 'حذف': 'Delete', 'العنوان': 'Title', 'الأسئلة': 'Questions', 'المدة': 'Duration', 'الطلبة': 'Students',
};

// نصوص ديناميكية بأنماط
const P = [
  [/^قبل (\d+) دقيقة$/, (m) => `${m[1]} min ago`],
  [/^قبل (\d+) ساعة$/, (m) => `${m[1]} h ago`],
  [/^الإشعارات \((\d+) غير مقروء\)$/, (m) => `Notifications (${m[1]} unread)`],
  [/^السؤال (\d+) من (\d+)$/, (m) => `Question ${m[1]} of ${m[2]}`],
  [/^(⭐ )?باب (.+)$/, (m) => (D[m[2]] ? `${m[1] || ''}${D[m[2]]} door` : null)],
  [/^مرحبًا بكم في (.+)$/, (m) => (D[m[1]] ? `Welcome to the ${D[m[1]]}` : null)],
  [/^و(\d+) درسًا تفاعليًا ثلاثي الأبعاد$/, (m) => `and ${m[1]} interactive 3D lessons`],
  [/^نقطة — مستواك: (.*)$/, (m) => `points — your level: ${m[1]}`], [/^\(باقي (\d+) نقطة لـ«(.+)»\)$/, (m) => (D[m[2]] ? `(${m[1]} points to “${D[m[2]]}”)` : null)],
  [/^باقي (\d+) نقطة للوصول إلى «(.+)»$/, (m) => (D[m[2]] ? `${m[1]} points to reach “${D[m[2]]}”` : null)], [/^📊 تقرير الاختبار المحاكي — (\d+)%$/, (m) => `📊 Mock test report — ${m[1]}%`],
  [/^📈 ملخص الأداء(?: — (.+))?$/, (m) => { const p = (m[1] || '').split(' — ').map((x) => D[x] || x); return p.some((x) => /[\u0621-\u064A]/.test(x)) ? null : `📈 Performance summary${p[0] ? ' — ' + p.join(' — ') : ''}`; }],
  [/^من (\d+) سؤال تدريب$/, (m) => `of ${m[1]} practice questions`], [/^اختبار محاكٍ: (\d+) (أسئلة|سؤالًا)$/, (m) => `Mock test: ${m[1]} questions`],
  [/^(\d+) أسئلة$/, (m) => `${m[1]} questions`], [/^(\d+) سؤالًا$/, (m) => `${m[1]} questions`], [/^(\d+) دقيقة$/, (m) => `${m[1]} min`],
  [/^المعلم: (.+)$/, (m) => m[1].split(' • ').map((s, k) => (k === 0 ? `Teacher: ${s}` : s === 'بلا مؤقت' ? 'no timer' : s.replace(/^(\d+) أسئلة$/, '$1 questions').replace(/^(\d+) دقيقة$/, '$1 min').replace(/^المحاولات (\d+) من (\d+)$/, 'Attempts $1 of $2').replace(/^يُفتح /, 'Opens ').replace(/^يُغلق /, 'Closes ').replace(/^أفضل درجة /, 'Best score '))).join(' • ')],
  [/^مرحبًا (.+)$/, (m) => `Hello, ${m[1]}`],
];
const AR = /[؀-ۿ]/;
// عبارات تُستبدل داخل نص مركّب؛ يُقبل الناتج فقط إذا لم يبق فيه حرف عربي
const PHRASES = Object.keys(D).filter((k) => k.length > 1).sort((a, b) => b.length - a.length);
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// \u062A\u064F\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0639\u0628\u0627\u0631\u0629 \u0643\u0627\u0645\u0644\u0629 \u0641\u0642\u0637 (\u0644\u0627 \u062C\u0632\u0621\u064B\u0627 \u0645\u0646 \u0643\u0644\u0645\u0629)
const PRE = PHRASES.map((k) => [new RegExp('(?<![\\u0621-\\u065F])' + reEsc(k) + '(?![\\u0621-\\u065F])', 'g'), D[k]]);
const SKIP = '.ar-keep,[data-noi18n],textarea,script,style,.who,select[name=stu],select[name=school]';

const DIG = (x) => x.replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/٪/g, '%').replace(/[\u200f\u061c]/g, '').replace(/،/g, ',').replace(/·/g, '·');
function tr(s) {
  const t = s.trim();
  if (!t || !AR.test(t)) return null;
  if (D[t]) return s.replace(t, D[t]);
  let out = DIG(t);
  for (const [re, f] of P) { const m = out.match(re); const r = m && f(m); if (r) return s.replace(t, r); }
  if (!AR.test(out)) return s.replace(t, out);
  if (D[out]) return s.replace(t, D[out]);
  for (const [re, v] of PRE) if (re.test(out)) out = out.replace(re, v);
  if (out !== t && !AR.test(out)) return s.replace(t, out);
  return null;
}
const done = new WeakSet();
function walk(node) {
  if (node.nodeType === 3) {
    const p = node.parentElement;
    if (!p || done.has(node) || p.closest(SKIP)) return;
    const r = tr(node.nodeValue); if (r != null) { node.nodeValue = r; done.add(node); }
    return;
  }
  if (node.nodeType !== 1) return;
  if (node.matches && node.matches(SKIP)) return;
  for (const a of ['placeholder', 'title', 'aria-label']) {
    const v = node.getAttribute && node.getAttribute(a);
    if (v) { const r = tr(v); if (r != null) node.setAttribute(a, r); }
  }
  if (node.tagName === 'INPUT' && (node.type === 'button' || node.type === 'submit') && node.value) { const r = tr(node.value); if (r != null) node.value = r; }
  for (const c of node.childNodes) walk(c);
}

export function initI18n() {
  const en = lang() === 'en';
  const de = document.documentElement;
  if (en) { de.lang = 'en'; de.dir = 'ltr'; document.body.classList.add('lang-en'); }
  // زر التبديل العائم
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lang-toggle'; b.setAttribute('data-noi18n', '');
  b.textContent = en ? 'عربي' : 'English';
  b.onclick = () => setLang(en ? 'ar' : 'en');
  document.body.appendChild(b);
  if (!en) return;
  // تنبيهات المتصفح
  const oc = window.confirm.bind(window), oa = window.alert.bind(window);
  window.confirm = (m) => oc(tr(String(m)) || m); window.alert = (m) => oa(tr(String(m)) || m);
  walk(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') { done.delete(m.target); walk(m.target); }
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
