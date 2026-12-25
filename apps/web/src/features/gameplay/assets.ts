export const GAMEPLAY_ASSETS = {
  groundBg: "/assets/gameplay/ground-bg.png",
  pitch: "/assets/gameplay/pitch.png",
  ball: "/assets/gameplay/ball.png",
  wicketsStanding: "/assets/gameplay/wickets-standing.png",
  wicketsBreaking: "/assets/gameplay/wickets-breaking.png",
  tossCoin: "/assets/gameplay/toss-coin.png",
  effectFour: "/assets/gameplay/effect-four.png",
  effectSix: "/assets/gameplay/effect-six.png",
  batterIdle: "/assets/gameplay/batter-idle.png",
  batterDefensive: "/assets/gameplay/batter-defensive.png",
  batterBalanced: "/assets/gameplay/batter-balanced.png",
  batterAggressive: "/assets/gameplay/batter-aggressive.png",
  bowlerIdle: "/assets/gameplay/bowler-idle.png",
  bowlerRunup: "/assets/gameplay/bowler-runup.png",
  bowlerDelivery: "/assets/gameplay/bowler-delivery.png",
} as const;

export const SPRITE_SPECS = {
  batterIdle: { src: GAMEPLAY_ASSETS.batterIdle, frameCount: 4, durationMs: 220 },
  batterDefensive: { src: GAMEPLAY_ASSETS.batterDefensive, frameCount: 6, durationMs: 95 },
  batterBalanced: { src: GAMEPLAY_ASSETS.batterBalanced, frameCount: 6, durationMs: 90 },
  batterAggressive: { src: GAMEPLAY_ASSETS.batterAggressive, frameCount: 8, durationMs: 85 },
  bowlerIdle: { src: GAMEPLAY_ASSETS.bowlerIdle, frameCount: 4, durationMs: 220 },
  bowlerRunup: { src: GAMEPLAY_ASSETS.bowlerRunup, frameCount: 6, durationMs: 95 },
  bowlerDelivery: { src: GAMEPLAY_ASSETS.bowlerDelivery, frameCount: 6, durationMs: 90 },
  wicketsBreaking: {
    src: GAMEPLAY_ASSETS.wicketsBreaking,
    frameCount: 6,
    durationMs: 90,
    frameOffsets: [
      [0, 6],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ] as Array<[number, number]>,
  },
  tossCoin: { src: GAMEPLAY_ASSETS.tossCoin, frameCount: 6, durationMs: 110 },
} as const;

let preloaded = false;

export function preloadGameplayAssets(): void {
  if (preloaded || typeof window === "undefined") return;
  preloaded = true;
  for (const src of Object.values(GAMEPLAY_ASSETS)) {
    const img = new window.Image();
    img.src = src;
  }
}
