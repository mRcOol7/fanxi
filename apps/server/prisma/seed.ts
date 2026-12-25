import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import path from "path";
import { IPL_TEAM_SEEDS, seedTeams } from "../src/config/teams.seed";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const prisma = new PrismaClient();

seedTeams(prisma)
  .then(() => {
    console.log(`Seeded ${IPL_TEAM_SEEDS.length} IPL teams.`);
  })
  .catch((err) => {
    console.error("Failed to seed IPL teams:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
