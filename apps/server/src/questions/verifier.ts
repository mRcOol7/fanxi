import fs from "fs";
import path from "path";
import { prisma } from "../config/database";
import { decodeHtmlEntities, normalizeText } from "./text";

interface CricsheetInfo {
  dates?: string[];
  season?: string | number;
  venue?: string;
  city?: string;
  teams?: string[];
  player_of_match?: string[];
  outcome?: {
    winner?: string;
    eliminator?: string;
    result?: string;
    method?: string;
    by?: { runs?: number; wickets?: number };
  };
}

const FRANCHISE_ALIASES: Record<string, string> = {
  "delhi daredevils": "delhi capitals",
  "kings xi punjab": "punjab kings",
  "royal challengers bangalore": "royal challengers bengaluru",
  "rising pune supergiants": "rising pune supergiant",
};

function canonicalTeam(name: string): string {
  const n = normalizeText(name);
  return FRANCHISE_ALIASES[n] ?? n;
}

const INDIA_STATE_CAPITALS: Record<string, string> = {
  "andhra pradesh": "amaravati",
  "arunachal pradesh": "itanagar",
  assam: "dispur",
  bihar: "patna",
  chhattisgarh: "raipur",
  goa: "panaji",
  gujarat: "gandhinagar",
  haryana: "chandigarh",
  "himachal pradesh": "shimla",
  jharkhand: "ranchi",
  karnataka: "bengaluru",
  kerala: "thiruvananthapuram",
  "madhya pradesh": "bhopal",
  maharashtra: "mumbai",
  manipur: "imphal",
  meghalaya: "shillong",
  mizoram: "aizawl",
  nagaland: "kohima",
  odisha: "bhubaneswar",
  punjab: "chandigarh",
  rajasthan: "jaipur",
  sikkim: "gangtok",
  "tamil nadu": "chennai",
  telangana: "hyderabad",
  tripura: "agartala",
  "uttar pradesh": "lucknow",
  uttarakhand: "dehradun",
  "west bengal": "kolkata",
  chandigarh: "chandigarh",
  delhi: "new delhi",
  ladakh: "leh",
  lakshadweep: "kavaratti",
  puducherry: "puducherry",
};

function loadCricsheetIndex(dataset: "ipl" | "t20s"): Map<string, CricsheetInfo> {
  const dir = path.resolve(process.cwd(), ".cache", "cricsheet", dataset);
  const index = new Map<string, CricsheetInfo>();
  if (!fs.existsSync(dir)) return index;

  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    try {
      const parsed = JSON.parse(
        fs.readFileSync(path.join(dir, file), "utf8"),
      ) as { info?: CricsheetInfo };
      const info = parsed.info;
      if (!info?.dates?.length || !info.teams || info.teams.length !== 2) continue;
      const date = info.dates[0]!;
      const season = String(info.season ?? date.slice(0, 4));
      const key = `${season}|${info.teams[0]}|${info.teams[1]}|${date}`;
      index.set(key, info);
    } catch {
      // skip malformed file
    }
  }
  return index;
}

function verifyArithmeticQuestion(
  text: string,
  correctText: string,
): boolean | null {
  const numCorrect = Number(correctText);
  if (!Number.isFinite(numCorrect)) return null;

  let m = /^What is (\d+) \+ (\d+)\?$/.exec(text);
  if (m) return Number(m[1]) + Number(m[2]) === numCorrect;

  m = /^What is (\d+) - (\d+)\?$/.exec(text);
  if (m) return Number(m[1]) - Number(m[2]) === numCorrect;

  m = /^What is (\d+) × (\d+)\?$/.exec(text);
  if (m) return Number(m[1]) * Number(m[2]) === numCorrect;

  m = /^What is (\d+) ÷ (\d+)\?$/.exec(text);
  if (m) return Number(m[2]) !== 0 && Number(m[1]) / Number(m[2]) === numCorrect;

  m = /^What is (\d+)% of (\d+)\?$/.exec(text);
  if (m) return (Number(m[1]) * Number(m[2])) / 100 === numCorrect;

  return null;
}

function isAmbiguousOrOutdated(text: string): boolean {
  const lower = text.toLowerCase();
  if (
    /\b(currently|right now|at present|this year|as of today|who is the current)\b/.test(
      lower,
    )
  ) {
    return true;
  }
  return false;
}

