import { useCallback, useEffect, useRef, useState } from 'react';
import i18n from '../i18n';
import { getSpeechLocale } from './languages';

interface SpeechAlternative {
  readonly transcript: string;
}

interface SpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechAlternative | undefined;
}

interface SpeechResultList {
  readonly length: number;
  readonly [index: number]: SpeechResult | undefined;
}

interface SpeechResultEvent {
  readonly resultIndex: number;
  readonly results: SpeechResultList;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface VoiceInputState {
  supported: boolean;
  listening: boolean;
  activeKey: string | null;
  interimTranscript: string;
  voiceError: string | null;
  toggle: (targetKey?: string) => void;
  stop: () => void;
}

/**
 * Shared Web Speech API hook for live voice explanations in `en-IN`, `kn-IN` and `hi-IN`.
 * Never starts without an explicit button press and stops cleanly on unmount.
 */
export function useVoiceInput(
  lang: string,
  onFinalTranscript: (transcript: string, targetKey: string) => void
): VoiceInputState {
  const Ctor = getSpeechConstructor();
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const callbackRef = useRef(onFinalTranscript);
  callbackRef.current = onFinalTranscript;

  const [listening, setListening] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if recognition has already ended.
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setActiveKey(null);
    setInterimTranscript('');
  }, []);

  useEffect(() => () => stop(), [stop]);

  const toggle = useCallback(
    (targetKey = 'default') => {
      if (!Ctor) return;
      if (listening && activeKey === targetKey) {
        stop();
        return;
      }
      if (listening) stop();

      setVoiceError(null);
      setInterimTranscript('');
      const rec = new Ctor();
      rec.lang = getSpeechLocale(lang);
      rec.interimResults = true;
      rec.continuous = false;

      rec.onresult = (event: SpeechResultEvent) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res?.[0]?.transcript?.trim() ?? '';
          if (!text) continue;
          if (res?.isFinal) finalChunk = finalChunk ? `${finalChunk} ${text}` : text;
          else interimChunk = interimChunk ? `${interimChunk} ${text}` : text;
        }
        setInterimTranscript(interimChunk);
        if (finalChunk) {
          callbackRef.current(finalChunk, targetKey);
          setInterimTranscript('');
        }
      };

      rec.onerror = () => {
        setVoiceError(i18n.t('common.voiceCaptureError'));
        setListening(false);
        setActiveKey(null);
        setInterimTranscript('');
        recognitionRef.current = null;
      };

      rec.onend = () => {
        setListening(false);
        setActiveKey(null);
        setInterimTranscript('');
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      setListening(true);
      setActiveKey(targetKey);
      try {
        rec.start();
      } catch {
        setVoiceError(i18n.t('common.voiceCaptureError'));
        setListening(false);
        setActiveKey(null);
        recognitionRef.current = null;
      }
    },
    [Ctor, activeKey, lang, listening, stop]
  );

  return {
    supported: Boolean(Ctor),
    listening,
    activeKey,
    interimTranscript,
    voiceError,
    toggle,
    stop
  };
}
