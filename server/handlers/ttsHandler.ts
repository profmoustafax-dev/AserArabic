import { LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import type { Request, Response } from 'express';
import { hasGeminiKey, liveAi, sanitizeShortString } from './aiRouter';

const ALLOWED_VOICES = new Set(['Orus', 'Charon']);
const SAMPLE_RATE = 24000;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;

function splitIntoChunks(text: string, maxChars = 220): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const sentences = cleaned.split(/(?<=[.!?؟،؛\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= maxChars) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxChars) {
        current = s;
      } else {
        const words = s.split(' ');
        let sub = '';
        for (const w of words) {
          if ((sub + ' ' + w).trim().length <= maxChars) {
            sub = (sub + ' ' + w).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function pcmToWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = SAMPLE_RATE * CHANNELS * (BITS_PER_SAMPLE / 8);
  const blockAlign = CHANNELS * (BITS_PER_SAMPLE / 8);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(BITS_PER_SAMPLE, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeChunk(chunkText: string, voiceName: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pcmParts: Buffer[] = [];
    let settled = false;
    let sessionRef: { close: () => void } | null = null;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          sessionRef?.close();
        } catch {
          // ignore close errors on timeout
        }
        const out = Buffer.concat(pcmParts);
        if (out.length >= 1600) {
          resolve(out);
        } else {
          reject(new Error('TTS chunk timed out with insufficient PCM bytes'));
        }
      }
    }, 18000);

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sessionRef?.close();
      } catch {
        // ignore
      }
      if (err) {
        reject(err);
      } else {
        resolve(Buffer.concat(pcmParts));
      }
    };

    liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction:
            'You are a sharp, energetic 24-year-old male Cairo Egyptian engineering student mentoring your 16-year-old brother Aser. Read ONLY the exact text inside <read>...</read> verbatim at a brisk, natural, clear Cairo Egyptian rhythm (hard Egyptian ج, natural Egyptian phrasing for Masri, crisp Arabic for exam quotes). Never add intro, outro, or commentary.',
        },
        callbacks: {
          onmessage: (msg: LiveServerMessage) => {
            for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                pcmParts.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (msg.serverContent?.turnComplete) {
              finish();
            }
          },
          onerror: (e: unknown) => {
            finish(e instanceof Error ? e : new Error('Gemini Live TTS error'));
          },
        },
      })
      .then((session) => {
        sessionRef = session;
        session.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: `<read>${chunkText}</read>` }] }],
          turnComplete: true,
        });
      })
      .catch((err) => finish(err instanceof Error ? err : new Error(String(err))));
  });
}

export async function handleTtsRequest(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const text = sanitizeShortString(body.text, 2400);
    const requestedVoice = sanitizeShortString(body.voiceName, 20);
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Orus';

    if (!text) {
      res.status(400).json({ error: 'EMPTY_TEXT', message: 'Text is required for TTS.' });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'TTS_UNAVAILABLE',
        message: 'Live Cairo TTS requires GEMINI_API_KEY on the server.',
      });
      return;
    }

    const chunks = splitIntoChunks(text, 220);
    const silenceGap = Buffer.alloc(Math.round(SAMPLE_RATE * 0.2) * 2); // 200ms 16-bit PCM silence
    const buffers: Buffer[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const pcm = await synthesizeChunk(chunks[i], voiceName);
      if (pcm.length >= 1600) {
        buffers.push(pcm);
        if (i < chunks.length - 1) {
          buffers.push(silenceGap);
        }
      }
    }

    const combined = Buffer.concat(buffers);
    if (combined.length < 1600) {
      res.status(502).json({ error: 'EMPTY_AUDIO', message: 'Synthesized audio was empty.' });
      return;
    }

    const wav = pcmToWav(combined);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(wav);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'TTS generation failed';
    console.error('[ttsHandler]', msg);
    res.status(502).json({ error: 'TTS_UPSTREAM_ERROR', message: 'Failed to synthesize audio.' });
  }
}
