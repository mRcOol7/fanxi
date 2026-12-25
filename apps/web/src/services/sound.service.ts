export type SoundEffectKey =
  | "batHit"
  | "wicket"
  | "crowdFour"
  | "crowdSix"
  | "tick"
  | "toss";

interface SoundSpec {
  src: string;
  volume: number;
}

const SOUND_SPECS: Record<SoundEffectKey, SoundSpec> = {
  batHit: { src: "/assets/sounds/bat-hit.wav", volume: 0.75 },
  wicket: { src: "/assets/sounds/wicket.wav", volume: 0.85 },
  crowdFour: { src: "/assets/sounds/crowd.wav", volume: 0.45 },
  crowdSix: { src: "/assets/sounds/crowd.wav", volume: 0.75 },
  tick: { src: "/assets/sounds/tick.wav", volume: 0.3 },
  toss: { src: "/assets/sounds/toss.wav", volume: 0.6 },
};

class SoundManager {
  private elements = new Map<SoundEffectKey, HTMLAudioElement>();
  private enabled = true;
  private unlocked = false;
  private preloaded = false;
  private recentDedupeKeys = new Set<string>();
  private lastPlayedAt = new Map<SoundEffectKey, number>();

  public preload(): void {
    if (this.preloaded || typeof window === "undefined") return;
    this.preloaded = true;

    for (const [key, spec] of Object.entries(SOUND_SPECS) as Array<
      [SoundEffectKey, SoundSpec]
    >) {
      const audio = new window.Audio(spec.src);
      audio.preload = "auto";
      audio.volume = spec.volume;
      this.elements.set(key, audio);
    }
  }

  public unlock(): void {
    if (this.unlocked || typeof window === "undefined") return;
    this.preload();
    this.unlocked = true;

    // Prime one audio element silently on user gesture so browsers allow subsequent playback
    const first = this.elements.get("tick");
    if (first) {
      const prevMuted = first.muted;
      first.muted = true;
      const playPromise = first.play();
      if (playPromise) {
        playPromise
          .then(() => {
            first.pause();
            first.currentTime = 0;
            first.muted = prevMuted;
          })
          .catch(() => {
            first.muted = prevMuted;
          });
      }
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!next) {
      this.stopAll();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public play(key: SoundEffectKey, dedupeKey?: string): void {
    if (!this.enabled || typeof window === "undefined") return;
    this.preload();

    if (dedupeKey) {
      if (this.recentDedupeKeys.has(dedupeKey)) return;
      this.recentDedupeKeys.add(dedupeKey);
      if (this.recentDedupeKeys.size > 60) {
        const firstKey = this.recentDedupeKeys.values().next().value;
        if (firstKey) this.recentDedupeKeys.delete(firstKey);
      }
    }

    const now = performance.now();
    const prev = this.lastPlayedAt.get(key) ?? 0;
    if (now - prev < 120) return;
    this.lastPlayedAt.set(key, now);

    // Prevent crowd overlap between Four and Six
    if (key === "crowdFour") this.stopOne("crowdSix");
    if (key === "crowdSix") this.stopOne("crowdFour");

    const audio = this.elements.get(key);
    if (!audio) return;

    audio.volume = SOUND_SPECS[key].volume;
    audio.currentTime = 0;
    const promise = audio.play();
    if (promise) {
      promise.catch(() => {
        // Ignore autoplay restrictions before first gesture
      });
    }
  }

  public stopOne(key: SoundEffectKey): void {
    const audio = this.elements.get(key);
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
  }

  public stopAll(): void {
    for (const audio of this.elements.values()) {
      audio.pause();
      audio.currentTime = 0;
    }
    this.recentDedupeKeys.clear();
  }
}

export const soundManager = new SoundManager();
