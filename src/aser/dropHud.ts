// Drop-in Tactical Drop HUD (v1.1). Vanilla DOM: zero React changes. Inert unless ?sa=1 is present.
import {
  DROP_KEY,
  HUB_URL,
  OUTBOX_KEY,
  parseDrop,
  subjectFromPath,
  type DropEvent,
  type DropParams,
  type SubjectId,
} from './contract';
import { diff, readSubject, type ItemStat } from './adapters';

const BREAK_SEC = 180; // Mandatory 3-minute break after standard drops (Biwer et al., 2023)

const POINTER: Record<SubjectId, string> = {
  arabic: 'اقرأ الحل المشروح مرة، وبعدين جرّب سؤالين.',
  social: 'بص على السبورة والخريطة، وبعدين جرّب سؤالين.',
  english: 'Read the worked step first, then try two.',
  math: 'Check the whiteboard step first, then try two.',
  science: 'Open Worked Step once, then answer two.',
};

interface Active {
  p: DropParams;
  subject: SubjectId;
  snap: Record<string, ItemStat>;
  activeSec: number;
  idleSec: number;
  attempts: number;
  passes: number;
  stalls: number;
  bridge: boolean | null;
  delayed: boolean | null;
}

function load(subject: SubjectId, p: DropParams): Active {
  try {
    const a = JSON.parse(localStorage.getItem(DROP_KEY) ?? 'null') as Active | null;
    if (a && a.p.dropId === p.dropId && a.subject === subject) return a;
  } catch {
    /* start fresh */
  }
  return {
    p,
    subject,
    snap: readSubject(subject),
    activeSec: 0,
    idleSec: 0,
    attempts: 0,
    passes: 0,
    stalls: 0,
    bridge: p.bridge === 'ar' ? true : null,
    delayed: null,
  };
}

function el(tag: string, css: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = text;
  return e;
}

