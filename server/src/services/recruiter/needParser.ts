/** Turns a recruiter's free-text need into filters by keyword (BACKEND_PLAN 6.6). Pure. */

export interface NeedVocab {
  skills: { _id: string; name: { en: string }; alsoCalled?: string[] | null }[];
  roles: { _id: string; title: string }[];
}

const LANGUAGES = ['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu', 'Marathi', 'Malayalam', 'Bengali', 'Urdu'];
const FILLER = /^(a|an|the|we|need|needs|want|looking|for|someone|who|can|with|and|or|good|strong|basic|some|junior|fresher|freshers?)$/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (text: string, term: string) => new RegExp(`(^|[^a-z0-9])${escape(term.toLowerCase())}([^a-z0-9]|$)`).test(text);

/**
 * Splits the need into phrases and matches each against skill names and synonyms, role titles
 * and language names. Phrases that match nothing come back as `unmatched`, so the screen can say
 * what it could not use (for example a location) instead of silently dropping it.
 */
export function parseNeed(need: string, vocab: NeedVocab) {
  const text = need.toLowerCase();
  const skills = new Map<string, number>();
  for (const s of vocab.skills) {
    const terms = [s.name.en, ...(s.alsoCalled ?? [])].filter((t) => t.length >= 2);
    if (terms.some((t) => has(text, t))) skills.set(s._id, /\b(strong|senior|expert|advanced)\b/.test(text) ? 3 : 2);
  }
  const workLanguages = LANGUAGES.filter((l) => has(text, l));
  const role = vocab.roles.find((r) => has(text, r.title.replace(/\s*\(.*\)/, '')));
  const matchedTerms = [
    ...vocab.skills.filter((s) => skills.has(s._id)).flatMap((s) => [s.name.en, ...(s.alsoCalled ?? [])]),
    ...workLanguages, ...(role ? [role.title.replace(/\s*\(.*\)/, '')] : [])
  ].map((t) => t.toLowerCase());
  const unmatched = need.split(/,|;|\.|\band\b|\bwho\b|\bwith\b|\bin\b(?=\s+[A-Z])/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 2 && !matchedTerms.some((t) => has(p.toLowerCase(), t)))
    .filter((p) => p.split(/\s+/).some((w) => !FILLER.test(w)));
  return {
    skills: [...skills].map(([skillId, minLevel]) => ({ skillId, minLevel })),
    workLanguages,
    suggestedRoleId: role?._id ?? null,
    unmatched
  };
}
