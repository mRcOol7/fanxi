import type {
  PracticeCategoryAvailability,
  PracticePublicState,
  PracticeSetupRequest,
} from "@fanxi/shared";
import { ENV } from "@/config/env";
import type { PublicStrategy } from "@/utils/calculators";

async function parseJsonOrThrow<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    let message = fallback;
    try {
      const data = (await res.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function fetchPracticeAvailability(): Promise<
  PracticeCategoryAvailability[]
> {
  const res = await fetch(`${ENV.API_URL}/api/practice/availability`, {
    cache: "no-store",
  });
  const data = await parseJsonOrThrow<{
    categories: PracticeCategoryAvailability[];
  }>(res, "Unable to fetch category availability");
  return data.categories;
}

export async function fetchActivePractice(): Promise<PracticePublicState | null> {
  const res = await fetch(`${ENV.API_URL}/api/practice/active`, {
    credentials: "include",
    cache: "no-store",
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState | null }>(
    res,
    "Unable to check active practice match",
  );
  return data.match;
}

export async function startPracticeMatch(
  config: PracticeSetupRequest,
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/start`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify(config),
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to start practice match",
  );
  return data.match;
}

export async function callPracticeToss(
  matchId: string,
  side: "heads" | "tails",
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/${matchId}/toss`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ side }),
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to call toss",
  );
  return data.match;
}

export async function submitPracticeTossDecision(
  matchId: string,
  choice: "bat" | "bowl",
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(
    `${ENV.API_URL}/api/practice/${matchId}/toss-decision`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ choice }),
    },
  );
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to submit toss decision",
  );
  return data.match;
}

export async function advancePracticeMatch(
  matchId: string,
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/${matchId}/advance`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to advance match",
  );
  return data.match;
}

export async function selectPracticeStrategy(
  matchId: string,
  strategy: PublicStrategy,
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/${matchId}/strategy`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ strategy }),
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to select strategy",
  );
  return data.match;
}

export async function submitPracticeAnswer(
  matchId: string,
  tempId: string,
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/${matchId}/answer`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ tempId }),
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to submit answer",
  );
  return data.match;
}

export async function tickPracticeMatch(
  matchId: string,
  csrfToken: string,
): Promise<PracticePublicState> {
  const res = await fetch(`${ENV.API_URL}/api/practice/${matchId}/tick`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
  });
  const data = await parseJsonOrThrow<{ match: PracticePublicState }>(
    res,
    "Unable to sync match state",
  );
  return data.match;
}

export async function abandonPracticeMatch(
  matchId: string,
  csrfToken: string,
): Promise<void> {
  await fetch(`${ENV.API_URL}/api/practice/${matchId}`, {
    method: "DELETE",
    credentials: "include",
    headers: { "x-csrf-token": csrfToken },
  });
}