function start(subject: SubjectId, p: DropParams): void {
  const st = load(subject, p);
  const isArabicUi = subject === 'arabic' || subject === 'social';
  const isHotDrop = p.blockMin <= 3;
  const targetReps = isHotDrop ? 1 : 2;
  const stallSec = isHotDrop ? 90 : 180; // 3-min struggle ceiling (90s on 2m Hot Drop)
  const totalSec = st.p.blockMin * 60;

  const btn =
    'min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #334155;' +
    'background:#131A22;color:#F8FAFC;font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap';
  const backBtnCss =
    'min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #F5B700;' +
    'background:#F5B700;color:#0B0F14;font:700 13px system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap';

  const bar = el(
    'div',
    'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;' +
      'padding:0 0 calc(8px + env(safe-area-inset-bottom));background:#0B0F14;' +
      'border-top:1px solid #24303F;color:#E2E8F0;font:600 13px system-ui,-apple-system,sans-serif;' +
      'box-shadow:0 -8px 24px rgba(0,0,0,0.45)',
  );

  const track = el('div', 'height:3px;width:100%;background:#1E293B;overflow:hidden');
  const fill = el(
    'div',
    'height:100%;width:0%;background:#F5B700;transition:width 0.6s linear',
  );
  track.append(fill);

  const inner = el('div', 'padding:8px 12px 0');
  const msg = el(
    'div',
    `min-height:18px;margin-bottom:6px;font-size:12px;color:#F5B700;${isArabicUi ? 'direction:rtl;text-align:right;' : ''}`,
  );
  const row = el('div', 'display:flex;gap:8px;align-items:center');
  const clock = el(
    'div',
    'flex:1;font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;color:#E2E8F0',
  );
  const stuck = el('button', btn, isArabicUi ? 'وقفت؟' : 'Stuck');
  const back = el('button', backBtnCss, isArabicUi ? 'رجوع لـ Hub' : 'Back to Hub');

  row.append(clock, stuck, back);
  inner.append(msg, row);
  bar.append(track, inner);
  document.body.append(bar);
  document.body.style.paddingBottom = '118px';

  const say = (t: string, color = '#F5B700') => {
    msg.style.color = color;
    msg.textContent = t;
  };

  say(
    isHotDrop
      ? isArabicUi
        ? 'مهمة سريعة دقيقتين: حل مثال وسؤال واحد بس.'
        : '2-min Hot Drop: check 1 example + 1 question.'
      : POINTER[subject],
  );

  const save = () => localStorage.setItem(DROP_KEY, JSON.stringify(st));

  const paint = () => {
    const left = Math.max(0, totalSec - st.activeSec);
    const pct = Math.min(100, Math.round((st.activeSec / Math.max(1, totalSec)) * 100));
    fill.style.width = `${pct}%`;
    fill.style.background = st.attempts >= targetReps ? '#22C55E' : '#F5B700';
    const min = Math.floor(left / 60);
    const sec = String(left % 60).padStart(2, '0');
    const badge = st.attempts >= targetReps ? '✓' : '';
    clock.textContent = `${min}:${sec} · ${st.attempts}/${targetReps} reps ${badge}`.trim();
  };

  const sample = () => {
    const now = readSubject(subject);
    const d = diff(st.snap, now);
    st.snap = now;
    if (d.delayed !== null) st.delayed = st.delayed === true || d.delayed;
    if (!d.attempts) return;
    st.attempts += d.attempts;
    st.passes += d.passes;
    st.idleSec = 0;
    if (d.passes < d.attempts) {
      say(
        isArabicUi
          ? 'معلومة رخيصة (Cheap Intel): كشفت الفخ بدري ببلاش.'
          : 'Cheap Intel: caught this trap at zero exam cost.',
        '#38BDF8',
      );
    } else {
      say(
        isArabicUi
          ? 'تمام! اتحسبت محاولة حقيقية — كمل اللي بعدها.'
          : 'Verified rep logged. Keep going while it is fresh.',
        '#22C55E',
      );
    }
  };

  let finished = false;
  const finish = (exit: DropEvent['exit']) => {
    if (finished) return;
    sample();
    finished = true;
    const ev: DropEvent = {
      v: 1,
      id: `${st.p.dropId}-${Date.now()}`,
      dropId: st.p.dropId,
      subjectId: subject,
      archetypeId: st.p.archetypeId,
      day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()),
      blocksCompleted: st.attempts >= targetReps ? 1 : 0,
      attempts: st.attempts,
      passes: st.passes,
      stalledCount: st.stalls,
      neededArabicBridge: st.bridge,
      delayedRecallPassed: st.delayed,
      durationSec: st.activeSec,
      exit,
    };
    let box: DropEvent[] = [];
    try {
      box = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]');
    } catch {
      /* reset */
    }
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...box, ev].slice(-120)));
    localStorage.removeItem(DROP_KEY);
    location.assign(HUB_URL);
  };

  const breakScreen = () => {
    const veil = el(
      'div',
      'position:fixed;inset:0;z-index:2147483001;background:#0B0F14;' +
        'color:#F8FAFC;display:flex;flex-direction:column;gap:16px;align-items:center;' +
        'justify-content:center;font:600 18px system-ui,-apple-system,sans-serif;text-align:center;padding:24px',
    );
    const title = el(
      'div',
      'font-size:20px;color:#22C55E',
      isHotDrop
        ? isArabicUi
          ? 'خلصت مهمة الدقيقتين!'
          : '2-Min Hot Drop Complete'
        : isArabicUi
          ? 'خلصت الـ 12 دقيقة! قوم اشرب مية وافصل 3 دقايق.'
          : 'Drop Complete. Stand up, drink water (3-min reset).',
    );
    const count = el(
      'div',
      'font-size:48px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#F5B700',
    );
    const done = el(
      'button',
      backBtnCss + ';padding:0 24px;font-size:15px',
      isArabicUi ? 'رجوع لـ Super Aser' : 'Return to Super Aser Hub',
    );
    done.onclick = () => finish('done');
    veil.append(title, count, done);
    document.body.append(veil);

    if (isHotDrop) {
      count.textContent = `${st.attempts} rep${st.attempts === 1 ? '' : 's'}`;
      return;
    }

    let s = BREAK_SEC;
    const tick = () => {
      count.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s-- > 0) window.setTimeout(tick, 1000);
    };
    tick();
  };

  stuck.onclick = () => {
    st.stalls += 1;
    st.idleSec = 0;
    say(
      isArabicUi
        ? 'طبيعي تقف — افتح الحل المشروح واقرأ أول خطوة بس.'
        : 'Stuck is normal. Open the worked step and read line 1.',
      '#38BDF8',
    );
    save();
  };

  back.onclick = () => finish(st.activeSec >= totalSec ? 'done' : 'early');
  window.addEventListener('aser:bridge', () => {
    st.bridge = true;
    save();
  });

  let broke = false;
  const timer = window.setInterval(() => {
    if (finished) {
      window.clearInterval(timer);
      return;
    }
    if (document.visibilityState !== 'visible') return;
    st.activeSec += 1;
    st.idleSec += 1;
    if (st.activeSec % 2 === 0) sample();
    if (st.idleSec >= stallSec && !broke) {
      st.stalls += 1;
      st.idleSec = 0;
      say(
        isArabicUi
          ? 'عدّى 3 دقايق — افتح الحل المشروح كـ Cheap Intel وكمل.'
          : '3m ceiling hit — unlock the worked step as Cheap Intel.',
        '#38BDF8',
      );
    }
    if (st.activeSec >= totalSec && !broke) {
      broke = true;
      sample();
      breakScreen();
    }
    paint();
    save();
  }, 1000);

  paint();
  save();
}

const subject = subjectFromPath(location.pathname);
const params = parseDrop(location.search);
if (subject && params) queueMicrotask(() => start(subject, params));
