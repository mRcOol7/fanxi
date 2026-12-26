import type { QuestionDifficulty } from "@prisma/client";
import { ensureCategoriesAndSources } from "./categories";
import { recordImportBatch, saveQuestionCandidate, type ImportSummary } from "./store";
import { decodeHtmlEntities } from "./text";

const OPENTDB_BASE_URL = "https://opentdb.com";

const OPENTDB_CATEGORY_MAP: Array<{ otdbId: number; fanxiCategory: string }> = [
  { otdbId: 9, fanxiCategory: "General Knowledge" },
  { otdbId: 17, fanxiCategory: "Science" },
  { otdbId: 18, fanxiCategory: "Technology" },
  { otdbId: 21, fanxiCategory: "Sports" },
  { otdbId: 22, fanxiCategory: "Geography" },
  { otdbId: 23, fanxiCategory: "History" },
  { otdbId: 11, fanxiCategory: "Entertainment" },
  { otdbId: 12, fanxiCategory: "Entertainment" },
  { otdbId: 14, fanxiCategory: "Entertainment" },
];

interface OpenTdbResponse {
  response_code: number;
  results: Array<{
    category: string;
    type: string;
    difficulty: string;
    question: string;
    correct_answer: string;
    incorrect_answers: string[];
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(url: string, retries = 2): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "FanXI-QuestionImporter/0.1" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from OpenTDB`);
      }
      return (await response.json()) as T;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < retries) {
        await sleep(5500);
      }
    }
  }
  throw lastError ?? new Error("OpenTDB request failed");
}

async function requestSessionToken(): Promise<string | null> {
  try {
    const data = await fetchJsonWithRetry<{ response_code: number; token?: string }>(
      `${OPENTDB_BASE_URL}/api_token.php?command=request`,
      1,
    );
    return data.response_code === 0 && data.token ? data.token : null;
  } catch {
    return null;
  }
}

export interface OpenTdbImportOptions {
  amountPerCategory?: number;
  difficulty?: QuestionDifficulty;
  categoryName?: string;
  batchKey?: string;
}

export async function importFromOpenTdb(
  options: OpenTdbImportOptions = {},
): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get("opentdb")!;
  const amount = Math.min(50, Math.max(1, options.amountPerCategory ?? 20));
  const batchKey =
    options.batchKey ?? `opentdb:${options.categoryName ?? "all"}:${options.difficulty ?? "all"}:${new Date().toISOString().slice(0, 10)}`;

  const targets = options.categoryName
    ? OPENTDB_CATEGORY_MAP.filter((c) => c.fanxiCategory === options.categoryName)
    : OPENTDB_CATEGORY_MAP;

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;
  const errors: string[] = [];

  const token = await requestSessionToken();

  for (let i = 0; i < targets.length; i += 1) {
    const target = targets[i]!;
    if (i > 0 || token) {
      // OpenTDB rate limit: 1 request per 5 seconds per IP
      await sleep(5200);
    }

    const params = new URLSearchParams({
      amount: String(amount),
      type: "multiple",
      category: String(target.otdbId),
    });
    if (options.difficulty) {
      params.set("difficulty", options.difficulty);
    }
    if (token) {
      params.set("token", token);
    }

    try {
      const payload = await fetchJsonWithRetry<OpenTdbResponse>(
        `${OPENTDB_BASE_URL}/api.php?${params.toString()}`,
        2,
      );

      if (payload.response_code !== 0 && payload.response_code !== 1) {
        errors.push(`OpenTDB response_code=${payload.response_code} for cat=${target.otdbId}`);
        continue;
      }

      for (const item of payload.results ?? []) {
        if (item.type !== "multiple" || item.incorrect_answers.length !== 3) {
          rejected += 1;
          continue;
        }

        const difficulty: QuestionDifficulty =
          item.difficulty === "easy" || item.difficulty === "hard" ? item.difficulty : "medium";

        const correctAnswer = decodeHtmlEntities(item.correct_answer);
        const allOptions = [
          correctAnswer,
          ...item.incorrect_answers.map(decodeHtmlEntities),
        ];

        const result = await saveQuestionCandidate(
          {
            text: decodeHtmlEntities(item.question),
            category: target.fanxiCategory,
            difficulty,
            language: "en",
            options: allOptions,
            correctAnswer,
            explanation: null,
            sourceKey: "opentdb",
            sourceUrl: `${OPENTDB_BASE_URL}/api.php?category=${target.otdbId}`,
            license: "CC BY-SA 4.0",
            reviewStatus: "pending_review",
          },
          categoriesByName,
          sourcesByKey,
        );

        if (result.outcome === "imported") imported += 1;
        else if (result.outcome === "duplicate") duplicate += 1;
        else rejected += 1;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${target.fanxiCategory}: ${message}`);
    }
  }

  const status: ImportSummary["status"] =
    errors.length === 0
      ? "completed"
      : imported > 0 || duplicate > 0
        ? "partial"
        : "failed";

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status,
    errorMessage: errors.length > 0 ? errors.join(" | ") : undefined,
  };

  await recordImportBatch(sourceId, summary, {
    amountPerCategory: amount,
    difficulty: options.difficulty ?? "all",
    targets: targets.map((t) => t.fanxiCategory),
  });

  return summary;
}

