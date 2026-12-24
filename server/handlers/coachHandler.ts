import type { Request, Response } from 'express';
import { ai, hasGeminiKey, isUIControlQuestion, sanitizeShortString } from './aiRouter';

interface CoachScreenContext {
  currentScreen?: string;
  currentArchetypeId?: string;
  currentArchetypeTitleAr?: string;
  currentAudioScript?: string;
  visibleControls?: string[];
  isSealedExam?: boolean;
}

interface PlanArchetypeSummary {
  id: string;
  titleAr: string;
  branchAr: string;
  maxMarks: number;
  securedMarks: number;
  roiScore: number;
  attempts: number;
  flagged?: boolean;
}

const CAIRO_MENTOR_SYSTEM = `أنت أخ كبير مصري من القاهرة (24 سنة، طالب هندسة شاطر وفاهم امتحانات الشهادة الإعدادية كويس) بتشرح لأخوك الصغير آسر (16 سنة، الصف الثالث الإعدادي رسمية لغات، امتحان اللغة العربية 40 درجة).
القواعد الصارمة:
1. اتكلم عامية مصرية قاهرية ذكورية محترمة وهادية (مذكر مفرد: "بص يا آسر"، "ركّز"، "خد بالك") — ممنوع الفصحى المتكلفة تماماً، وممنوع تماماً كلمات الأطفال زي "شاطر"، "يا بطل"، "دي سهلة جداً"، "سادسة ابتدائي"، أو "علاجي".
2. لو آسر بيسأل عن قاعدة نحو أو نص أو قصة أو قراءة أو تعبير، اشرحله بزاوية جديدة مختلفة وبمثال مختلف قريب من دماغه، واربطه مباشرة بدرجة الامتحان (نص درجة / درجة).
3. لو آسر بيسأل "الزرار ده بيعمل إيه؟" اشرحله وظيفة الأزرار الظاهرة قدامه على الشاشة ببساطة في نقط واضحة.
4. اجعل إجابتك مركزة وعملية (80 إلى 140 كلمة) جاهزة تتسمع بالصوت بدون رموز ماركداون زي ** أو #.`;

