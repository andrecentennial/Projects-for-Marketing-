// Languages the app speaks. Each name is written in its own language, so people can find
// theirs without reading English. Plain module (no React Native) so tests can import it.
// Order: Canada's official languages first, then by how many people in Ontario speak them.
export const LANGUAGES = [
  { code: 'en', name: 'English', english: 'English', locale: 'en-CA' },
  { code: 'fr', name: 'Français', english: 'French', locale: 'fr-CA' },
  { code: 'zh', name: '中文（简体）', english: 'Chinese (Simplified)', locale: 'zh-CN' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', english: 'Punjabi', locale: 'pa-IN' },
  { code: 'es', name: 'Español', english: 'Spanish', locale: 'es-US' },
  { code: 'tl', name: 'Tagalog', english: 'Tagalog', locale: 'fil-PH' },
];

// Phone language codes → ours. Filipino phones report "fil"; Chinese reports "zh".
const ALIASES = { fil: 'tl' };

/** First of the phone's preferred languages that we speak, else English. */
export function pickLanguage(codes = []) {
  for (const raw of codes) {
    const c = ALIASES[String(raw || '').toLowerCase()] ?? String(raw || '').toLowerCase();
    if (LANGUAGES.some((l) => l.code === c)) return c;
  }
  return 'en';
}

export const LANGUAGE_KEY = 'northroute.language.v1';
