import { SupportedLanguage } from '../types/dukaan';

export function formatRupees(amount: number, symbol = '₹'): string {
  const num = Number(amount || 0);
  const hasFraction = Math.abs(num % 1) > 0.001;
  return `${symbol}${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(num)}`;
}

export const LANGUAGE_OPTIONS: Array<{
  id: SupportedLanguage;
  nativeLabel: string;
  englishLabel: string;
  samplePhrase: string;
}> = [
  {
    id: 'ta',
    nativeLabel: 'தமிழ்',
    englishLabel: 'Tamil',
    samplePhrase: 'ரமேஷ் கிட்ட இருந்து 100 ரூபாய் வாங்கினேன்.',
  },
  {
    id: 'tanglish',
    nativeLabel: 'Tanglish',
    englishLabel: 'Tamil + English',
    samplePhrase: 'Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar.',
  },
  {
    id: 'hi',
    nativeLabel: 'हिन्दी',
    englishLabel: 'Hindi',
    samplePhrase: 'रमेश से 100 रुपये मिले।',
  },
  {
    id: 'hinglish',
    nativeLabel: 'Hinglish',
    englishLabel: 'Hindi + English',
    samplePhrase: 'Ramesh ko 2 kg chawal diya, 100 rupaye mile.',
  },
  {
    id: 'en',
    nativeLabel: 'English',
    englishLabel: 'English (India)',
    samplePhrase: 'Received 100 rupees from Ramesh.',
  },
  {
    id: 'auto',
    nativeLabel: 'Auto-Detect',
    englishLabel: 'Mixed Indian Languages',
    samplePhrase: 'Detects Tamil, Tanglish, Hindi, Hinglish & English automatically.',
  },
];

export const UI_STRINGS: Record<string, Record<string, string>> = {
  en: {
    tapToSpeak: 'Tap to Speak',
    listening: 'Listening… Tap to Stop',
    processing: 'Understanding command…',
    speaking: 'Speaking response…',
    todaySales: "Today's Sales",
    pendingCredit: 'Pending Credit',
    lowStock: 'Low Stock',
    moneyCollected: 'Money Collected',
    expenses: 'Expenses',
    estimatedProfit: 'Est. Profit',
    typeFallbackPlaceholder: 'Or type a voice command (e.g., Ramesh ku 2 kg arisi...)',
    send: 'Process',
    saveThis: 'Save this?',
    confirmSave: 'Confirm & Save',
    cancel: 'Cancel',
    edit: 'Edit',
    undoLast: 'Undo Last Entry',
  },
  ta: {
    tapToSpeak: 'பேச அழுத்தவும்',
    listening: 'கேட்கிறது… நிறுத்த அழுத்தவும்',
    processing: 'புரிந்துகொள்கிறது…',
    speaking: 'பதில் சொல்கிறது…',
    todaySales: 'இன்றைய விற்பனை',
    pendingCredit: 'பாக்கி கடன்',
    lowStock: 'குறைந்த இருப்பு',
    moneyCollected: 'வசூலான பணம்',
    expenses: 'செலவுகள்',
    estimatedProfit: 'மதிப்பிடப்பட்ட லாபம்',
    typeFallbackPlaceholder: 'அல்லது இங்கே தட்டச்சு செய்யவும்…',
    send: 'செயலாக்கு',
    saveThis: 'சேமிக்கவா?',
    confirmSave: 'உறுதி & சேமி',
    cancel: 'ரத்து',
    edit: 'திருத்து',
    undoLast: 'கடைசி பதிவை நீக்கு',
  },
  hi: {
    tapToSpeak: 'बोलने के लिए दबाएं',
    listening: 'सुन रहा है… रोकने के लिए दबाएं',
    processing: 'आदेश समझा जा रहा है…',
    speaking: 'जवाब बोल रहा है…',
    todaySales: 'आज की बिक्री',
    pendingCredit: 'बाकी उधार',
    lowStock: 'कम स्टॉक',
    moneyCollected: 'प्राप्त नकदी',
    expenses: 'खर्च',
    estimatedProfit: 'अनुमानित लाभ',
    typeFallbackPlaceholder: 'या यहाँ लिखें (जैसे: रमेश से 100 रुपये मिले)…',
    send: 'भेजें',
    saveThis: 'सेव करें?',
    confirmSave: 'पुष्टि करें और सेव करें',
    cancel: 'रद्द करें',
    edit: 'बदलें',
    undoLast: 'पिछली प्रविष्टि रद्द करें',
  },
};

export function t(lang: SupportedLanguage, key: string): string {
  const bucket = lang === 'ta' ? UI_STRINGS.ta : lang === 'hi' ? UI_STRINGS.hi : UI_STRINGS.en;
  return bucket[key] || UI_STRINGS.en[key] || key;
}