export async function handleCoachRequest(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mode = sanitizeShortString(body.mode, 32) || 'ask_tutor';
    const context: CoachScreenContext =
      body.context && typeof body.context === 'object' ? body.context : {};

    if (mode === 'daily_plan') {
      await handleDailyPlan(body, res);
      return;
    }

    const question = sanitizeShortString(body.question, 1500);
    if (!question) {
      res.status(400).json({ error: 'EMPTY_QUESTION', message: 'Question is required.' });
      return;
    }

    // Hermetic Layer 4 Sealed Mirror Exam Guard (enforced server-side)
    if (context.isSealedExam === true) {
      if (!isUIControlQuestion(question)) {
        res.status(200).json({
          replyAr:
            'الامتحان ده مقفول يا آسر (Sealed Mirror) — مقدرش أحل أو ألمّح لأي سؤال نحو أو قراءة أو نصوص جوه الامتحان عشان نعرف درجتك الحقيقية بدقة. أقدر بس أساعدك في أي زرار على الشاشة زي التايمر أو خريطة الأسئلة أو زرار التسليم.',
          hermeticBlocked: true,
          source: 'hermetic-guard',
        });
        return;
      }

      const controlsList = Array.isArray(context.visibleControls)
        ? context.visibleControls.map((c) => sanitizeShortString(c, 60)).filter(Boolean)
        : ['Timer', 'Question Navigator', 'Submit Exam'];

      res.status(200).json({
        replyAr: `في شاشة الامتحان المقفول يا آسر قدامك الأزرار دي: ${controlsList.join(' — ')}. التايمر بيعد الـ 150 دقيقة، وخريطة الأسئلة بتنقلك لأي سؤال بسرعة وبتوريك إيه اللي جاوبته، وزرار Submit Exam بيصحح الامتحان فوراً ويطلعلك تقرير الـ ROI بأكتر نقط تجيبلك درجات.`,
        hermeticBlocked: false,
        source: 'hermetic-ui-help',
      });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'AI_UNAVAILABLE',
        message: 'Live Gemini coaching is not configured on this server.',
      });
      return;
    }

    const screenName = sanitizeShortString(context.currentScreen, 100) || 'Exam Cockpit';
    const archId = sanitizeShortString(context.currentArchetypeId, 20);
    const archTitle = sanitizeShortString(context.currentArchetypeTitleAr, 140);
    const audioScript = sanitizeShortString(context.currentAudioScript, 800);
    const visibleControls = Array.isArray(context.visibleControls)
      ? context.visibleControls
          .slice(0, 12)
          .map((c) => sanitizeShortString(c, 50))
          .filter(Boolean)
          .join(', ')
      : '';

    const prompt = [
      `الشاشة الحالية: ${screenName}`,
      archId ? `الدرس/النمط الحالي: ${archId} — ${archTitle}` : '',
      visibleControls ? `الأزرار الظاهرة على الشاشة: ${visibleControls}` : '',
      audioScript ? `ملخص الشرح الصوتي الحالي (اشرح بأسلوب مختلف عنه لو الطالب مش فاهمه): ${audioScript}` : '',
      `سؤال آسر: ${question}`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: CAIRO_MENTOR_SYSTEM,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const replyAr = interaction.output_text?.trim();
    if (!replyAr) {
      res.status(502).json({ error: 'EMPTY_AI_RESPONSE', message: 'No text returned from model.' });
      return;
    }

    res.status(200).json({
      replyAr,
      hermeticBlocked: false,
      source: 'gemini-helium',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Coach request failed';
    console.error('[coachHandler]', msg);
    res.status(502).json({ error: 'COACH_UPSTREAM_ERROR', message: 'Coach service error.' });
  }
}

async function handleDailyPlan(body: Record<string, unknown>, res: Response): Promise<void> {
  if (!hasGeminiKey()) {
    res.status(503).json({
      error: 'AI_UNAVAILABLE',
      message: 'Live Gemini planner is not configured on this server.',
    });
    return;
  }

  const daysRemaining = Math.max(0, Math.min(365, Number(body.daysRemaining) || 29));
  const securedMarks = Math.max(0, Math.min(40, Number(body.securedMarks) || 0));
  const rawList = Array.isArray(body.archetypes) ? body.archetypes : [];
  const archetypes: PlanArchetypeSummary[] = rawList.slice(0, 18).map((item: unknown) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: sanitizeShortString(o.id, 10),
      titleAr: sanitizeShortString(o.titleAr, 100),
      branchAr: sanitizeShortString(o.branchAr, 40),
      maxMarks: Number(o.maxMarks) || 0,
      securedMarks: Number(o.securedMarks) || 0,
      roiScore: Number(o.roiScore) || 0,
      attempts: Number(o.attempts) || 0,
      flagged: Boolean(o.flagged),
    };
  });

  const prompt = `بيانات آسر الحالية (الصف الثالث الإعدادي — لغة عربية من 40 درجة):
- الأيام المتبقية على الامتحان: ${daysRemaining} يوم
- الدرجات المضمونة حالياً: ${securedMarks.toFixed(1)} / 40
- أنماط الامتحان المتاحة (مرتبة حسب أعلى عائد درجات/ساعة ROI):
${archetypes
  .map(
    (a) =>
      `${a.id} (${a.branchAr} - ${a.titleAr}): مضمون ${a.securedMarks}/${a.maxMarks} | ROI=${a.roiScore.toFixed(2)} | محاولات=${a.attempts}${a.flagged ? ' [Transfer Hold]' : ''}`,
  )
  .join('\n')}

اختار بالظبط 3 مهام ذكية لليوم بترتيب الأولوية (ابدأ بأعلى عائد في النحو أو النصوص أو النقط اللي فيها نقص واضح) واكتب خطة عملية بالعامية المصرية القاهرية الذكورية المحترمة لآسر.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'أنت مخطط مذاكرة عملي لأخوك الصغير آسر (16 سنة، الشهادة الإعدادية). رد بصيغة JSON فقط بدون أي كلام براها. استخدم عامية مصرية قاهرية ذكورية محترمة وهادية بدون كلمات أطفال.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headlineAr: { type: 'string' },
          strategyAr: { type: 'string' },
          missions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                archetypeId: { type: 'string' },
                titleAr: { type: 'string' },
                reasonAr: { type: 'string' },
                estMinutes: { type: 'integer' },
                targetMarks: { type: 'number' },
              },
              required: ['archetypeId', 'titleAr', 'reasonAr', 'estMinutes', 'targetMarks'],
            },
          },
        },
        required: ['headlineAr', 'strategyAr', 'missions'],
      },
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    res.status(502).json({ error: 'EMPTY_PLAN', message: 'No plan returned from model.' });
    return;
  }

  const parsed = JSON.parse(rawJson);
  res.status(200).json({ ...parsed, source: 'gemini-helium' });
}
