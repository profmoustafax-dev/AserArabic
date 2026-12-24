import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';

export function hasGeminiKey(): boolean {
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export const ai = new GoogleGenAI({
  apiKey: apiKey || 'UNCONFIGURED',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const liveAi = new GoogleGenAI({
  apiKey: apiKey || 'UNCONFIGURED',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const audioAi = new GoogleGenAI({
  apiKey: apiKey || 'UNCONFIGURED',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const UI_HELP_PATTERNS = [
  /زرار|زر|أزرار|الشاشة|التايمر|الوقت|التسليم|سلم|سلّم|خريطة|قائمة|ارجع|رجوع|تنقل/i,
  /\b(button|timer|submit|navigator|screen|tab|drawer|plan|zoom|scroll|menu|controls?|how do i use|what does this)\b/i,
];

export function isUIControlQuestion(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed) return false;
  return UI_HELP_PATTERNS.some((re) => re.test(trimmed));
}

export function sanitizeShortString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}
