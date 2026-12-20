import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import type { DeviceReport } from 'shared';
import { canonical } from '../../lib/canonical.js';
import { computeFlags, LIMITS } from './flags.js';
import { publicKeyFromRaw, reportFitsAttempt, reportSignatureValid } from './report.js';

const report: DeviceReport = {
  v: 1, deviceId: '0123456789abcdef', attemptId: 'att1', startedAt: 1_000_000, endedAt: 1_600_000,
  blockedCategories: [], blockedScans: 0, focusLostCount: 0, focusLostMs: 0
};

function deviceKey() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = (publicKey.export({ format: 'jwk' }) as { x: string }).x;
  return { raw, sign: (r: DeviceReport) => sign(null, Buffer.from(canonical(r)), privateKey).toString('base64url') };
}

test('focus and camera signals each raise their own plain-language flag', () => {
  const base = { type: 'mcq', secondsTaken: 30 };
  assert.deepEqual(computeFlags({ ...base, signals: { fullscreenExits: 1, cameraOn: true, faceMissingCount: 1, multiFaceCount: 0, lookAwayCount: 3 } }), []);
  assert.equal(computeFlags({ ...base, signals: { fullscreenExits: LIMITS.fullscreenExits } }).length, 1);
  assert.equal(computeFlags({ ...base, signals: { cameraOn: false } }).length, 1);
  assert.equal(computeFlags({ ...base, signals: { faceMissingCount: LIMITS.faceMissingCount } }).length, 1);
  assert.equal(computeFlags({ ...base, signals: { faceMissingMs: LIMITS.faceMissingMs } }).length, 1);
  assert.equal(computeFlags({ ...base, signals: { multiFaceCount: LIMITS.multiFaceCount } }).length, 1);
  assert.equal(computeFlags({ ...base, signals: { lookAwayCount: LIMITS.lookAwayCount } }).length, 1);
});

test('a stored raw public key loads, and a wrong-length one does not', () => {
  assert.ok(publicKeyFromRaw(deviceKey().raw));
  assert.equal(publicKeyFromRaw('AAAA'), null);
  assert.equal(publicKeyFromRaw('not base64 at all !!'), null);
});

test('a report signed over its canonical JSON verifies, and any edit breaks it', () => {
  const k = deviceKey();
  const key = publicKeyFromRaw(k.raw)!;
  const sig = k.sign(report);
  assert.equal(reportSignatureValid(report, sig, key), true);
  assert.equal(reportSignatureValid({ ...report, blockedScans: 0, focusLostCount: 0, attemptId: 'att2' }, sig, key), false);
  assert.equal(reportSignatureValid(report, '%%%', key), false);
});

test('a signature from another device key is refused', () => {
  const a = deviceKey();
  const b = deviceKey();
  assert.equal(reportSignatureValid(report, a.sign(report), publicKeyFromRaw(b.raw)!), false);
});

test('the report must name this attempt and overlap its time window', () => {
  assert.equal(reportFitsAttempt(report, 'att1', 1_100_000, 1_500_000), true);
  assert.equal(reportFitsAttempt(report, 'other', 1_100_000, 1_500_000), false);
  assert.equal(reportFitsAttempt(report, 'att1', 9_000_000, 9_100_000), false);
  assert.equal(reportFitsAttempt({ ...report, endedAt: 10 }, 'att1', 0, 20), false);
});

test('a normal answer raises no flags', () => {
  assert.deepEqual(computeFlags({ type: 'code', secondsTaken: 240, signals: { pasteCount: 0, tabSwitches: 1 } }), []);
});

test('fast answers, big pastes and screen leaving are each flagged in plain words', () => {
  assert.equal(computeFlags({ type: 'code', secondsTaken: LIMITS.minCodeSeconds - 1 }).length, 1);
  assert.equal(computeFlags({ type: 'mcq', secondsTaken: 30, signals: { largestPaste: LIMITS.largestPaste } }).length, 1);
  assert.equal(computeFlags({ type: 'mcq', secondsTaken: 30, signals: { blurMs: LIMITS.blurMs } }).length, 1);
});

test('blocked programs in a desktop report are named by category, not program', () => {
  const flags = computeFlags({ type: 'code', secondsTaken: 200, report: { ...report, blockedScans: 2, blockedCategories: ['screen-share'] } });
  assert.deepEqual(flags, ['Blocked programs were running: screen-share']);
});

test('the stronger camera signals are flagged in plain words and below the limit stay quiet', () => {
  const quiet = computeFlags({ type: 'code', secondsTaken: 200, signals: { gazeAwayCount: LIMITS.gazeAwayCount - 1, handAnomalyCount: LIMITS.handAnomalyCount - 1 } });
  assert.deepEqual(quiet, []);
  const flags = computeFlags({
    type: 'code',
    secondsTaken: 200,
    signals: { gazeAwayCount: LIMITS.gazeAwayCount, handAnomalyCount: LIMITS.handAnomalyCount, deviceSeenCount: 1, cameraBlockedCount: 1 }
  });
  assert.equal(flags.length, 4);
  assert.ok(flags.every((f) => !/reject|fail|cheat/i.test(f)));
});
