// تشغيل الفيديو المولّد لصورة السؤال (يرفعه المعلم بعد مراجعته)
import { modal } from '../ui.js';

export function openFigVideo(url) {
  const safe = /^\/api\/media\/vid-[a-f0-9]{16}\.(mp4|webm)$/.test(url) ? url : '';
  if (!safe) return;
  modal(`<h3>🎥 الصورة متحركة</h3>
    <video src="${safe}" controls autoplay loop muted playsinline style="width:100%;max-height:70vh;border-radius:12px;background:#000"></video>
    <p class="small muted" style="margin:8px 0 0">فيديو مولّد بالذكاء الاصطناعي من صورة السؤال لتوضيحها. راجعه المعلم قبل نشره، والمعتمد في الإجابة هو الشكل الأصلي في السؤال.</p>
    <div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true });
}
