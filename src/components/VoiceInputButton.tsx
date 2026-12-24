import React, { useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { apiUrl } from '../lib/apiConfig';

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  language?: 'ar' | 'en';
  promptHint?: string;
  disabled?: boolean;
  label?: string;
}

async function trimSilenceAndEncode(blob: Blob): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        const channel = decoded.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < channel.length; i++) {
          sumSq += channel[i] * channel[i];
        }
        const rms = Math.sqrt(sumSq / Math.max(1, channel.length));
        if (rms < 0.004) {
          return null;
        }
      } catch {
        // Proceed with raw blob if decode unsupported
      } finally {
        await ctx.close().catch(() => undefined);
      }
    }

    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return { base64: btoa(binary), mimeType: blob.type || 'audio/webm' };
  } catch {
    return null;
  }
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  onTranscript,
  language = 'ar',
  promptHint = '',
  disabled = false,
  label = 'Speak',
}) => {
  const [state, setState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [note, setNote] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setNote('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNote('Microphone unavailable on this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setState('transcribing');

        const encoded = await trimSilenceAndEncode(blob);
        if (!encoded) {
          setState('idle');
          setNote('No clear speech detected — try speaking closer.');
          return;
        }

        try {
          const resp = await fetch(apiUrl('/api/stt'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: encoded.base64,
              mimeType: encoded.mimeType,
              language,
              promptHint,
            }),
          });
          const data = (await resp.json()) as { text?: string; message?: string };
          if (resp.ok && data.text?.trim()) {
            onTranscript(data.text.trim());
            setNote('');
          } else {
            setNote(data.message || 'Voice transcription offline — type your answer directly.');
          }
        } catch {
          setNote('Voice transcription offline — type your answer directly.');
        } finally {
          setState('idle');
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setState('recording');
    } catch {
      setState('idle');
      setNote('Microphone permission denied.');
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={disabled || state === 'transcribing'}
        onClick={() => (state === 'recording' ? stopRecording() : void startRecording())}
        className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
          state === 'recording'
            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
            : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-sky-300'
        }`}
        aria-label={state === 'recording' ? 'Stop voice recording' : `Dictate answer (${label})`}
      >
        {state === 'transcribing' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : state === 'recording' ? (
          <Square className="w-3.5 h-3.5 fill-current" />
        ) : (
          <Mic className="w-4 h-4" />
        )}
        <span>
          {state === 'recording' ? 'Stop' : state === 'transcribing' ? 'Transcribing...' : label}
        </span>
      </button>
      {note && <span className="text-[11px] text-amber-300">{note}</span>}
    </div>
  );
};