export async function importOpenTdbBulkTarget(params: {
  categoryName: string;
  difficulty: QuestionDifficulty;
  needed: number;
  token?: string | null;
}): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get("opentdb")!;
  const batchKey = `opentdb-bulk:${params.categoryName}:${params.difficulty}:${new Date().toISOString().slice(0, 10)}`;
  const targets = OPENTDB_CATEGORY_MAP.filter(
    (c) => c.fanxiCategory === params.categoryName,
  );

  if (targets.length === 0 || params.needed <= 0) {
    return { batchKey, imported: 0, duplicate: 0, rejected: 0, status: "completed" };
  }

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;
  const errors: string[] = [];
  const token = params.token ?? (await requestSessionToken());

  for (const target of targets) {
    let exhausted = false;
    while (imported < params.needed && !exhausted) {
      await sleep(5300);
      const batchAmount = Math.min(50, Math.max(10, params.needed - imported));
      const qs = new URLSearchParams({
        amount: String(batchAmount),
        type: "multiple",
        category: String(target.otdbId),
        difficulty: params.difficulty,
      });
      if (token) qs.set("token", token);

      try {
        const payload = await fetchJsonWithRetry<OpenTdbResponse>(
          `${OPENTDB_BASE_URL}/api.php?${qs.toString()}`,
          2,
        );

        if (payload.response_code === 4 || payload.response_code === 1) {
          exhausted = true;
          break;
        }
        if (payload.response_code === 5) {
          await sleep(6000);
          continue;
        }
        if (payload.response_code !== 0 || !payload.results?.length) {
          exhausted = true;
          break;
        }

        for (const item of payload.results) {
          if (item.type !== "multiple" || item.incorrect_answers.length !== 3) {
            rejected += 1;
            continue;
          }
          const correctAnswer = decodeHtmlEntities(item.correct_answer);
          const allOptions = [
            correctAnswer,
            ...item.incorrect_answers.map(decodeHtmlEntities),
          ];
          const res = await saveQuestionCandidate(
            {
              text: decodeHtmlEntities(item.question),
              category: target.fanxiCategory,
              difficulty: params.difficulty,
              language: "en",
              options: allOptions,
              correctAnswer,
              explanation: null,
              sourceKey: "opentdb",
              sourceUrl: `${OPENTDB_BASE_URL}/api.php?category=${target.otdbId}`,
              license: "CC BY-SA 4.0",
              reviewStatus: "pending_review",
            },
            categoriesByName,
            sourcesByKey,
          );
          if (res.outcome === "imported") imported += 1;
          else if (res.outcome === "duplicate") duplicate += 1;
          else rejected += 1;
        }
      } catch (err) {
        errors.push(
          `${params.categoryName}/${params.difficulty}: ${err instanceof Error ? err.message : String(err)}`,
        );
        exhausted = true;
      }
    }
    if (imported >= params.needed) break;
  }

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status: errors.length === 0 ? "completed" : imported > 0 ? "partial" : "failed",
    errorMessage: errors.length > 0 ? errors.join(" | ") : undefined,
  };
  await recordImportBatch(sourceId, summary, {
    categoryName: params.categoryName,
    difficulty: params.difficulty,
    needed: params.needed,
  });
  return summary;
}
