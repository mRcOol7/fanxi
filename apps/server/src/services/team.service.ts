import type { PublicTeam } from "@fanxi/shared";
import { prisma } from "../config/database";
import { IPL_TEAM_SEEDS, seedTeams } from "../config/teams.seed";

export async function ensureTeamsSeeded(): Promise<void> {
  const count = await prisma.team.count();
  if (count < IPL_TEAM_SEEDS.length) {
    await seedTeams(prisma);
  }
}

export async function listActiveTeams(): Promise<PublicTeam[]> {
  const teams = await prisma.team.findMany({
    where: { isActive: true },
    select: {
      code: true,
      shortName: true,
      fullName: true,
      logoPath: true,
      primaryColor: true,
      isActive: true,
    },
  });

  const orderMap = new Map<string, number>(
    IPL_TEAM_SEEDS.map((t, index) => [t.code, index]),
  );

  return teams.sort(
    (a, b) => (orderMap.get(a.code) ?? 99) - (orderMap.get(b.code) ?? 99),
  );
}
