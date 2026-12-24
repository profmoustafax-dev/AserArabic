import type { Request, Response } from 'express';
import { audioAi, hasGeminiKey, sanitizeShortString } from './aiRouter';

const HALLUCINATION_TAILS = [
  /اشترك(وا)?\s+في\s+القناة/i,
  /لا\s+تنس(وا)?\s+الاشتراك/i,
  /ترجمة\s+نانسي/i,
  /thank\s+you\s+for\s+watching/i,
  /subtitles\s+by/i,
  /mbc|ام\s*بي\s*سي/i,
];

function stripWhisperHallucinations(text: string): string {
  let out = text.trim();
  for (const rx of HALLUCINATION_TAILS) {
    out = out.replace(rx, '').trim();
  }
  return out;
}

export async function handleSttRequest(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = sanitizeShortString(body.mimeType, 60) || 'audio/webm';
    const language = sanitizeShortString(body.language, 10) || 'ar';
    const promptHint = sanitizeShortString(body.promptHint, 400);

    if (!audioBase64 || audioBase64.length < 100) {
      res.status(400).json({ error: 'EMPTY_AUDIO', message: 'Recorded audio is too short.' });
      return;
    }

    const audioBuffer = Buffer.from(audioBase64, 'base64');
    if (audioBuffer.length > 6 * 1024 * 1024) {
      res.status(413).json({ error: 'AUDIO_TOO_LARGE', message: 'Audio exceeds 6MB limit.' });
      return;
    }

    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (groqKey) {
      const form = new FormData();
      const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';
      form.append('file', new Blob([audioBuffer], { type: mimeType }), `speech.${ext}`);
      form.append('model', 'whisper-large-v3-turbo');
      form.append('response_format', 'verbose_json');
      if (language === 'ar' || language === 'en') {
        form.append('language', language);
      }
      if (promptHint) {
        form.append('prompt', promptHint);
      }

      const groqResp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: form,
      });

      if (groqResp.ok) {
        const json = (await groqResp.json()) as {
          text?: string;
          segments?: Array<{ text?: string; no_speech_prob?: number }>;
        };
        let transcript = '';
        if (Array.isArray(json.segments) && json.segments.length > 0) {
          transcript = json.segments
            .filter((seg) => (seg.no_speech_prob ?? 0) < 0.6)
            .map((seg) => seg.text ?? '')
            .join(' ');
        } else {
          transcript = json.text ?? '';
        }
        const cleaned = stripWhisperHallucinations(transcript);
        res.status(200).json({ text: cleaned, engine: 'groq-whisper-v3-turbo' });
        return;
      }
    }

    if (hasGeminiKey()) {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            mime_type: mimeType.split(';')[0] || 'audio/webm',
            data: audioBase64,
          },
          {
            type: 'text',
            text: `Transcribe this ${language === 'ar' ? 'Arabic' : 'English'} speech cleanly and verbatim without adding commentary.${promptHint ? ` Domain vocabulary hint: ${promptHint}` : ''}`,
          },
        ],
        store: false,
      });

      const cleaned = stripWhisperHallucinations(interaction.output_text ?? '');
      res.status(200).json({ text: cleaned, engine: 'gemini-3.5-transcribe' });
      return;
    }

    res.status(503).json({
      error: 'STT_UNAVAILABLE',
      message: 'Speech transcription requires GROQ_API_KEY or GEMINI_API_KEY on the server.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'STT transcription failed';
    console.error('[sttHandler]', msg);
    res.status(502).json({ error: 'STT_UPSTREAM_ERROR', message: 'Speech transcription failed.' });
  }
}
