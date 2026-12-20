import type { SignedReport } from 'shared';
import { post } from './api';

export interface DesktopDeviceInfo {
  deviceId: string;
  publicKey: string;
  appVersion: string;
}

export interface BlockedProcess {
  category: string;
  name: string;
}

export interface ScanResult {
  blocked: BlockedProcess[];
}

export type UnlistenFn = () => void;

/** True only inside the Tauri 2 desktop exam wrapper; false in all regular browsers and PWAs. */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop()) throw new Error('Not running inside the desktop exam app');
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

async function tauriListen<T>(eventName: string, handler: (payload: T) => void): Promise<UnlistenFn> {
  if (!isDesktop()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  return listen<T>(eventName, (event) => handler(event.payload));
}

/** Reads the desktop installation's Ed25519 device id and public key, or null in a browser. */
export async function getDeviceInfo(): Promise<DesktopDeviceInfo | null> {
  if (!isDesktop()) return null;
  return tauriInvoke<DesktopDeviceInfo>('device_info');
}

/** Runs a one-off process name check against the exam blocklist before starting a challenge. */
export async function scanEnvironment(): Promise<ScanResult> {
  if (!isDesktop()) return { blocked: [] };
  return tauriInvoke<ScanResult>('scan_environment');
}

/** Starts exam mode for `attemptId` with background rescans every 5 seconds. `lock` false watches the attempt without full screen, always-on-top or the copy lock (the standard tier). */
export async function startExam(attemptId: string, lock = true): Promise<ScanResult> {
  return tauriInvoke<ScanResult>('start_exam', { attemptId, lock });
}

/** Exits fullscreen exam mode and returns the Ed25519-signed environment report. */
export async function endExam(): Promise<SignedReport> {
  return tauriInvoke<SignedReport>('end_exam');
}

export const onExamScan = (handler: (scan: ScanResult) => void): Promise<UnlistenFn> =>
  tauriListen<ScanResult>('exam://scan', handler);

export const onExamFocus = (handler: (focused: boolean) => void): Promise<UnlistenFn> =>
  tauriListen<boolean>('exam://focus', handler);

export const onExamCloseAttempt = (handler: () => void): Promise<UnlistenFn> =>
  tauriListen<null>('exam://close-attempt', () => handler());

const registeredUsers = new Set<string>();

/**
 * Registers the desktop installation's Ed25519 public key for the signed-in learner once per session.
 * Never throws: a transient registration error degrades gracefully to standard-tier attempts.
 */
export async function registerDesktopDeviceOnce(userKey: string): Promise<void> {
  if (!isDesktop() || registeredUsers.has(userKey)) return;
  try {
    const info = await getDeviceInfo();
    if (!info) return;
    await post('/integrity/devices', { deviceId: info.deviceId, publicKey: info.publicKey });
    registeredUsers.add(userKey);
  } catch (err) {
    console.warn('Desktop device key registration skipped', err);
  }
}
