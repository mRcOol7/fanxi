export type HapticPatternKey = "bat_contact" | "four" | "six" | "wicket";

const STORAGE_KEY = "fanxi_vibration_enabled";

const HAPTIC_PATTERNS: Record<HapticPatternKey, number | number[]> = {
  bat_contact: 20,
  four: 45,
  six: [45, 50, 75],
  wicket: 120,
};

export function isVibrationSupported(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function getVibrationPreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

export function setVibrationPreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage quota errors
  }
}

export function triggerHaptic(pattern: HapticPatternKey, enabled: boolean): void {
  if (!enabled || !isVibrationSupported()) return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[pattern]);
  } catch {
    // Gracefully ignore unsupported browser restrictions
  }
}
