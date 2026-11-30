import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { t } from '../i18n/translations';
import { api } from '../services/apiClient';
import { localMicRecorder } from '../services/speech/LocalMicRecorder';
import { activeSpeechProvider } from '../services/speech/SpeechProvider';
import { SupportedLanguage } from '../types/dukaan';

interface Props {
  preferredLanguage: SupportedLanguage;
  detectedLanguageLabel: string;
  isBusy: boolean;
  isSpeaking: boolean;
  lastTranscript: string;
  lastReply: string;
  extractionMode: string;
  autoMuteTts: boolean;
  onToggleMute: () => void;
  onStopSpeaking: () => void;
  onSubmitTranscript: (transcript: string) => void;
}

const DEMO_CHIPS: Array<{ label: string; command: string }> = [
  {
    label: '1. Credit Sale (Tanglish)',
    command: 'Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar.',
  },
  {
    label: '2. Payment (Tanglish)',
    command: 'Ramesh innaiku 100 rupees kuduthaar.',
  },
  {
    label: '3. Who Owes Credit?',
    command: 'Yaaru innum kadan kudukkala?',
  },
  {
    label: 'Soap (Natural Tanglish)',
    command: 'enaku 1 thuvaikira soap venum',
  },
  {
    label: 'Account Credit (Tanglish)',
    command: 'Ramesh anna ku arai kg thuvaram paruppu account la ezhuthiko',
  },
  {
    label: 'Oil Stock?',
    command: 'Ennai irukkaa kadai la?',
  },
  {
    label: 'Compare Yesterday',
    command: 'Netthu vida innaikku viyaabaaram jaasthiyaa?',
  },
  {
    label: 'தமிழ் Payment',
    command: 'ரமேஷ் கிட்ட இருந்து 100 ரூபாய் வாங்கினேன்.',
  },
  {
    label: 'हिन्दी Payment',
    command: 'रमेश से 100 रुपये मिले।',
  },
];

