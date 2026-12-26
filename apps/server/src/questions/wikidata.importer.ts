import type { QuestionDifficulty } from "@prisma/client";
import { ensureCategoriesAndSources } from "./categories";
import {
  recordImportBatch,
  saveQuestionCandidate,
  type ImportSummary,
} from "./store";
import type { QuestionCandidate } from "./text";

const WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql";

interface SparqlBinding {
  [key: string]: { value: string };
}

async function queryWikidata(sparql: string): Promise<SparqlBinding[]> {
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(sparql)}`;
  const response = await fetch(url, {
    headers: {
      Accept: "application/sparql-results+json",
      "User-Agent": "FanXI-QuestionImporter/0.1 (educational quiz)",
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from Wikidata SPARQL`);
  }
  const data = (await response.json()) as {
    results?: { bindings?: SparqlBinding[] };
  };
  return data.results?.bindings ?? [];
}

function pickDistractors(correct: string, pool: string[]): string[] | null {
  const unique = [...new Set(pool.filter((x) => x && x !== correct))];
  if (unique.length < 3) return null;
  const shift =
    correct.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % unique.length;
  const rotated = [...unique.slice(shift), ...unique.slice(0, shift)];
  return rotated.slice(0, 3);
}

/**
 * Imports structured, CC0-licensed Indian GK facts from Wikidata SPARQL
 * (capitals, UNESCO heritage sites, national parks, rivers) as pending_review.
 */
export async function importIndianGkFromWikidata(): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get("original")!;
  const batchKey = `wikidata:indian-gk:${new Date().toISOString().slice(0, 10)}`;

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;
  const errors: string[] = [];
  const candidates: QuestionCandidate[] = [];

  try {
    // 1. Indian States & Union Territories -> Capitals (Easy)
    const stateRows = await queryWikidata(`
      SELECT DISTINCT ?stateLabel ?capitalLabel WHERE {
        { ?state wdt:P31 wd:Q12443800 . } UNION { ?state wdt:P31 wd:Q467745 . }
        ?state wdt:P17 wd:Q668 ;
               wdt:P36 ?capital .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      } LIMIT 60
    `);
    const capitalPool = stateRows
      .map((r) => r.capitalLabel?.value ?? "")
      .filter((v) => v && !v.startsWith("Q"));
    for (const row of stateRows) {
      const state = row.stateLabel?.value;
      const cap = row.capitalLabel?.value;
      if (!state || !cap || state.startsWith("Q") || cap.startsWith("Q")) continue;
      const dist = pickDistractors(cap, capitalPool);
      if (!dist) continue;
      candidates.push({
        text: `What is the capital of the Indian state or union territory of ${state}?`,
        category: "Indian GK",
        difficulty: "easy",
        options: [cap, ...dist],
        correctAnswer: cap,
        explanation: `${cap} is the capital of ${state}.`,
        sourceKey: "original",
        sourceUrl: WIKIDATA_SPARQL_URL,
        license: "CC0 1.0",
        reviewStatus: "pending_review",
      });
    }
  } catch (err) {
    errors.push(`states: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    // 2. Indian National Parks -> State (Medium / Hard)
    const parkRows = await queryWikidata(`
      SELECT DISTINCT ?parkLabel ?stateLabel WHERE {
        ?park wdt:P31 wd:Q46169 ;
              wdt:P17 wd:Q668 ;
              wdt:P131 ?state .
        ?state wdt:P31 wd:Q12443800 .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      } LIMIT 120
    `);
    const statePool = parkRows
      .map((r) => r.stateLabel?.value ?? "")
      .filter((v) => v && !v.startsWith("Q"));
    parkRows.forEach((row, idx) => {
      const park = row.parkLabel?.value;
      const state = row.stateLabel?.value;
      if (!park || !state || park.startsWith("Q") || state.startsWith("Q")) return;
      const dist = pickDistractors(state, statePool);
      if (!dist) return;
      const diff: QuestionDifficulty = idx % 2 === 0 ? "medium" : "hard";
      candidates.push({
        text: `In which Indian state is ${park} located?`,
        category: "Indian GK",
        difficulty: diff,
        options: [state, ...dist],
        correctAnswer: state,
        explanation: `${park} is situated in ${state}.`,
        sourceKey: "original",
        sourceUrl: WIKIDATA_SPARQL_URL,
        license: "CC0 1.0",
        reviewStatus: "pending_review",
      });
    });
  } catch (err) {
    errors.push(`parks: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    // 3. UNESCO World Heritage Sites in India -> State/Location (Medium / Hard)
    const heritageRows = await queryWikidata(`
      SELECT DISTINCT ?siteLabel ?locLabel WHERE {
        ?site wdt:P1435 wd:Q9259 ;
              wdt:P17 wd:Q668 ;
              wdt:P131 ?loc .
        ?loc wdt:P31 wd:Q12443800 .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      } LIMIT 80
    `);
    const locPool = heritageRows
      .map((r) => r.locLabel?.value ?? "")
      .filter((v) => v && !v.startsWith("Q"));
    heritageRows.forEach((row, idx) => {
      const site = row.siteLabel?.value;
      const loc = row.locLabel?.value;
      if (!site || !loc || site.startsWith("Q") || loc.startsWith("Q")) return;
      const dist = pickDistractors(loc, locPool);
      if (!dist) return;
      const diff: QuestionDifficulty = idx % 2 === 0 ? "medium" : "hard";
      candidates.push({
        text: `In which Indian state is the UNESCO World Heritage Site '${site}' located?`,
        category: "Indian GK",
        difficulty: diff,
        options: [loc, ...dist],
        correctAnswer: loc,
        explanation: `${site} is located in ${loc}.`,
        sourceKey: "original",
        sourceUrl: WIKIDATA_SPARQL_URL,
        license: "CC0 1.0",
        reviewStatus: "pending_review",
      });
    });
  } catch (err) {
    errors.push(`heritage: ${err instanceof Error ? err.message : String(err)}`);
  }

  for (const candidate of candidates) {
    const res = await saveQuestionCandidate(
      candidate,
      categoriesByName,
      sourcesByKey,
    );
    if (res.outcome === "imported") imported += 1;
    else if (res.outcome === "duplicate") duplicate += 1;
    else rejected += 1;
  }

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status: errors.length === 0 ? "completed" : imported > 0 ? "partial" : "failed",
    errorMessage: errors.length > 0 ? errors.join(" | ") : undefined,
  };

  await recordImportBatch(sourceId, summary, { candidates: candidates.length });
  return summary;
}
