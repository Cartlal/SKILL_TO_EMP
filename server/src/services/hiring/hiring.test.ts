import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** The few matchers these tests use, on top of node:assert. */
function expect(actual: unknown) {
  const base = {
    toBe: (v: unknown) => assert.equal(actual, v),
    toEqual: (v: unknown) => assert.deepEqual(actual, v),
    toBeNull: () => assert.equal(actual, null),
    toBeGreaterThan: (v: number) => assert.ok((actual as number) > v, `${String(actual)} > ${v}`),
    toBeLessThan: (v: number) => assert.ok((actual as number) < v, `${String(actual)} < ${v}`),
    toBeCloseTo: (v: number, d = 2) => assert.ok(Math.abs((actual as number) - v) < 10 ** -d / 2 + 0.5, `${String(actual)} ~ ${v}`),
    toMatch: (re: RegExp) => assert.match(String(actual), re),
    toHaveLength: (n: number) => assert.equal((actual as unknown[]).length, n)
  };
  return base;
}
const objectContaining = undefined;
void objectContaining;
import { checkTransition } from './pipeline.js';
import { analyzeResume, docxText, experienceYears, sniff } from './resumeMatch.js';
import { generateQuestions } from './interviewBank.js';

const job = { title: 'Backend Developer', skills: [
  { skillId: 'S01', name: 'Python', aliases: ['python3'], minLevel: 2, must: true },
  { skillId: 'S02', name: 'SQL', aliases: ['mysql', 'postgres'], minLevel: 2, must: true },
  { skillId: 'S03', name: 'Docker', aliases: [], minLevel: 1, must: false }
], experienceMin: 1, experienceMax: 4, qualification: 'Bachelor degree' };

describe('pipeline transitions', () => {
  const accepted = { stage: 'shortlisted' as const, consent: 'accepted' as const };
  it('needs consent before interview stages', () => {
    expect(checkTransition({ stage: 'shortlisted', consent: 'none' }, 'interviewing', {}).code).toBe('NO_CONSENT');
    expect(checkTransition(accepted, 'interviewing', {}).ok).toBe(true);
  });
  it('asks for a reason and a confirmation to reject', () => {
    expect(checkTransition(accepted, 'rejected', {}).code).toBe('REASON_REQUIRED');
    expect(checkTransition(accepted, 'rejected', { reason: 'Not enough SQL' }).needsConfirm).toBe('reject');
    expect(checkTransition(accepted, 'rejected', { reason: 'Not enough SQL', confirm: true }).ok).toBe(true);
  });
  it('asks to confirm an offer and only hires after one', () => {
    expect(checkTransition({ stage: 'selected', consent: 'accepted' }, 'offered', {}).needsConfirm).toBe('offer');
    expect(checkTransition({ stage: 'selected', consent: 'accepted' }, 'offered', { confirm: true }).ok).toBe(true);
    expect(checkTransition({ stage: 'selected', consent: 'accepted' }, 'hired', {}).code).toBe('NEEDS_OFFER');
  });
  it('blocks declined, final and far-back moves and allows reopening', () => {
    expect(checkTransition({ stage: 'rejected', consent: 'declined' }, 'review', {}).code).toBe('DECLINED');
    expect(checkTransition({ stage: 'hired', consent: 'accepted' }, 'review', {}).code).toBe('FINAL');
    expect(checkTransition({ stage: 'selected', consent: 'accepted' }, 'review', {}).code).toBe('TOO_FAR_BACK');
    expect(checkTransition({ stage: 'rejected', consent: 'accepted' }, 'review', {}).ok).toBe(true);
    expect(checkTransition({ stage: 'review', consent: 'none' }, 'invited', {}).code).toBe('USE_INVITE');
  });
});

describe('resume analysis', () => {
  const resume = `Rahul Sharma\nrahul@example.test +91 98765 43210\nEducation\nB.Tech Computer Science, ABC College 2022\nSkills\nPython, SQL, Git\nExperience\n2 years of experience building APIs with Python and MySQL.\nProjects\nInventory API\n`;
  it('matches skills, explains the score and never rejects', () => {
    const r = analyzeResume(resume, job);
    assert.ok(['Python', 'SQL'].every((x) => r.matchedSkills.includes(x)));
    expect(r.missingNice).toEqual(['Docker']);
    expect(r.experience.verdict).toBe('meets');
    expect(r.education.verdict).toBe('meets');
    expect(r.score).toBeGreaterThan(70);
    expect(r.breakdown.reduce((a, p) => a + p.points, 0)).toBeCloseTo(r.score, 0);
    expect(r.disclaimer).toMatch(/recruiter decides/);
  });
  it('scores lower when must-haves are missing', () => {
    const r = analyzeResume('Anita\nSkills\nExcel, Word\nExperience\n6 years of experience in accounts.\n'.repeat(3), job);
    expect(r.missingMust).toEqual(['Python', 'SQL']);
    expect(r.experience.verdict).toBe('above');
    expect(r.score).toBeLessThan(40);
  });
  it('reads stated years only', () => {
    expect(experienceYears('over 3+ years of experience')).toBe(3);
    expect(experienceYears('no number here')).toBeNull();
  });
  it('identifies file types from their bytes', () => {
    expect(sniff(Buffer.from('%PDF-1.4 ...'))).toBe('pdf');
    expect(sniff(Buffer.from('MZ not an allowed file'))).toBeNull();
    expect(sniff(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]))).toBeNull();
    expect(docxText(Buffer.from('not a zip'))).toBe('');
  });
});

describe('interview questions', () => {
  it('is deterministic and spreads over skills', () => {
    const input = { role: 'Java Developer', level: 'junior' as const, type: 'technical' as const, skills: ['Java', 'SQL'], count: 6 };
    const a = generateQuestions(input);
    expect(a).toHaveLength(6);
    expect(generateQuestions(input)).toEqual(a);
    expect(a.some((q) => q.question.includes('Java'))).toBe(true);
    expect(a.some((q) => q.question.includes('SQL'))).toBe(true);
    expect(a.every((q) => q.guide && q.criteria.length > 0)).toBe(true);
  });
  it('covers the non-technical types', () => {
    for (const type of ['hr', 'behavioural', 'situational', 'problem-solving'] as const) {
      expect(generateQuestions({ role: 'Analyst', level: 'mid', type, skills: [], count: 4 })).toHaveLength(4);
    }
  });
});
