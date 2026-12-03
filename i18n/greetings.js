export const GREETINGS = {
  en: 'Hello', es: 'Hola', fr: 'Bonjour', de: 'Hallo', it: 'Ciao', pt: 'Olá', nl: 'Hallo', sv: 'Hej', da: 'Hej', no: 'Hei', fi: 'Hei', is: 'Halló',
  pl: 'Cześć', cs: 'Ahoj', sk: 'Ahoj', hu: 'Szia', ro: 'Salut', bg: 'Здравей', ru: 'Привет', uk: 'Привіт', be: 'Прывітанне', sr: 'Здраво', mk: 'Здраво', bs: 'Zdravo',
  hr: 'Bok', sl: 'Živjo', sq: 'Përshëndetje', mt: 'Bongu', el: 'Γεια σου', tr: 'Merhaba', az: 'Salam', kk: 'Сәлем', uz: 'Salom', mn: 'Сайн уу', hy: 'Բարև', ka: 'გამარჯობა',
  ar: 'مرحبا', he: 'שלום', fa: 'سلام', ur: 'سلام', hi: 'नमस्ते', mr: 'नमस्कार', bn: 'নমস্কার', gu: 'નમસ્તે', pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', ta: 'வணக்கம்', te: 'నమస్కారం', ne: 'नमस्ते',
  si: 'ආයුබෝවන්', th: 'สวัสดี', vi: 'Xin chào', id: 'Halo', ms: 'Hai', fil: 'Kumusta', km: 'សួស្តី', lo: 'ສະບາຍດີ', my: 'မင်္ဂလာပါ', ja: 'こんにちは', ko: '안녕하세요', zh: '你好',
  sw: 'Habari', zu: 'Sawubona', am: 'ሰላም', af: 'Hallo', ca: 'Hola', gl: 'Ola', eu: 'Kaixo', ga: 'Dia duit', cy: 'Helo', lt: 'Labas', lv: 'Sveiki', et: 'Tere'
};
const aliases = { iw: 'he', in: 'id', nb: 'no', nn: 'no', tl: 'fil', 'zh-hans': 'zh', 'zh-cn': 'zh', 'zh-sg': 'zh', 'zh-hant': 'zh', 'zh-tw': 'zh', 'zh-hk': 'zh' };
export function getGreeting(langCode) {
  const tag = String(langCode || '').trim().toLowerCase().replace(/_/g, '-').replace(/^a\./, '').split('.')[0];
  const base = tag.split('-')[0];
  return GREETINGS[aliases[tag] || tag] || GREETINGS[aliases[base] || base] || null;
}
