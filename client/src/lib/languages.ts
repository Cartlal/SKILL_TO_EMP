export type UiLangCode = 'en' | 'kn' | 'hi' | 'mr';
export type VoiceLangCode = UiLangCode | 'ta' | 'te';

export interface LanguageOption {
  code: VoiceLangCode;
  nativeLabel: string;
  englishLabel: string;
  speechLocale: string;
  uiSupported: boolean;
}

/**
 * Decided UI languages are English, Kannada, Hindi and Marathi.
 * Additional Indian locales remain available as Web Speech recognition locales only.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English', speechLocale: 'en-IN', uiSupported: true },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishLabel: 'Kannada', speechLocale: 'kn-IN', uiSupported: true },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', speechLocale: 'hi-IN', uiSupported: true },
  { code: 'mr', nativeLabel: 'मराठी', englishLabel: 'Marathi', speechLocale: 'mr-IN', uiSupported: true },
  { code: 'ta', nativeLabel: 'தமிழ்', englishLabel: 'Tamil', speechLocale: 'ta-IN', uiSupported: false },
  { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu', speechLocale: 'te-IN', uiSupported: false }
];

export const UI_LANGUAGES: readonly LanguageOption[] = SUPPORTED_LANGUAGES.filter((l) => l.uiSupported);

/** Maps a language code (`en`, `kn`, `hi`) to its Web Speech API BCP-47 locale (`en-IN`, `kn-IN`, `hi-IN`). */
export function getSpeechLocale(code: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.speechLocale ?? 'en-IN';
}

export function isUiLang(code: string): code is UiLangCode {
  return code === 'en' || code === 'kn' || code === 'hi' || code === 'mr';
}
