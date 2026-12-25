import { ENV } from "@/config/env";
import { IPL_TEAMS } from "@/config/teams";
import type { MatchResultFixture } from "@/features/gameplay/resultFixtures";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function generateMatchResultPng(
  fixture: MatchResultFixture,
  options?: { isPractice?: boolean; isFriend?: boolean },
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  // Background & editorial scorebook card
  ctx.fillStyle = "#F5F2E9";
  ctx.fillRect(0, 0, 1200, 630);

  ctx.fillStyle = "#FCFAF4";
  ctx.fillRect(56, 48, 1088, 534);
  ctx.strokeStyle = "#D6D2C5";
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 48, 1088, 534);

  const [crest, userLogo, oppLogo] = await Promise.all([
    loadImage("/assets/brand/fanxi-crest.png"),
    loadImage(`/assets/teams/${fixture.userTeamId}.png`),
    loadImage(`/assets/teams/${fixture.opponentTeamId}.png`),
  ]);

  // Header branding
  if (crest) {
    ctx.drawImage(crest, 96, 82, 44, 44);
  }
  ctx.fillStyle = "#20251F";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(
    options?.isPractice
      ? "FanXI — Practice Match"
      : options?.isFriend
        ? "FanXI — Friendly Match"
        : "FanXI — Brain Cricket",
    crest ? 154 : 96,
    114,
  );

  ctx.fillStyle = "#65685F";
  ctx.font = "18px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(ENV.SITE_URL.replace(/^https?:\/\//, ""), 1104, 112);
  ctx.textAlign = "left";

  // Divider
  ctx.strokeStyle = "#D6D2C5";
  ctx.beginPath();
  ctx.moveTo(96, 146);
  ctx.lineTo(1104, 146);
  ctx.stroke();

  const userTeam =
    IPL_TEAMS.find((t) => t.id === fixture.userTeamId) ?? IPL_TEAMS[0]!;
  const oppTeam =
    IPL_TEAMS.find((t) => t.id === fixture.opponentTeamId) ?? IPL_TEAMS[1]!;

  const sameTeam = userTeam.id === oppTeam.id;
  const inn1 = fixture.innings[0];
  const inn2 = fixture.innings[1];
  const userInn = sameTeam
    ? undefined
    : inn1?.battingTeamId === userTeam.id
      ? inn1
      : inn2;
  const oppInn = sameTeam
    ? undefined
    : inn1?.battingTeamId === oppTeam.id
      ? inn1
      : inn2;
  const userScoreText = userInn
    ? `${userInn.runs}/${userInn.wickets} (${userInn.overs})`
    : `${fixture.teamStats[0].runs}/${fixture.teamStats[0].wicketsLost}`;
  const oppScoreText = oppInn
    ? `${oppInn.runs}/${oppInn.wickets} (${oppInn.overs})`
    : `${fixture.teamStats[1].runs}/${fixture.teamStats[1].wicketsLost}`;

  // Team logos & final scores
  if (userLogo) ctx.drawImage(userLogo, 180, 195, 110, 110);
  ctx.fillStyle = "#20251F";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(sameTeam ? `${userTeam.shortName} (You)` : userTeam.shortName, 235, 342);
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(userScoreText, 235, 395);

  ctx.fillStyle = "#65685F";
  ctx.font = "italic 28px Georgia, serif";
  ctx.fillText("vs", 600, 290);

  if (oppLogo) ctx.drawImage(oppLogo, 910, 195, 110, 110);
  ctx.fillStyle = "#20251F";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.fillText(sameTeam ? `${oppTeam.shortName} (Opp)` : oppTeam.shortName, 965, 342);
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(oppScoreText, 965, 395);

  // Result headline
  ctx.fillStyle =
    fixture.outcomeType === "victory"
      ? "#185440"
      : fixture.outcomeType === "defeat"
        ? "#AB422B"
        : "#20251F";
  ctx.font = "bold 36px Georgia, serif";
  ctx.fillText(fixture.headline, 600, 492);

  ctx.fillStyle = "#65685F";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText("Pick your team. Face a rival fan. Play cricket with your knowledge.", 600, 540);
  ctx.textAlign = "left";

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG"));
    }, "image/png");
  });
}
