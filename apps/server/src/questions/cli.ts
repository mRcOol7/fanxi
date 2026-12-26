import path from "path";
import { disconnectPostgres, prisma } from "../config/database";
import { ensureCategoriesAndSources } from "./categories";
import { importCricsheetDirectory } from "./cricsheet.importer";
import { importQuestionsFromFile } from "./file.importer";
import { generateMathBatch } from "./math.generator";
import { importFromOpenTdb } from "./opentdb.importer";
import { generateReasoningBatch } from "./reasoning.generator";
import { getQuestionBankStats } from "./stats";
import { recordImportBatch, saveQuestionCandidate } from "./store";
import { runBulkExpansion } from "./expand";
import { verifyQuestionBank } from "./verifier";
import { auditQuestionDuplicates } from "./duplicates";
import {
  exportProductionQuestions,
  importProductionQuestions,
} from "./production-transfer";

async function runSeed(): Promise<void> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();

  // 1. Seed curated original & expansion questions
  const originalPath = path.resolve(__dirname, "data", "original-questions.json");
  const originalSummary = await importQuestionsFromFile(originalPath, "original");
  console.log(
    `Original bank: imported=${originalSummary.imported}, duplicate=${originalSummary.duplicate}, rejected=${originalSummary.rejected}`,
  );

  const expansionPath = path.resolve(__dirname, "data", "expansion-questions.json");
  const expansionSummary = await importQuestionsFromFile(expansionPath, "original");
  console.log(
    `Expansion bank: imported=${expansionSummary.imported}, duplicate=${expansionSummary.duplicate}, rejected=${expansionSummary.rejected}`,
  );

  // 2. Seed deterministic math generator batch (30 per difficulty = 90 total)
  const mathCandidates = generateMathBatch(30, 202601);
  let imported = 0;
  let duplicate = 0;
  let rejected = 0;
  for (const candidate of mathCandidates) {
    const res = await saveQuestionCandidate(candidate, categoriesByName, sourcesByKey);
    if (res.outcome === "imported") imported += 1;
    else if (res.outcome === "duplicate") duplicate += 1;
    else rejected += 1;
  }
  await recordImportBatch(sourcesByKey.get("math")!, {
    batchKey: "math:seed:v1",
    imported,
    duplicate,
    rejected,
    status: "completed",
  });
  console.log(
    `Math generator: imported=${imported}, duplicate=${duplicate}, rejected=${rejected}`,
  );

  // 3. Seed deterministic reasoning generator batch (25 per difficulty = 75 total)
  const reasoningCandidates = generateReasoningBatch(25, 505101);
  let rImported = 0;
  let rDuplicate = 0;
  let rRejected = 0;
  for (const candidate of reasoningCandidates) {
    const res = await saveQuestionCandidate(candidate, categoriesByName, sourcesByKey);
    if (res.outcome === "imported") rImported += 1;
    else if (res.outcome === "duplicate") rDuplicate += 1;
    else rRejected += 1;
  }
  await recordImportBatch(sourcesByKey.get("original")!, {
    batchKey: "reasoning:seed:v1",
    imported: rImported,
    duplicate: rDuplicate,
    rejected: rRejected,
    status: "completed",
  });
  console.log(
    `Reasoning generator: imported=${rImported}, duplicate=${rDuplicate}, rejected=${rRejected}`,
  );
}

async function runImport(args: string[]): Promise<void> {
  const source = args[0] ?? "opentdb";

  if (source === "opentdb") {
    const amountArg = args[1] ? Number(args[1]) : 15;
    const summary = await importFromOpenTdb({ amountPerCategory: amountArg });
    console.log("OpenTDB import:", summary);
    return;
  }

  if (source === "cricsheet") {
    const dir = args[1] ?? path.resolve(process.cwd(), "data", "ipl_json");
    const maxMatches = args[2] ? Number(args[2]) : 50;
    const summary = await importCricsheetDirectory(dir, maxMatches);
    console.log("Cricsheet import:", summary);
    return;
  }

  if (source === "file") {
    const file = args[1];
    if (!file) {
      throw new Error("Usage: pnpm questions:import file <path-to-json-or-csv>");
    }
    const summary = await importQuestionsFromFile(file, "original");
    console.log("File import:", summary);
    return;
  }

  throw new Error(`Unknown import source: ${source}. Use opentdb | cricsheet | file`);
}

async function runStats(): Promise<void> {
  const stats = await getQuestionBankStats();
  console.log(JSON.stringify(stats, null, 2));
}

async function runReports(args: string[]): Promise<void> {
  const action = args[0];

  if (action === "resolve" || action === "dismiss") {
    const reportId = args[1];
    if (!reportId) {
      throw new Error(`Usage: pnpm questions:reports ${action} <reportId>`);
    }
    const nextStatus = action === "resolve" ? "resolved" : "dismissed";
    const updated = await prisma.questionReport.update({
      where: { id: reportId },
      data: {
        status: nextStatus,
        resolvedAt: new Date(),
      },
    });
    console.log(
      JSON.stringify({
        reportId: updated.id,
        status: updated.status,
        resolvedAt: updated.resolvedAt?.toISOString() ?? null,
      }),
    );
    return;
  }

  const reports = await prisma.questionReport.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "desc" },
    include: {
      question: {
        select: {
          text: true,
          options: {
            where: { isCorrect: true },
            select: { text: true },
          },
        },
      },
    },
  });

  const reporterCounts = await prisma.questionReport.groupBy({
    by: ["questionId"],
    _count: { playerId: true },
  });
  const countMap = new Map(
    reporterCounts.map((r) => [r.questionId, r._count.playerId]),
  );

  const formatted = reports.map((r) => ({
    reportId: r.id,
    question: r.question.text,
    correctAnswer: r.question.options[0]?.text ?? null,
    reason: r.reason,
    comment: r.comment,
    distinctReporters: countMap.get(r.questionId) ?? 1,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));

  console.log(JSON.stringify({ pendingCount: formatted.length, reports: formatted }, null, 2));
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === "seed") {
      await runSeed();
    } else if (command === "import") {
      await runImport(rest);
    } else if (command === "stats") {
      await runStats();
    } else if (command === "reports") {
      await runReports(rest);
    } else if (command === "expand") {
      const onlyArg = rest.find((a) => a.startsWith("--only="));
      const stages = onlyArg
        ? new Set(
            onlyArg
              .slice("--only=".length)
              .split(/[\s,]+/)
              .map((s) => s.trim())
              .filter(Boolean),
          )
        : undefined;
      await runBulkExpansion(stages);
    } else if (command === "verify") {
      const dryRun = rest.includes("--dry-run");
      const summary = await verifyQuestionBank({ dryRun });
      console.log(JSON.stringify(summary, null, 2));
    } else if (command === "duplicates") {
      const report = await auditQuestionDuplicates();
      console.log(JSON.stringify(report, null, 2));
    } else if (command === "export-production") {
      const outPath = rest[0];
      const res = await exportProductionQuestions(outPath);
      console.log(JSON.stringify(res, null, 2));
    } else if (command === "import-production") {
      const inPath = rest[0];
      const res = await importProductionQuestions(inPath);
      console.log(JSON.stringify(res, null, 2));
    } else {
      throw new Error(
        `Unknown command: ${command}. Use seed | import | stats | reports | expand | verify | duplicates | export-production | import-production`,
      );
    }
  } finally {
    await disconnectPostgres();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
