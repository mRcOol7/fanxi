"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  APP_NAME,
  type MultiplayerMatchStatePayload,
} from "@fanxi/shared";
import { MatchResultCard } from "@/components/gameplay/MatchResultCard";
import type { TeamId } from "@/config/teams";
import type {
  InningsSummary,
  MatchResultFixture,
} from "@/features/gameplay/resultFixtures";
import {
  fetchHistoricalMatch,
  initAnonymousSession,
} from "@/services/player.service";

function toFixture(state: MultiplayerMatchStatePayload): MatchResultFixture {
  const final = state.finalResult!;
  const normalInnings: InningsSummary[] = state.completedInnings
    .filter((i) => i.superOverRound === 0)
    .map((i) => ({
      label: i.label,
      battingTeamId: i.battingTeamCode.toLowerCase() as TeamId,
      runs: i.runs,
      wickets: i.wickets,
      overs: i.overs,
      balls: i.balls.map((b) => ({
        ballNumber: b.ballNumber,
        overNotation: b.overNotation,
        questionText: b.questionText,
        strategy: b.strategy,
        userOutcome: b.userOutcome,
        opponentOutcome: b.opponentOutcome,
        correctAnswer: b.correctAnswer,
        explanation: b.explanation ?? "",
        resultLabel: b.resultLabel,
        updatedScore: b.updatedScore,
      })),
    }));

  const superOverInnings: InningsSummary[] = state.completedInnings
    .filter((i) => i.superOverRound > 0)
    .map((i) => ({
      label: i.label,
      battingTeamId: i.battingTeamCode.toLowerCase() as TeamId,
      runs: i.runs,
      wickets: i.wickets,
      overs: i.overs,
      balls: i.balls.map((b) => ({
        ballNumber: b.ballNumber,
        overNotation: b.overNotation,
        questionText: b.questionText,
        strategy: b.strategy,
        userOutcome: b.userOutcome,
        opponentOutcome: b.opponentOutcome,
        correctAnswer: b.correctAnswer,
        explanation: b.explanation ?? "",
        resultLabel: b.resultLabel,
        updatedScore: b.updatedScore,
      })),
    }));

  return {
    outcomeType: final.outcomeType,
    userTeamId: state.you.teamCode.toLowerCase() as TeamId,
    opponentTeamId: state.opponent.teamCode.toLowerCase() as TeamId,
    winnerTeamId: final.winnerTeamCode
      ? (final.winnerTeamCode.toLowerCase() as TeamId)
      : null,
    headline: final.headline,
    innings: normalInnings,
    superOverInnings:
      superOverInnings.length > 0 ? superOverInnings : undefined,
    teamStats: [
      {
        ...final.teamStats[0],
        teamId: final.teamStats[0].teamCode.toLowerCase() as TeamId,
      },
      {
        ...final.teamStats[1],
        teamId: final.teamStats[1].teamCode.toLowerCase() as TeamId,
      },
    ],
    superOverStats: final.superOverStats
      ? [
          {
            ...final.superOverStats[0],
            teamId: final.superOverStats[0].teamCode.toLowerCase() as TeamId,
          },
          {
            ...final.superOverStats[1],
            teamId: final.superOverStats[1].teamCode.toLowerCase() as TeamId,
          },
        ]
      : undefined,
  };
}

export default function HistoricalMatchDetailPage() {
  const params = useParams<{ matchId: string }>();
  const router = useRouter();
  const matchId = String(params.matchId ?? "");

  const [matchState, setMatchState] =
    useState<MultiplayerMatchStatePayload | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void initAnonymousSession()
      .then((sess) => {
        if (!active) return;
        setCsrfToken(sess.csrfToken);
        return fetchHistoricalMatch(matchId);
      })
      .then((res) => {
        if (!active || !res) return;
        setMatchState(res.match);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load archived match scorecard.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [matchId]);

  const fixture = useMemo(() => {
    if (!matchState?.finalResult) return null;
    return toFixture(matchState);
  }, [matchState]);

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <div className="flex items-center gap-3">
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Match History</span>
            </Link>
            <span className="text-[#D6D2C5]">/</span>
            <Link href="/" className="text-[#65685F] hover:text-[#20251F]">
              {APP_NAME}
            </Link>
          </div>
          <span className="text-[#65685F]">Archived Scorecard</span>
        </header>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#65685F]">
            Loading historical scorecard…
          </div>
        ) : error ? (
          <div className="border border-[#AB422B]/50 bg-[#FCFAF4] p-5 text-center space-y-3">
            <p className="text-xs text-[#AB422B]">{error}</p>
            <button
              type="button"
              onClick={() => router.push("/history")}
              className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1.5 text-xs font-medium text-[#20251F]"
            >
              Back to Match History
            </button>
          </div>
        ) : matchState && fixture ? (
          <MatchResultCard
            fixture={fixture}
            isPractice={false}
            isFriend={matchState.isFriendMatch}
            isRematch={matchState.matchType === "rematch"}
            ratingChanges={matchState.finalResult?.ratingChanges ?? null}
            teamContribution={matchState.finalResult?.teamContribution ?? null}
            youTeamCode={matchState.you.teamCode}
            opponentTeamCode={matchState.opponent.teamCode}
            matchId={matchState.matchId}
            csrfToken={csrfToken}
          />
        ) : null}
      </div>
    </div>
  );
}
