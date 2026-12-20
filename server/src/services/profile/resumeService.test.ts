import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resumeReadiness, profileSchema } from 'shared';
import { matchesType } from './resumeService.js';
import { parseResumeText } from './localReader.js';

test('file type is checked against the first bytes, not the claimed name', () => {
  assert.equal(matchesType(Buffer.from('%PDF-1.7 rest'), 'application/pdf'), true);
  assert.equal(matchesType(Buffer.from('MZ not a pdf'), 'application/pdf'), false);
  assert.equal(matchesType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), true);
  assert.equal(matchesType(Buffer.from([0xff, 0xd8, 0xff]), 'image/png'), false);
});

test('an empty profile passes no readiness checks', () => {
  const r = resumeReadiness(profileSchema.parse({}), 0);
  assert.equal(r.score, 0);
  assert.equal(r.checks.every((c) => !c.ok), true);
});

test('a complete profile passes every readiness check', () => {
  const p = profileSchema.parse({
    headline: 'Junior web developer',
    summary: 'Final year student who builds small web apps and wants a first developer job in Bengaluru.',
    education: [{ institution: 'Any College', degree: 'BE Computer Science', year: '2026' }],
    projects: [{ title: 'Shop inventory', description: 'Built an inventory app used by 3 shops with low stock alerts.', link: '' }],
    links: { github: 'https://github.com/asha-demo', linkedin: '', portfolio: '' }
  });
  assert.equal(resumeReadiness(p, 4).score, 100);
});

test('links must be full http addresses', () => {
  assert.equal(profileSchema.safeParse({ links: { github: 'javascript:alert(1)' } }).success, false);
});

import { projectsFromRepos } from './githubImport.js';

test('github repos become key facts only, and forks are left out', () => {
  const rows = [
    { name: 'shop-inventory', description: 'Stock tracker', html_url: 'https://github.com/asha/shop-inventory', language: 'JavaScript', fork: false, topics: ['express'] },
    { name: 'forked-lib', description: 'x', html_url: 'https://github.com/asha/forked-lib', language: 'Go', fork: true },
    { name: 'spoof', description: 'x', html_url: 'https://evil.example/asha/spoof', language: 'C', fork: false }
  ];
  const out = projectsFromRepos(rows, 'asha');
  assert.equal(out.length, 1);
  assert.deepEqual(out[0]?.languages, ['JavaScript', 'express']);
  assert.equal(out[0]?.source, 'github');
});

test('a non-list github reply gives no projects', () => {
  assert.deepEqual(projectsFromRepos({ message: 'Not Found' }, 'asha'), []);
});

const SAMPLE = [
  'Asha Rao', 'Junior web developer', 'asha@example.test | github.com/asharao', 'Summary',
  'Final-year student who builds small web products from the database to the screen, with a focus on clean code.',
  'Education', 'B.E. Computer Science, Sample Institute of Technology 2026', 'Projects',
  'Shop tracker', '- Stock app with low-stock alerts for 3 shops', 'Skills', 'Languages: Python, JavaScript | SQL'
].join('\n');

test('parseResumeText splits a resume into sections', () => {
  const r = parseResumeText(SAMPLE);
  assert.equal(r.readable, true);
  assert.equal(r.name, 'Asha Rao');
  assert.equal(r.links.github, 'https://github.com/asharao');
  assert.equal(r.education[0]?.year, '2026');
  assert.equal(r.projects[0]?.title, 'Shop tracker');
  assert.deepEqual(r.skills, ['Python', 'JavaScript', 'SQL']);
});

test('parseResumeText marks very short text as unreadable', () => {
  assert.equal(parseResumeText('hello').readable, false);
});
