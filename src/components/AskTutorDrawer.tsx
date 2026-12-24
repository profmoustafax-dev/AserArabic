import React, { useState } from 'react';
import { Loader2, Send, ShieldAlert, X } from 'lucide-react';
import { useCoachContext } from '../context/CoachContext';
import { apiUrl } from '../lib/apiConfig';
import { CairoAudioPlayer } from './CairoAudioPlayer';
import { VoiceInputButton } from './VoiceInputButton';

interface TutorMessage {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  hermeticBlocked?: boolean;
  offlineNotice?: string;
}

const UI_HELP_RX = /زرار|زر|أزرار|الشاشة|التايمر|الوقت|التسليم|سلم|سلّم|خريطة|قائمة|ارجع|button|timer|submit|navigator|controls|screen/i;

export const AskTutorDrawer: React.FC = () => {
  const { askTutorOpen, setAskTutorOpen, screenCtx } = useCoachContext();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<TutorMessage[]>([]);

  if (!askTutorOpen) return null;

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const userMsg: TutorMessage = { id: `u-${Date.now()}`, role: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const resp = await fetch(apiUrl('/api/coach'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestKind: 'ask_tutor',
          mode: 'ask_tutor',
          subjectId: 'arabic-prep3',
          studentAlias: 'Aser',
          question: q,
          currentScreen: screenCtx.currentScreen,
          currentArchetypeId: screenCtx.currentArchetypeId,
          currentArchetypeTitle: screenCtx.currentArchetypeTitleAr,
          currentAudioScript: screenCtx.currentAudioScript,
          visibleControls: screenCtx.visibleControls,
          isSealedExam: screenCtx.isSealedExam,
          context: screenCtx,
        }),
      });
      const data = (await resp.json()) as {
        replyAr?: string;
        answerAr?: string;
        reply?: string;
        hermeticBlocked?: boolean;
        error?: string;
        message?: string;
      };

      const resolvedReply = (data.replyAr || data.answerAr || data.reply || '').trim();
      if (resp.ok && resolvedReply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `t-${Date.now()}`,
            role: 'tutor',
            text: resolvedReply,
            hermeticBlocked: Boolean(data.hermeticBlocked),
          },
        ]);
      } else {
        // Explicit, honest offline/unavailable UI helper fallback (never disguises as live AI)
        const fallbackText = screenCtx.isSealedExam
          ? UI_HELP_RX.test(q)
            ? `في شاشة الامتحان المقفول قدامك: ${screenCtx.visibleControls.join(' · ')}. التايمر بيحسب الـ 150 دقيقة، خريطة الأسئلة بتنقلك لأي سؤال، وSubmit Exam بيصحح الورقة فوراً.`
            : 'الامتحان ده مقفول يا آسر (Sealed Mirror) — مقدرش أحل أو ألمّح لأي سؤال جوه الامتحان. أقدر بس أشرحلك الأزرار الظاهرة على الشاشة.'
          : UI_HELP_RX.test(q)
            ? `الأزرار الموجودة في شاشة «${screenCtx.currentScreen}»: ${screenCtx.visibleControls.join(' · ')}.`
            : 'المساعد الصوتي السحابي غير متاح الآن (Offline Helper). راجع السبورة الملونة والشرح الصوتي المسجل أو اسأل عن وظيفة أي زر على الشاشة.';

        setMessages((prev) => [
          ...prev,
          {
            id: `t-${Date.now()}`,
            role: 'tutor',
            text: fallbackText,
            hermeticBlocked: screenCtx.isSealedExam && !UI_HELP_RX.test(q),
            offlineNotice: data.message || 'Live AI service unavailable',
          },
        ]);
      }
    } catch {
      const blocked = screenCtx.isSealedExam && !UI_HELP_RX.test(q);
      setMessages((prev) => [
        ...prev,
        {
          id: `t-${Date.now()}`,
          role: 'tutor',
          text: blocked
            ? 'الامتحان ده مقفول يا آسر (Sealed Mirror) — مقدرش أحل أو ألمّح لأي سؤال جوه الامتحان. أقدر بس أشرحلك الأزرار على الشاشة.'
            : `الوضع المحلي شغال حالياً — الأزرار المتاحة في «${screenCtx.currentScreen}»: ${screenCtx.visibleControls.join(' · ')}.`,
          hermeticBlocked: blocked,
          offlineNotice: 'Network offline',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Ask Tutor"
    >
      <div className="w-full max-w-md bg-[#0F172A] border-l border-slate-800 h-full flex flex-col">
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">Ask Tutor</h2>
            <p className="text-xs text-slate-400">
              {screenCtx.isSealedExam
                ? 'Sealed Exam Guard · UI controls help only'
                : `Context: ${screenCtx.currentScreen}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAskTutorOpen(false)}
            className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 inline-flex items-center justify-center text-slate-200 cursor-pointer"
            aria-label="Close Ask Tutor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {screenCtx.isSealedExam && (
          <div className="mx-4 mt-3 rounded-lg bg-amber-950/40 border border-amber-500/50 p-3 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-200 leading-relaxed">
              Hermetic Exam Guard is active. Ask Tutor can explain buttons, timer, and navigation
              controls, and will refuse to solve or hint exam questions.
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <div className="rounded-xl bg-[#1E293B] border border-slate-800 p-4 space-y-3">
              <p dir="rtl" className="font-ar text-sm text-slate-200 leading-relaxed">
                {screenCtx.isSealedExam
                  ? 'الامتحان المقفول شغال يا آسر. اسألني لو محتاج تعرف أي زرار بيعمل إيه على الشاشة.'
                  : 'بص يا آسر — لو فيه نقطة في السبورة أو الشرح مش واضحة، اكتبها أو اضغط Speak وهشرحهالك بطريقة تانية ومثال جديد.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void sendQuestion('الأزرار اللي على الشاشة دي بتعمل إيه؟')}
                  className="min-h-[40px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 font-ar text-xs text-sky-300 cursor-pointer"
                >
                  الأزرار دي بتعمل إيه؟
                </button>
                {!screenCtx.isSealedExam && (
                  <button
                    type="button"
                    onClick={() => void sendQuestion('اشرحلي القاعدة دي بمثال تاني أسهل')}
                    className="min-h-[40px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 font-ar text-xs text-sky-300 cursor-pointer"
                  >
                    اشرح بمثال تاني
                  </button>
                )}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-3.5 space-y-2.5 ${
                m.role === 'user'
                  ? 'bg-sky-950/50 border border-sky-700/60 ml-8'
                  : m.hermeticBlocked
                    ? 'bg-amber-950/35 border border-amber-500/50 mr-4'
                    : 'bg-[#1E293B] border border-slate-700 mr-4'
              }`}
            >
              <p dir="rtl" className="font-ar text-sm text-slate-100 leading-relaxed">
                {m.text}
              </p>
              {m.offlineNotice && (
                <p className="text-[11px] text-slate-400">Status: {m.offlineNotice}</p>
              )}
              {m.role === 'tutor' && !screenCtx.isSealedExam && (
                <CairoAudioPlayer
                  id={`tutor-${m.id}`}
                  titleEn="Play Tutor Reply"
                  scriptAr={m.text}
                  voiceName="Orus"
                />
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-400 px-2">
              <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
              <span>Preparing Cairo explanation...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="p-3 border-t border-slate-800 bg-slate-900/90 space-y-2"
        >
          <div className="flex items-center gap-2">
            {!screenCtx.isSealedExam && (
              <VoiceInputButton
                language="ar"
                label="Speak"
                promptHint={screenCtx.currentArchetypeTitleAr || 'اللغة العربية الصف الثالث الإعدادي'}
                onTranscript={(spoken) => setInput((prev) => (prev ? `${prev} ${spoken}` : spoken))}
              />
            )}
            <input
              type="text"
              dir="rtl"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                screenCtx.isSealedExam
                  ? 'اسأل عن وظيفة الأزرار على الشاشة فقط...'
                  : 'اكتب سؤالك بالعامية أو الفصحى...'
              }
              className="flex-1 min-h-[44px] px-3 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-ar text-sm text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="min-h-[44px] min-w-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 inline-flex items-center justify-center cursor-pointer"
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
