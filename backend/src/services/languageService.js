/**
 * Language Detection Service
 * Detects Tamil, Tanglish, Hindi, Hinglish, English, and code-mixed speech.
 */

const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;

const TANGLISH_MARKERS = new Set([
  // Pronouns, postpositions, question words & verbs
  'ku', 'kku', 'ukku', 'kitta', 'kittai', 'irundhu', 'irundha', 'enaku', 'enakku', 'enakkum',
  'naan', 'naa', 'namakku', 'unga', 'ungaluku', 'avaru', 'avar', 'avaruku', 'ivaru', 'ivar',
  'avanga', 'ivanga', 'indha', 'andha', 'idhu', 'adhu', 'namma', 'kadai', 'kada', 'la', 'oda',
  'innikki', 'innaiku', 'innaikki', 'innaikku', 'naalai', 'nethu', 'netthu', 'ippo', 'aprom', 'apparam',
  'evlo', 'evalo', 'ethana', 'etthana', 'enna', 'edhu', 'yaaru', 'yaru', 'yaar', 'innum',
  'kadan', 'kanakku', 'kudukkala', 'kodukkala', 'kuduthaar', 'kuduthar', 'kudutha', 'kuduthen',
  'kuduthanga', 'koduthaar', 'thandhaar', 'thandhaanga', 'kudunga', 'kodunga', 'kudu',
  'thaanga', 'thanga', 'thaa', 'tharen', 'venum', 'vendum', 'venuma', 'podu', 'podunga', 'pottu',
  'pottukonga', 'potta', 'eduthuko', 'vaangiko', 'vanginen', 'vaanginen', 'vaangunen', 'vaanga',
  'ezhuthiko', 'eluthiko', 'ezhudhu', 'panna', 'pannu', 'pannunga', 'pannen', 'kattinen', 'katnen',
  'mattum', 'podhum', 'pothum', 'irukku', 'iruku', 'irukka', 'irukkaa', 'irukkudha', 'kidaikkuma',
  'illa', 'illai', 'illaya', 'adhigama', 'adhigam', 'jaasthi', 'jaasthiya', 'jaasthiyaa', 'kammi',
  'kammiya', 'vida', 'seekiram', 'romba', 'konjam', 'kooda', 'sethu', 'serthu', 'kadasila',
  'rooba', 'ruba', 'roobai', 'rubaai', 'rupay', 'aama', 'aamam', 'seri', 'sari', 'vendam', 'venda',
  'thappu', 'thappaa', 'pottuten', 'aachu', 'aayiduchu', 'aagum', 'viyaabaaram', 'vyabaram',
  'vasool', 'laabam', 'labam', 'selavu', 'vaadagai', 'kooli',
  // Honorifics
  'anna', 'akka', 'annachi', 'amma', 'appa', 'thambi',
  // Regional product & number words
  'arisi', 'pacharisi', 'pachai', 'puzhungal', 'ponni', 'samba', 'saapadu',
  'ennai', 'nallennai', 'samayal', 'samyal', 'paal', 'sarkarai', 'sakkarai', 'vellam',
  'paruppu', 'thuvaram', 'thooram', 'sambar', 'uppu', 'kalluppu', 'maavu', 'godhumai', 'kothumai',
  'soapu', 'thuvaikira', 'thuvaikkira', 'thuni', 'kulikkira', 'thool', 'thul',
  'arai', 'ara', 'kaal', 'mukkal', 'mukkaal', 'onnarai', 'ondrarai', 'rendarai',
  'oru', 'onnu', 'ondru', 'rendu', 'irandu', 'moonu', 'munu', 'moondru', 'naalu', 'naangu',
  'anju', 'aindhu', 'aaru', 'ezhu', 'ettu', 'onbadhu', 'patthu', 'pathu',
  'iruvadhu', 'muppadhu', 'naarpadhu', 'aimbadhu', 'nooru', 'nuru', 'irunooru', 'munnooru',
  'naanooru', 'ainooru', 'aayiram',
]);

