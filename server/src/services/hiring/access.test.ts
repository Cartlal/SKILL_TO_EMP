import assert from 'node:assert/strict';
import { test } from 'node:test';
import { can, PERMISSIONS } from './hiringService.js';
import { csvCell, toCsv } from './reportService.js';

test('an interviewer can only give interview feedback', () => {
  assert.deepEqual(PERMISSIONS.interviewer, ['interviews.feedback']);
  assert.equal(can('interviewer', 'apps.write'), false);
  assert.equal(can('interviewer', 'offers.read'), false);
});

test('only a company admin manages the team and the company profile', () => {
  assert.equal(can('admin', 'team.manage'), true);
  for (const role of ['manager', 'recruiter', 'interviewer'] as const) {
    assert.equal(can(role, 'team.manage'), false);
    assert.equal(can(role, 'company.edit'), false);
  }
});

test('a recruiter can work applications but not send offers or delete jobs', () => {
  assert.equal(can('recruiter', 'apps.write'), true);
  assert.equal(can('recruiter', 'offers.send'), false);
  assert.equal(can('recruiter', 'jobs.delete'), false);
});

test('csv cells that start with a formula character are neutralised', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(toCsv([['x', 1], ['"q"', null]]), 'x,1\r\n"""q""",\r\n');
});
