import { z } from 'zod';

/** Assurance behind one graded result. Context for recruiters; never changes a score or rank. */
export const integrityTierSchema = z.enum(['standard', 'secure']);
export type IntegrityTier = z.infer<typeof integrityTierSchema>;

/** What the browser or phone measured while the challenge was open. All optional: older clients send fewer. */
export const integritySignalsSchema = z
  .object({
    pasteCount: z.number().int().min(0),
    largestPaste: z.number().int().min(0),
    timeMs: z.number().int().min(0),
    tabSwitches: z.number().int().min(0),
    blurMs: z.number().int().min(0),
    keystrokes: z.number().int().min(0),
    corrections: z.number().int().min(0),
    longestPauseMs: z.number().int().min(0),
    pauseCount: z.number().int().min(0),
    /** Times the learner left full-screen mode while the challenge was open. */
    fullscreenExits: z.number().int().min(0),
    /** True when the camera ran for the attempt. Only counts are kept; no image ever leaves the device. */
    cameraOn: z.boolean(),
    /** Stretches where no face was seen, and their total length. */
    faceMissingCount: z.number().int().min(0),
    faceMissingMs: z.number().int().min(0),
    /** Stretches where more than one face was seen. */
    multiFaceCount: z.number().int().min(0),
    /** Stretches where the head was turned well away from the screen. */
    lookAwayCount: z.number().int().min(0),
    /** Stretches where the eyes pointed clearly off to the side or upward while the head faced the screen. */
    gazeAwayCount: z.number().int().min(0),
    /** Stretches with more than two hands in view, or a hand covering the face. */
    handAnomalyCount: z.number().int().min(0),
    /** Stretches where a phone or a book was held in view. */
    deviceSeenCount: z.number().int().min(0),
    /** Stretches where the camera saw nothing, as if the lens was covered. */
    cameraBlockedCount: z.number().int().min(0)
  })
  .partial();
export type IntegritySignals = z.infer<typeof integritySignalsSchema>;

/**
 * The report the desktop app signs at the end of an exam (see docs/DESKTOP_AND_INTEGRITY.md).
 * Field names and order must match `integrity-core` in desktop/, which signs the canonical JSON of this object.
 */
export const deviceReportSchema = z.object({
  v: z.literal(1),
  deviceId: z.string().length(16),
  attemptId: z.string(),
  startedAt: z.number().int().min(0),
  endedAt: z.number().int().min(0),
  blockedCategories: z.array(z.string()).max(20),
  blockedScans: z.number().int().min(0),
  focusLostCount: z.number().int().min(0),
  focusLostMs: z.number().int().min(0)
});
export type DeviceReport = z.infer<typeof deviceReportSchema>;

export const signedReportSchema = z.object({ report: deviceReportSchema, signature: z.string().min(1).max(200) });
export type SignedReport = z.infer<typeof signedReportSchema>;

/** POST /integrity/devices: register the desktop app's public key for the signed-in learner. */
export const registerDeviceBodySchema = z.object({
  deviceId: z.string().length(16),
  publicKey: z.string().min(40).max(50)
});
export const deviceSchema = z.object({ deviceId: z.string(), registeredAt: z.string() });
export const myDevicesSchema = z.object({ devices: z.array(deviceSchema) });
