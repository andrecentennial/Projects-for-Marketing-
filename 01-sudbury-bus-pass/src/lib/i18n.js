import { getLocales } from 'expo-localization';
import { FR } from './fr';
import { ES } from './lang/es';
import { ZH } from './lang/zh';
import { PA } from './lang/pa';
import { TL } from './lang/tl';
import { LANGUAGES, pickLanguage } from './languages';

// The rider picks a language on first open (the phone's language is pre-selected) and can
// change it in Account. Anything without a translation falls back to English, never blank.
export { LANGUAGES };
const TABLES = { fr: FR, es: ES, zh: ZH, pa: PA, tl: TL };

let lang = 'en';
try { lang = pickLanguage(getLocales().map((l) => l.languageCode)); } catch { /* keep English */ }

const localeFor = (code) => LANGUAGES.find((l) => l.code === code)?.locale ?? 'en-CA';
export let locale = localeFor(lang);

/** The language the phone suggests (used to pre-select the picker). */
export const phoneLanguage = () => {
  try { return pickLanguage(getLocales().map((l) => l.languageCode)); } catch { return 'en'; }
};
export const getLanguage = () => lang;
/** Switch language for the whole app. Screens re-render because App re-keys on change. */
export function setLanguage(code) {
  if (!LANGUAGES.some((l) => l.code === code)) return;
  lang = code;
  locale = localeFor(code);
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

/** Translate an English phrase; anything without a translation stays in English. */
export const t = (s, vars) => fill((TABLES[lang] && TABLES[lang][s]) || s, vars);

export const money = (cents) => {
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format(cents / 100); }
  catch { return `$${(cents / 100).toFixed(2)}`; }
};
export const day = (ms) => {
  try { return new Date(ms).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
  catch { return new Date(ms).toDateString(); }
};
export const when = (ms) => { try { return new Date(ms).toLocaleString(locale); } catch { return new Date(ms).toString(); } };
export const clock = (d) => { try { return d.toLocaleTimeString(locale); } catch { return d.toTimeString().slice(0, 8); } };

/** "Student (pending verification)" → "Étudiant (vérification en attente)" */
export const fare = (f = '') => {
  const m = /^(.*) \(pending verification\)$/.exec(f);
  return m ? t('{fare} (pending verification)', { fare: t(m[1]) }) : t(f);
};
