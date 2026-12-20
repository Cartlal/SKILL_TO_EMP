import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import hi from './hi.json';
import kn from './kn.json';
import mr from './mr.json';

export type SupportedLang = 'en' | 'kn' | 'hi' | 'mr';

const SUPPORTED: readonly SupportedLang[] = ['en', 'kn', 'hi', 'mr'];

/** Reads the persisted UI language from localStorage, defaulting to English. */
export function readStoredLang(): SupportedLang {
  try {
    const raw = localStorage.getItem('lang');
    if (raw && (SUPPORTED as readonly string[]).includes(raw)) return raw as SupportedLang;
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  return 'en';
}

const initialLang = readStoredLang();
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    kn: { translation: kn },
    hi: { translation: hi },
    mr: { translation: mr }
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
});

export function setUiLanguage(lang: SupportedLang): void {
  try {
    localStorage.setItem('lang', lang);
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
  void i18n.changeLanguage(lang);
}

export default i18n;