export interface VerificationSummary {
  dryRun: boolean;
  scanned: number;
  approvedNow: number;
  rejectedNow: number;
  keptPending: number;
  htmlNormalized: number;
  cricsheetVerified: number;
  cricsheetRejected: number;
  wikidataVerified: number;
  mathChecked: number;
  mathFailed: number;
}

export async function verifyQuestionBank(options?: {
  dryRun?: boolean;
  batchSize?: number;
}): Promise<VerificationSummary> {
  const dryRun = Boolean(options?.dryRun);
  const iplIndex = loadCricsheetIndex("ipl");
  const t20Index = loadCricsheetIndex("t20s");

  const questions = await prisma.question.findMany({
    where: {
      isActive: true,
      reviewStatus: { in: ["approved", "pending_review"] },
    },
    include: {
      category: { select: { name: true } },
      source: { select: { type: true, name: true } },
      options: { orderBy: { sortOrder: "asc" } },
    },
  });

  const summary: VerificationSummary = {
    dryRun,
    scanned: questions.length,
    approvedNow: 0,
    rejectedNow: 0,
    keptPending: 0,
    htmlNormalized: 0,
    cricsheetVerified: 0,
    cricsheetRejected: 0,
    wikidataVerified: 0,
    mathChecked: 0,
    mathFailed: 0,
  };

  for (const q of questions) {
    // 1. Global structural & quality validation
    const cleanText = decodeHtmlEntities(q.text).trim().replace(/\s+/g, " ");
    const cleanOptions = q.options.map((o) => ({
      ...o,
      clean: decodeHtmlEntities(o.text).trim().replace(/\s+/g, " "),
    }));

    if (cleanText !== q.text || cleanOptions.some((o) => o.clean !== o.text)) {
      summary.htmlNormalized += 1;
      if (!dryRun) {
        await prisma.question.update({
          where: { id: q.id },
          data: { text: cleanText },
        });
        for (const o of cleanOptions) {
          if (o.clean !== o.text) {
            await prisma.questionOption.update({
              where: { id: o.id },
              data: { text: o.clean },
            });
          }
        }
      }
    }

    const correctOpts = cleanOptions.filter((o) => o.isCorrect);
    const uniqueNormOpts = new Set(cleanOptions.map((o) => normalizeText(o.clean)));
    const hasEmpty =
      cleanText.length < 8 || cleanOptions.some((o) => o.clean.length === 0);

    if (
      cleanOptions.length !== 4 ||
      correctOpts.length !== 1 ||
      uniqueNormOpts.size !== 4 ||
      hasEmpty
    ) {
      summary.rejectedNow += 1;
      if (!dryRun) {
        await prisma.question.update({
          where: { id: q.id },
          data: { reviewStatus: "rejected", isActive: false },
        });
      }
      continue;
    }

    const correctAns = correctOpts[0]!.clean;

    // Embedded answer check for non-math/non-reasoning/non-cricsheet factual questions
    if (
      q.category.name !== "Mathematics" &&
      q.category.name !== "Reasoning" &&
      q.source.type !== "cricsheet" &&
      correctAns.length >= 5
    ) {
      const escaped = correctAns.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(cleanText)) {
        summary.rejectedNow += 1;
        if (!dryRun) {
          await prisma.question.update({
            where: { id: q.id },
            data: { reviewStatus: "rejected", isActive: false },
          });
        }
        continue;
      }
    }

    // 2. Deterministic Math check
    if (q.category.name === "Mathematics") {
      const mathOk = verifyArithmeticQuestion(cleanText, correctAns);
      if (mathOk !== null) {
        summary.mathChecked += 1;
        if (!mathOk) {
          summary.mathFailed += 1;
          summary.rejectedNow += 1;
          if (!dryRun) {
            await prisma.question.update({
              where: { id: q.id },
              data: { reviewStatus: "rejected", isActive: false },
            });
          }
          continue;
        }
      }
    }

    if (q.reviewStatus === "approved") {
      continue;
    }

    // 3. Cricsheet independent verification (pending_review -> approved or rejected)
    if (q.source.type === "cricsheet") {
      const index = q.category.name === "IPL" ? iplIndex : t20Index;
      let verified = false;
      let matchedRecord = false;

      // Pattern A: Winner
      let m =
        /^Which team won the ([^ ]+) (?:IPL|T20 International) match between (.+) and (.+) on (\d{4}-\d{2}-\d{2})\?$/.exec(
          cleanText,
        );
      if (m) {
        const key = `${m[1]}|${m[2]}|${m[3]}|${m[4]}`;
        const info = index.get(key);
        if (info) {
          matchedRecord = true;
          const winner = info.outcome?.winner;
          const isNoResult = info.outcome?.result === "no result";
          const allCanonOpts = new Set(cleanOptions.map((o) => canonicalTeam(o.clean)));
          if (
            winner &&
            !isNoResult &&
            normalizeText(winner) === normalizeText(correctAns) &&
            allCanonOpts.size === 4
          ) {
            verified = true;
          }
        }
      }

      // Pattern B: Player of the Match
      if (!matchedRecord) {
        m =
          /^Who was named Player of the Match in the ([^ ]+) (?:IPL|T20 International) clash between (.+) and (.+) \((\d{4}-\d{2}-\d{2})\)\?$/.exec(
            cleanText,
          );
        if (m) {
          const key = `${m[1]}|${m[2]}|${m[3]}|${m[4]}`;
          const info = index.get(key);
          if (info) {
            matchedRecord = true;
            if (
              info.player_of_match?.length === 1 &&
              normalizeText(info.player_of_match[0]!) === normalizeText(correctAns)
            ) {
              verified = true;
            }
          }
        }
      }

      // Pattern C: Venue
      if (!matchedRecord) {
        m =
          /^Which venue hosted the ([^ ]+) (?:IPL|T20 International) match between (.+) and (.+) on (\d{4}-\d{2}-\d{2})\?$/.exec(
            cleanText,
          );
        if (m) {
          const key = `${m[1]}|${m[2]}|${m[3]}|${m[4]}`;
          const info = index.get(key);
          if (info) {
            matchedRecord = true;
            const expectedVenue =
              info.venue && info.city ? `${info.venue}, ${info.city}` : null;
            if (
              expectedVenue &&
              normalizeText(expectedVenue) === normalizeText(correctAns)
            ) {
              verified = true;
            }
          }
        }
      }

      if (verified) {
        summary.cricsheetVerified += 1;
        summary.approvedNow += 1;
        if (!dryRun) {
          await prisma.question.update({
            where: { id: q.id },
            data: { reviewStatus: "approved" },
          });
        }
      } else {
        summary.cricsheetRejected += 1;
        summary.rejectedNow += 1;
        if (!dryRun) {
          await prisma.question.update({
            where: { id: q.id },
            data: { reviewStatus: "rejected", isActive: false },
          });
        }
      }
      continue;
    }

    // 4. Wikidata Indian GK verification
    if (
      q.category.name === "Indian GK" &&
      q.sourceUrl === "https://query.wikidata.org/sparql"
    ) {
      const capMatch =
        /^What is the capital of the Indian state or union territory of (.+)\?$/.exec(
          cleanText,
        );
      if (capMatch) {
        const stateNorm = normalizeText(capMatch[1]!);
        const expectedCap = INDIA_STATE_CAPITALS[stateNorm];
        const ansNorm = normalizeText(correctAns);
        // Handle Bangalore/Bengaluru or New Delhi/Delhi aliases safely
        const matches =
          expectedCap &&
          (expectedCap === ansNorm ||
            (expectedCap === "bengaluru" && ansNorm === "bangalore") ||
            (expectedCap === "new delhi" && ansNorm === "delhi"));
        if (matches) {
          summary.wikidataVerified += 1;
          summary.approvedNow += 1;
          if (!dryRun) {
            await prisma.question.update({
              where: { id: q.id },
              data: { reviewStatus: "approved" },
            });
          }
          continue;
        }
      }
      // Parks & UNESCO sites remain pending_review unless individually verified
      summary.keptPending += 1;
      continue;
    }

    // 5. OpenTDB: reject ambiguous/outdated, keep factually unverified pending_review
    if (isAmbiguousOrOutdated(cleanText)) {
      summary.rejectedNow += 1;
      if (!dryRun) {
        await prisma.question.update({
          where: { id: q.id },
          data: { reviewStatus: "rejected", isActive: false },
        });
      }
      continue;
    }

    summary.keptPending += 1;
  }

  return summary;
}
