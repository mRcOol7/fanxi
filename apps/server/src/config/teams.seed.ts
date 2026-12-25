import type { PrismaClient } from "@prisma/client";

export const IPL_TEAM_SEEDS = [
  {
    code: "csk",
    shortName: "CSK",
    fullName: "Chennai Super Kings",
    logoPath: "/assets/teams/csk.png",
    primaryColor: "#F9CD05",
  },
  {
    code: "mi",
    shortName: "MI",
    fullName: "Mumbai Indians",
    logoPath: "/assets/teams/mi.png",
    primaryColor: "#004BA0",
  },
  {
    code: "rcb",
    shortName: "RCB",
    fullName: "Royal Challengers Bengaluru",
    logoPath: "/assets/teams/rcb.png",
    primaryColor: "#EC1C24",
  },
  {
    code: "kkr",
    shortName: "KKR",
    fullName: "Kolkata Knight Riders",
    logoPath: "/assets/teams/kkr.png",
    primaryColor: "#3A225D",
  },
  {
    code: "gt",
    shortName: "GT",
    fullName: "Gujarat Titans",
    logoPath: "/assets/teams/gt.png",
    primaryColor: "#1B2133",
  },
  {
    code: "rr",
    shortName: "RR",
    fullName: "Rajasthan Royals",
    logoPath: "/assets/teams/rr.png",
    primaryColor: "#EA1A85",
  },
  {
    code: "srh",
    shortName: "SRH",
    fullName: "Sunrisers Hyderabad",
    logoPath: "/assets/teams/srh.png",
    primaryColor: "#F26522",
  },
  {
    code: "dc",
    shortName: "DC",
    fullName: "Delhi Capitals",
    logoPath: "/assets/teams/dc.png",
    primaryColor: "#0078BC",
  },
  {
    code: "pbks",
    shortName: "PBKS",
    fullName: "Punjab Kings",
    logoPath: "/assets/teams/pbks.png",
    primaryColor: "#DD1F2D",
  },
  {
    code: "lsg",
    shortName: "LSG",
    fullName: "Lucknow Super Giants",
    logoPath: "/assets/teams/lsg.png",
    primaryColor: "#0057E2",
  },
] as const;

export async function seedTeams(prisma: PrismaClient): Promise<void> {
  for (const team of IPL_TEAM_SEEDS) {
    await prisma.team.upsert({
      where: { code: team.code },
      update: {
        shortName: team.shortName,
        fullName: team.fullName,
        logoPath: team.logoPath,
        primaryColor: team.primaryColor,
        isActive: true,
      },
      create: {
        code: team.code,
        shortName: team.shortName,
        fullName: team.fullName,
        logoPath: team.logoPath,
        primaryColor: team.primaryColor,
        isActive: true,
      },
    });
  }
}
