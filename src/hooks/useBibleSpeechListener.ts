import { useCallback, useEffect, useRef, useState } from 'react';
import { ParsedBibleRef, parseBibleReference } from '../data/bibleBooks';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface UseBibleSpeechListenerOptions {
  enabled: boolean;
  onDetectReference: (ref: ParsedBibleRef, transcript: string) => void;
  onError?: (message: string) => void;
}

export function useBibleSpeechListener({
  enabled,
  onDetectReference,
  onError,
}: UseBibleSpeechListenerOptions) {
  const [supported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const enabledRef = useRef(enabled);
  const lastDetectedKeyRef = useRef<string>('');
  const lastDetectedAtRef = useRef<number>(0);
  const onDetectRef = useRef(onDetectReference);
  const onErrorRef = useRef(onError);

  enabledRef.current = enabled;
  onDetectRef.current = onDetectReference;
  onErrorRef.current = onError;

  const stop = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    if (rec) {
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop race
      }
    }
    setListening(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stop();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.(
        'La reconnaissance vocale n’est pas prise en charge par ce navigateur. Utilisez Chrome ou Edge.'
      );
      return;
    }

    let cancelled = false;

    const startInstance = () => {
      if (cancelled || !enabledRef.current) return;
      const rec = new Ctor();
      rec.lang = 'fr-FR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (!cancelled) setListening(true);
      };

      rec.onresult = (ev) => {
        let buffer = '';
        for (let i = Math.max(0, ev.resultIndex - 2); i < ev.results.length; i++) {
          const item = ev.results[i];
          if (item?.[0]?.transcript) {
            buffer += ` ${item[0].transcript}`;
          }
        }
        const cleaned = buffer.trim();
        if (!cleaned) return;
        setLastTranscript(cleaned.slice(-140));

        const parsed = parseBibleReference(cleaned);
        if (!parsed) return;

        // Require either a spoken cue ("nous lisons", "bible", "chapitre", "verset")
        // OR an explicit verse reference ("Jean 3 verset 16" / "Ps 23:1")
        const hasExplicitVerse =
          parsed.cueDetected || /\b(versets?|v|chapitre|:)\b/i.test(cleaned);
        if (!hasExplicitVerse) return;

        const key = `${parsed.bookNr}:${parsed.chapter}:${parsed.verseStart}-${parsed.verseEnd || ''}`;
        const now = Date.now();
        // Debounce identical verse detections within 6 seconds
        if (key === lastDetectedKeyRef.current && now - lastDetectedAtRef.current < 6000) {
          return;
        }
        lastDetectedKeyRef.current = key;
        lastDetectedAtRef.current = now;
        onDetectRef.current(parsed, cleaned);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          cancelled = true;
          setListening(false);
          onErrorRef.current?.(
            'Autorisez le microphone pour activer la détection vocale des versets.'
          );
        }
      };

      rec.onend = () => {
        if (!cancelled && enabledRef.current) {
          window.setTimeout(() => startInstance(), 350);
        } else {
          setListening(false);
        }
      };

      recRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore already-started error
      }
    };

    startInstance();

    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, stop]);

  return { supported, listening, lastTranscript };
}
