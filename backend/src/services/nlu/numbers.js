/**
 * Multilingual Number Expression Parser
 * Supports digits, Tamil/Tanglish number words & fractions, Hindi/Hinglish, and English number words.
 * Financial amounts are never guessed when ambiguous.
 */

const EXACT_COMPOUNDS = [
  ['rendu nooru', 200],
  ['irunooru', 200],
  ['irunuru', 200],
  ['munnooru', 300],
  ['moondru nooru', 300],
  ['moonu nooru', 300],
  ['naanooru', 400],
  ['naalu nooru', 400],
  ['ainooru', 500],
  ['anju nooru', 500],
  ['aarunooru', 600],
  ['aaru nooru', 600],
  ['ezhunooru', 700],
  ['etnooru', 800],
  ['thollayiram', 900],
  ['rendu aayiram', 2000],
  ['moonu aayiram', 3000],
  ['anju aayiram', 5000],
  ['oru aayiram', 1000],
  ['do sau', 200],
  ['teen sau', 300],
  ['char sau', 400],
  ['chaar sau', 400],
  ['panch sau', 500],
  ['paanch sau', 500],
  ['chhe sau', 600],
  ['saat sau', 700],
  ['aath sau', 800],
  ['nau sau', 900],
  ['two hundred', 200],
  ['three hundred', 300],
  ['four hundred', 400],
  ['five hundred', 500],
  ['six hundred', 600],
  ['seven hundred', 700],
  ['eight hundred', 800],
  ['nine hundred', 900],
  ['one hundred', 100],
  ['ek sau', 100],
  ['oru nooru', 100],
  ['one thousand', 1000],
  ['ek hazaar', 1000],
  ['ek hajar', 1000],
  ['two thousand', 2000],
  ['do hazaar', 2000],
  ['five thousand', 5000],
  ['paanch hazaar', 5000],
  ['onnarai', 1.5],
  ['ondrarai', 1.5],
  ['rendarai', 2.5],
  ['arai', 0.5],
  ['ara', 0.5],
  ['kaal', 0.25],
  ['mukkal', 0.75],
  ['mukkaal', 0.75],
  ['aadha', 0.5],
  ['half', 0.5],
  ['dedh', 1.5],
  ['dhai', 2.5],
];

const UNICODE_NUMBER_WORDS = [
  ['இருநூறு', 200],
  ['முந்நூறு', 300],
  ['நானூறு', 400],
  ['ஐந்நூறு', 500],
  ['ஆயிரம்', 1000],
  ['நூறு', 100],
  ['ஐம்பது', 50],
  ['அம்பது', 50],
  ['இருபது', 20],
  ['பத்து', 10],
  ['ஒன்பது', 9],
  ['எட்டு', 8],
  ['ஏழு', 7],
  ['ஆறு', 6],
  ['ஐந்து', 5],
  ['அஞ்சு', 5],
  ['நான்கு', 4],
  ['நாலு', 4],
  ['மூன்று', 3],
  ['மூணு', 3],
  ['இரண்டு', 2],
  ['ரெண்டு', 2],
  ['ஒன்று', 1],
  ['ஒன்னு', 1],
  ['ஒரு', 1],
  ['ஒன்றரை', 1.5],
  ['ரெண்டரை', 2.5],
  ['அரை', 0.5],
  ['கால்', 0.25],
  ['முக்கால்', 0.75],
];

const SINGLE_WORDS = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, twentyfive: 25, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
  // Tanglish / Tamil
  oru: 1, onnu: 1, ondru: 1,
  rendu: 2, irandu: 2,
  munu: 3, moonu: 3, moondru: 3,
  naalu: 4, naangu: 4,
  anju: 5, aindhu: 5,
  aaru: 6,
  ezhu: 7,
  ettu: 8,
  onbadhu: 9,
  patthu: 10, pathu: 10,
  iruvadhu: 20,
  muppadhu: 30,
  naarpadhu: 40,
  aimbadhu: 50, ambadhu: 50,
  nooru: 100, nuru: 100,
  aayiram: 1000,
  // Hinglish / Hindi
  ek: 1,
  teen: 3,
  chaar: 4, char: 4,
  paanch: 5, panch: 5,
  chhe: 6, cheh: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  pandrah: 15,
  bees: 20,
  pachees: 25,
  tees: 30,
  chalis: 40,
  pachaas: 50, pachas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  nabbe: 90,
  sau: 100,
  hazaar: 1000, hajar: 1000,
};

/**
 * Normalizes regional number phrases in a string into digits for downstream parsing.
 * Example: "Ramesh kitta irundhu do sau rooba vanginen" -> "Ramesh kitta irundhu 200 rooba vanginen"
 */
export function replaceNumberWords(text) {
  let out = String(text || '');

  const digitMap = {
    '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  };
  out = out.replace(/[௦-௯०-९]/g, (ch) => digitMap[ch] || ch);

  // Unicode Tamil number words (avoiding JS \b which misses Tamil marks)
  for (const [phrase, val] of UNICODE_NUMBER_WORDS) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[\\s,.?!])${escaped}(?=$|[\\s,.?!])`, 'g');
    out = out.replace(re, `$1${val}`);
  }

  for (const [phrase, val] of EXACT_COMPOUNDS) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    out = out.replace(re, String(val));
  }

  // Handle "do" as Hindi 2 only when followed by currency/unit/product words
  out = out.replace(/\bdo\s+(kg|kilo|g|gm|gram|litre|liter|l|packet|packets|pkt|bottle|bar|piece|rupees|rs|rooba|ruba|rupaye|sau|hazaar)\b/gi, '2 $1');

  for (const [word, val] of Object.entries(SINGLE_WORDS)) {
    const re = new RegExp(`\\b${word}\\b`, 'gi');
    out = out.replace(re, String(val));
  }

  // Combine adjacent hundred/thousand multipliers like "2 100" -> "200"
  out = out.replace(/\b(\d+)\s+(100|1000)\b/g, (_, a, b) => String(Number(a) * Number(b)));

  return out;
}

export function extractMoneyMentions(normalizedText) {
  const results = [];
  const str = String(normalizedText || '');
  const re = /(?:₹|rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|roobai|rooba|rubaai|ruba|rupaye|rupaiye|rupiya|ரூபாய்|ரூபா|रुपये|रुपए|INR)/gi;
  let match;
  while ((match = re.exec(str)) !== null) {
    const num = Number(match[1] ?? match[2]);
    if (Number.isFinite(num)) {
      const ctxStart = Math.max(0, match.index - 28);
      const ctxEnd = Math.min(str.length, match.index + match[0].length + 40);
      results.push({
        amount: num,
        index: match.index,
        raw: match[0],
        beforeText: str.slice(ctxStart, match.index).toLowerCase(),
        afterText: str.slice(match.index, ctxEnd).toLowerCase(),
        contextText: str.slice(ctxStart, ctxEnd).toLowerCase(),
      });
    }
  }
  return results;
}