const HINGLISH_MARKERS = new Set([
  'ko', 'se', 'ka', 'ki', 'ke', 'aaj', 'kal', 'kitna', 'kitne', 'kitni', 'kaun', 'kya',
  'udhar', 'baaki', 'baki', 'udhari', 'diya', 'diye', 'de', 'do', 'liya', 'liye', 'mila', 'mile',
  'sirf', 'bas', 'hai', 'hain', 'nahi', 'nahin', 'zyada', 'kam', 'rupaye', 'rupaiye', 'rupiya',
  'chawal', 'tel', 'doodh', 'chini', 'cheeni', 'dal', 'namak', 'aata', 'atta', 'kharcha', 'bikri',
  'haan', 'ji', 'theek', 'galti', 'hatao', 'kardo', 'chahiye', 'mujhe', 'bhaiya',
]);

export function detectLanguage(text, preferredLanguage = 'auto') {
  const raw = String(text || '').trim();
  if (!raw) {
    return {
      language: preferredLanguage === 'auto' ? 'en' : preferredLanguage,
      label: formatLanguageLabel(preferredLanguage === 'auto' ? 'en' : preferredLanguage),
      isMixed: false,
      scores: { ta: 0, tanglish: 0, hi: 0, hinglish: 0, en: 0 },
    };
  }

  const hasTamilScript = TAMIL_SCRIPT_RE.test(raw);
  const hasHindiScript = DEVANAGARI_SCRIPT_RE.test(raw);

  if (hasTamilScript && !hasHindiScript) {
    const hasLatin = /[a-zA-Z]{2,}/.test(raw);
    return {
      language: 'ta',
      label: hasLatin ? 'தமிழ் + English (Mixed)' : 'தமிழ்',
      isMixed: hasLatin,
      scores: { ta: 1, tanglish: 0, hi: 0, hinglish: 0, en: hasLatin ? 0.2 : 0 },
    };
  }

  if (hasHindiScript && !hasTamilScript) {
    const hasLatin = /[a-zA-Z]{2,}/.test(raw);
    return {
      language: 'hi',
      label: hasLatin ? 'हिन्दी + English (Mixed)' : 'हिन्दी',
      isMixed: hasLatin,
      scores: { ta: 0, tanglish: 0, hi: 1, hinglish: 0, en: hasLatin ? 0.2 : 0 },
    };
  }

  const tokens = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let tanglishHits = 0;
  let hinglishHits = 0;
  let englishHits = 0;

  for (const tok of tokens) {
    if (TANGLISH_MARKERS.has(tok)) tanglishHits += 1;
    if (HINGLISH_MARKERS.has(tok)) hinglishHits += 1;
    if (!TANGLISH_MARKERS.has(tok) && !HINGLISH_MARKERS.has(tok) && /^[a-z]+$/.test(tok)) {
      englishHits += 1;
    }
  }

  let language = 'en';
  if (tanglishHits > 0 && tanglishHits >= hinglishHits) {
    language = 'tanglish';
  } else if (hinglishHits > 0 && hinglishHits > tanglishHits) {
    language = 'hinglish';
  } else if (preferredLanguage && preferredLanguage !== 'auto') {
    if (tokens.length <= 2) {
      language = preferredLanguage;
    }
  }

  const isMixed =
    (tanglishHits > 0 && englishHits > 0) ||
    (hinglishHits > 0 && englishHits > 0) ||
    (tanglishHits > 0 && hinglishHits > 0);

  return {
    language,
    label: formatLanguageLabel(language, isMixed),
    isMixed,
    scores: {
      ta: hasTamilScript ? 1 : 0,
      tanglish: tanglishHits,
      hi: hasHindiScript ? 1 : 0,
      hinglish: hinglishHits,
      en: englishHits,
    },
  };
}

export function formatLanguageLabel(lang, isMixed = false) {
  switch (lang) {
    case 'ta':
      return isMixed ? 'தமிழ் (Mixed)' : 'தமிழ்';
    case 'tanglish':
      return isMixed ? 'Tanglish (Mixed)' : 'Tanglish';
    case 'hi':
      return isMixed ? 'हिन्दी (Mixed)' : 'हिन्दी';
    case 'hinglish':
      return isMixed ? 'Hinglish (Mixed)' : 'Hinglish';
    case 'en':
    default:
      return 'English';
  }
}
