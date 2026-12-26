export type SoundEffectKey =
  | "batHit"
  | "wicket"
  | "crowdFour"
  | "crowdSix"
  | "tick"
  | "toss";

/**
 * Sound playback is disabled in Phase 13.2.2; kept as a no-op stub
 * to avoid breaking existing gameplay call sites.
 */
class SoundManager {
  public preload(): void {}
  public unlock(): void {}
  public setEnabled(_enabled: boolean): void {}
  public isEnabled(): boolean {
    return false;
  }
  public play(_key: SoundEffectKey, _dedupeKey?: string): void {}
  public stopOne(_key: SoundEffectKey): void {}
  public stopAll(): void {}
}

export const soundManager = new SoundManager();
