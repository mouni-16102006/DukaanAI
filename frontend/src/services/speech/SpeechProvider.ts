import { SupportedLanguage } from '../../types/dukaan';

export interface SpeechCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (code: string, message: string, partialTranscript?: string) => void;
  onEnd: () => void;
}

export interface SpeechProvider {
  readonly id: string;
  readonly displayName: string;
  readonly isConfigured: boolean;
  isSupported(): boolean;
  startListening(language: SupportedLanguage, callbacks: SpeechCallbacks): void;
  stopListening(): void;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

export function mapLanguageToBcp47(lang: SupportedLanguage): string {
  switch (lang) {
    case 'ta':
      return 'ta-IN';
    case 'hi':
      return 'hi-IN';
    case 'tanglish':
    case 'hinglish':
    case 'en':
    case 'auto':
    default:
      return 'en-IN';
  }
}

export class WebSpeechProvider implements SpeechProvider {
  readonly id = 'browser_web_speech';
  readonly displayName = 'Browser Web Speech API';
  readonly isConfigured = true;
  private recognition: BrowserSpeechRecognition | null = null;
  private stoppedManually = false;

  private getConstructor(): (new () => BrowserSpeechRecognition) | null {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && this.getConstructor() !== null;
  }

  startListening(language: SupportedLanguage, callbacks: SpeechCallbacks): void {
    const Ctor = this.getConstructor();
    if (!Ctor) {
      callbacks.onError(
        'unsupported',
        'Live microphone speech recognition is not supported in this browser. Type below or tap a quick command.'
      );
      return;
    }

    this.stopListening();
    this.stoppedManually = false;

    const rec = new Ctor();
    rec.lang = mapLanguageToBcp47(language);
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let finalCollected = '';
    let latestInterim = '';
    let deliveredFinal = false;

    const deliverFinalIfPresent = () => {
      const text = (finalCollected.trim() || latestInterim.trim()).trim();
      if (text && !deliveredFinal) {
        deliveredFinal = true;
        callbacks.onFinal(text);
        return true;
      }
      return false;
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res[0]?.transcript || '';
        if (res.isFinal) {
          finalCollected += `${piece} `;
        } else {
          interim += piece;
        }
      }
      if (interim.trim()) {
        latestInterim = interim.trim();
        callbacks.onInterim(latestInterim);
      }
      if (finalCollected.trim()) {
        deliverFinalIfPresent();
      }
    };

    rec.onerror = (ev) => {
      const code = ev?.error || 'unknown';
      const partial = (finalCollected.trim() || latestInterim.trim()).trim();
      if (partial && !deliveredFinal) {
        deliverFinalIfPresent();
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        callbacks.onError(
          'permission_denied',
          'Microphone access denied. Allow mic permission in browser settings or type below.',
          partial
        );
      } else if (code === 'no-speech') {
        callbacks.onError('no_speech', 'No speech detected. Tap the mic and speak clearly, or type below.', partial);
      } else if (code === 'network') {
        callbacks.onError(
          'network',
          'Embedded browser tabs block Google Web Speech ASR. Switching to Offline Whisper Mic or text input.',
          partial
        );
      } else if (code === 'aborted' && this.stoppedManually) {
        // Deliver any captured interim text cleanly when user taps STOP
        deliverFinalIfPresent();
      } else {
        callbacks.onError(code, `Voice capture paused (${code}). Type your command or tap a quick phrase below.`, partial);
      }
    };

    rec.onend = () => {
      deliverFinalIfPresent();
      this.recognition = null;
      callbacks.onEnd();
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      callbacks.onError('start_failed', 'Could not start microphone capture. Type below or tap a quick command.');
    }
  }

  stopListening(): void {
    this.stoppedManually = true;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }
}

export const EXTERNAL_SPEECH_ADAPTERS: Array<{
  id: string;
  displayName: string;
  intendedLanguages: string;
  isConfigured: boolean;
  notes: string;
}> = [
  {
    id: 'bhashini',
    displayName: 'Bhashini ASR Adapter',
    intendedLanguages: 'Tamil, Hindi & 22 Indian languages',
    isConfigured: false,
    notes: 'Interface slot ready; requires BHASHINI_API_KEY & BHASHINI_USER_ID on backend.',
  },
  {
    id: 'sarvam',
    displayName: 'Sarvam AI Saarika Adapter',
    intendedLanguages: 'Tanglish, Hinglish, Tamil, Hindi code-mixing',
    isConfigured: false,
    notes: 'Interface slot ready; requires SARVAM_API_KEY on backend.',
  },
  {
    id: 'google_stt',
    displayName: 'Google Cloud Speech-to-Text Adapter',
    intendedLanguages: 'ta-IN, hi-IN, en-IN',
    isConfigured: false,
    notes: 'Interface slot ready; requires GOOGLE_STT_API_KEY.',
  },
  {
    id: 'whisper',
    displayName: 'OpenAI Whisper Adapter',
    intendedLanguages: 'Multilingual speech transcription',
    isConfigured: false,
    notes: 'Backend endpoint /api/voice/transcribe ready; requires OPENAI_API_KEY.',
  },
];

export const activeSpeechProvider: SpeechProvider = new WebSpeechProvider();