export const VoiceStage: React.FC<Props> = ({
  preferredLanguage,
  detectedLanguageLabel,
  isBusy,
  isSpeaking,
  lastTranscript,
  lastReply,
  extractionMode,
  autoMuteTts,
  onToggleMute,
  onStopSpeaking,
  onSubmitTranscript,
}) => {
  const [listening, setListening] = useState(false);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [captureMode, setCaptureMode] = useState<'local_whisper' | 'web_speech'>(() =>
    typeof window !== 'undefined' && window.location.protocol === 'https:' && activeSpeechProvider.isSupported()
      ? 'web_speech'
      : 'local_whisper'
  );
  const [micLevel, setMicLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [micNotice, setMicNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      activeSpeechProvider.stopListening();
      localMicRecorder.cleanup();
    };
  }, []);

  async function startLocalWhisperRecording() {
    setMicNotice(null);
    setLiveTranscript('');
    setMicLevel(0);
    try {
      await localMicRecorder.start((lvl) => setMicLevel(lvl));
      setListening(true);
    } catch (err) {
      setListening(false);
      setMicNotice({
        kind: 'error',
        text: `Microphone unavailable (${(err as Error).message}). Allow mic access or type your command below.`,
      });
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  async function stopAndTranscribeLocalWhisper() {
    setListening(false);
    setMicLevel(0);
    const { audioBase64, mimeType, durationSec } = localMicRecorder.stop();
    if (durationSec < 0.25) {
      setMicNotice({ kind: 'info', text: 'Recording too short. Tap SPEAK, speak your command, then tap STOP.' });
      return;
    }

    setTranscribingAudio(true);
    setLiveTranscript('Transcribing your voice locally…');
    try {
      const res = await api.transcribeAudio({
        audioBase64,
        mimeType,
        language: preferredLanguage,
      });
      if (res.transcribed && res.transcript) {
        const cleaned = res.transcript.trim();
        setLiveTranscript(cleaned);
        setTypedInput(cleaned);
        onSubmitTranscript(cleaned);
      } else {
        setLiveTranscript('');
        setMicNotice({
          kind: 'info',
          text: res.message || 'No clear speech detected. Please speak closer to the mic or type below.',
        });
      }
    } catch (err) {
      setLiveTranscript('');
      setMicNotice({ kind: 'error', text: `Transcription failed: ${(err as Error).message}` });
    } finally {
      setTranscribingAudio(false);
    }
  }

  async function handleMicToggle() {
    setMicNotice(null);

    if (listening) {
      if (captureMode === 'local_whisper') {
        await stopAndTranscribeLocalWhisper();
      } else {
        activeSpeechProvider.stopListening();
        setListening(false);
      }
      return;
    }

    onStopSpeaking();

    if (captureMode === 'local_whisper') {
      await startLocalWhisperRecording();
      return;
    }

    setListening(true);
    activeSpeechProvider.startListening(preferredLanguage, {
      onInterim: (interim) => {
        setLiveTranscript(interim);
        setTypedInput(interim);
      },
      onFinal: (finalText) => {
        const cleaned = finalText.trim();
        setLiveTranscript(cleaned);
        setTypedInput(cleaned);
        setListening(false);
        onSubmitTranscript(cleaned);
      },
      onError: async (code, message, partialTranscript) => {
        setListening(false);
        if (partialTranscript) {
          setLiveTranscript(partialTranscript);
          setTypedInput(partialTranscript);
        }
        if ((code === 'network' || code === 'unsupported') && !partialTranscript) {
          // Automatically fall back to Offline Local Whisper recording
          setCaptureMode('local_whisper');
          await startLocalWhisperRecording();
        } else if (!partialTranscript) {
          setMicNotice({ kind: 'error', text: message });
        }
      },
      onEnd: () => {
        setListening(false);
      },
    });
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = typedInput.trim();
    if (!cleaned || isBusy || transcribingAudio) return;
    setMicNotice(null);
    setLiveTranscript(cleaned);
    setTypedInput('');
    onSubmitTranscript(cleaned);
  }

  const shownTranscript = liveTranscript || lastTranscript;
  const busyNow = isBusy || transcribingAudio;

  return (
    <section className="voice-hero" aria-label="Voice Assistant Stage">
      <div className="voice-status-row">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className={`pill ${listening ? 'pill-error' : busyNow ? 'pill-orange' : 'pill-green'}`}>
            {listening
              ? captureMode === 'local_whisper'
                ? 'Recording Mic… Tap STOP'
                : 'Listening…'
              : transcribingAudio
              ? 'Transcribing Speech…'
              : isBusy
              ? 'Processing…'
              : isSpeaking
              ? 'Speaking…'
              : 'Voice Ready'}
          </span>
          <span className="pill pill-neutral">{detectedLanguageLabel || 'Auto'}</span>
          <span className="pill pill-neutral" title="Active intent parser">
            {extractionMode === 'gemini_ai' ? 'Gemini AI NLU' : 'Offline Multilingual NLU'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setCaptureMode((m) => (m === 'local_whisper' ? 'web_speech' : 'local_whisper'))}
            disabled={listening || busyNow}
            title="Switch speech engine"
          >
            {captureMode === 'local_whisper' ? 'Offline Whisper Mic' : 'Web Speech Mic'}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onToggleMute}
            aria-label={autoMuteTts ? 'Unmute voice replies' : 'Mute voice replies'}
          >
            {autoMuteTts ? <VolumeX size={16} /> : <Volume2 size={16} />}
            {autoMuteTts ? 'Muted' : 'Voice Reply On'}
          </button>
        </div>
      </div>

      <div className="mic-ring-wrap">
        {listening && <span className="mic-pulse" aria-hidden="true" />}
        <button
          type="button"
          className={`mic-main-btn ${listening ? 'listening' : ''}`}
          onClick={handleMicToggle}
          disabled={busyNow}
          aria-label={listening ? 'Stop listening' : 'Tap microphone to speak'}
        >
          {listening ? <MicOff size={34} /> : <Mic size={36} />}
          <span style={{ fontSize: 11, fontWeight: 700 }}>{listening ? 'STOP' : 'SPEAK'}</span>
        </button>
      </div>

      {listening && captureMode === 'local_whisper' && (
        <div style={{ width: '100%', maxWidth: 260 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--deep-green)', marginBottom: 4 }}>
            Speak clearly, then tap STOP
          </div>
          <div style={{ height: 8, background: '#E5EAE4', borderRadius: 999, overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.max(10, Math.round(micLevel * 100))}%`,
                background: 'var(--primary-green)',
                transition: 'width 80ms linear',
              }}
            />
          </div>
        </div>
      )}

      <div>
        <div style={{ fontWeight: 700, fontSize: 16 }}>
          {listening
            ? t(preferredLanguage, 'listening')
            : transcribingAudio
            ? 'Transcribing speech with local Whisper…'
            : isBusy
            ? t(preferredLanguage, 'processing')
            : isSpeaking
            ? t(preferredLanguage, 'speaking')
            : t(preferredLanguage, 'tapToSpeak')}
        </div>
        {micNotice && (
          <div
            style={{
              marginTop: 8,
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              display: 'inline-flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: micNotice.kind === 'info' ? 'var(--soft-orange)' : 'var(--status-error-bg)',
              color: micNotice.kind === 'info' ? '#8A5311' : 'var(--status-error)',
              border: `1px solid ${micNotice.kind === 'info' ? '#F3D0A0' : '#F4C2C2'}`,
            }}
          >
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{micNotice.text}</span>
          </div>
        )}
      </div>

      <div className="transcript-box">
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
          LIVE TRANSCRIPT
        </div>
        <div
          style={{
            fontWeight: shownTranscript ? 600 : 400,
            color: shownTranscript ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          {shownTranscript || 'Tap SPEAK to record your voice locally, or type / tap a command below…'}
        </div>
        {lastReply && (
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
              color: 'var(--deep-green)',
              fontWeight: 600,
            }}
          >
            DukaanAI: {lastReply}
          </div>
        )}
      </div>

      <form className="text-fallback-form" onSubmit={handleFormSubmit}>
        <input
          ref={inputRef}
          className="input-field"
          value={typedInput}
          onChange={(e) => setTypedInput(e.target.value)}
          placeholder={t(preferredLanguage, 'typeFallbackPlaceholder')}
          aria-label="Text fallback command input"
        />
        <button type="submit" className="btn btn-primary" disabled={busyNow || !typedInput.trim()}>
          <Send size={16} /> {t(preferredLanguage, 'send')}
        </button>
      </form>

      <div className="sample-chips" aria-label="Quick voice sample commands">
        {DEMO_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            className="sample-chip"
            disabled={busyNow}
            onClick={() => {
              setMicNotice(null);
              setLiveTranscript(chip.command);
              onSubmitTranscript(chip.command);
            }}
          >
            {chip.label}
          </button>
        ))}
      </div>
    </section>
  );
};
