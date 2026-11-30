import { SupportedLanguage } from '../../types/dukaan';
import { mapLanguageToBcp47 } from '../speech/SpeechProvider';

export interface TtsProvider {
  isSupported(): boolean;
  speak(text: string, language: SupportedLanguage, onStateChange?: (speaking: boolean) => void): void;
  stop(): void;
}

class WebSpeechTtsProvider implements TtsProvider {
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  speak(text: string, language: SupportedLanguage, onStateChange?: (speaking: boolean) => void): void {
    if (!this.isSupported() || !text.trim()) {
      onStateChange?.(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const bcp47 = mapLanguageToBcp47(language);
      utterance.lang = bcp47;
      utterance.rate = 0.98;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchingVoice =
        voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(bcp47.split('-')[0].toLowerCase()));
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      utterance.onstart = () => onStateChange?.(true);
      utterance.onend = () => onStateChange?.(false);
      utterance.onerror = () => onStateChange?.(false);

      window.speechSynthesis.speak(utterance);
    } catch {
      onStateChange?.(false);
    }
  }

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
  }
}

export const ttsProvider: TtsProvider = new WebSpeechTtsProvider();
