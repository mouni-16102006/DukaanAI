import { pipeline } from '@huggingface/transformers';

const MODEL_ID = process.env.LOCAL_WHISPER_MODEL || 'Xenova/whisper-base';

let extractorPromise = null;
let modelState = 'unloaded'; // 'unloaded' | 'loading' | 'ready' | 'error'
let lastModelError = null;

export function getLocalWhisperStatus() {
  return {
    modelId: MODEL_ID,
    state: modelState,
    error: lastModelError,
  };
}

export async function getWhisperPipeline() {
  if (!extractorPromise) {
    modelState = 'loading';
    lastModelError = null;
    extractorPromise = pipeline('automatic-speech-recognition', MODEL_ID, {
      dtype: 'q8',
    })
      .then((asr) => {
        modelState = 'ready';
        return asr;
      })
      .catch((err) => {
        modelState = 'error';
        lastModelError = err?.message || String(err);
        extractorPromise = null;
        throw err;
      });
  }
  return extractorPromise;
}

/**
 * Decodes a 16-bit PCM WAV buffer into a 16kHz mono Float32Array without needing ffmpeg.
 */
export function decodeWavTo16kFloat32(wavBuffer) {
  if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length < 44) {
    throw new Error('Invalid WAV audio buffer.');
  }
  const riff = wavBuffer.toString('ascii', 0, 4);
  const wave = wavBuffer.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error('Audio must be an uncompressed RIFF/WAVE PCM file.');
  }

  let offset = 12;
  let numChannels = 1;
  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= wavBuffer.length) {
      numChannels = wavBuffer.readUInt16LE(bodyStart + 2);
      sampleRate = wavBuffer.readUInt32LE(bodyStart + 4);
      bitsPerSample = wavBuffer.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, wavBuffer.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0) {
    throw new Error('WAV audio contains no PCM data chunk.');
  }
  if (bitsPerSample !== 16) {
    throw new Error(`Unsupported WAV bit depth (${bitsPerSample}); expected 16-bit PCM.`);
  }

  const totalFrames = Math.floor(dataSize / (2 * numChannels));
  const mono = new Float32Array(totalFrames);
  for (let i = 0; i < totalFrames; i += 1) {
    let sum = 0;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const samplePos = dataOffset + (i * numChannels + ch) * 2;
      sum += wavBuffer.readInt16LE(samplePos) / 32768;
    }
    mono[i] = sum / numChannels;
  }

  if (sampleRate === 16000) {
    return mono;
  }

  // Linear resampling to 16000 Hz
  const targetLen = Math.max(1, Math.round((mono.length * 16000) / sampleRate));
  const resampled = new Float32Array(targetLen);
  const ratio = (mono.length - 1) / Math.max(1, targetLen - 1);
  for (let i = 0; i < targetLen; i += 1) {
    const srcIdx = i * ratio;
    const lo = Math.floor(srcIdx);
    const hi = Math.min(mono.length - 1, lo + 1);
    const frac = srcIdx - lo;
    resampled[i] = mono[lo] * (1 - frac) + mono[hi] * frac;
  }
  return resampled;
}

export async function transcribeWithLocalWhisper(wavBuffer, language = 'auto') {
  const floatSamples = decodeWavTo16kFloat32(wavBuffer);

  // Silence gate: avoid Whisper hallucinating phantom words on zero-energy mic audio
  let sumSq = 0;
  for (let i = 0; i < floatSamples.length; i += 1) {
    sumSq += floatSamples[i] * floatSamples[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, floatSamples.length));
  if (rms < 0.003 || floatSamples.length < 3200) {
    return {
      provider: `local_whisper (${MODEL_ID})`,
      transcript: '',
    };
  }

  const asr = await getWhisperPipeline();

  let whisperLang;
  if (language === 'ta') whisperLang = 'tamil';
  else if (language === 'hi') whisperLang = 'hindi';
  else if (language === 'en' || language === 'tanglish' || language === 'hinglish') whisperLang = 'english';

  const result = await asr(floatSamples, {
    task: 'transcribe',
    ...(whisperLang ? { language: whisperLang } : {}),
  });

  let text = String(result?.text || '').trim();
  if (/^\[.*\]$|^\(.*\)$/.test(text)) {
    text = '';
  }
  return {
    provider: `local_whisper (${MODEL_ID})`,
    transcript: text,
  };
}
