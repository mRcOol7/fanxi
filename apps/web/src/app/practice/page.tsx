"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  APP_NAME,
  type PracticePublicState,
  type PracticeTeamScorecard,
} from "@fanxi/shared";
import { CoinTossOverlay } from "@/components/gameplay/CoinTossOverlay";
import {
  CricketGround,
  type GroundAnimationPreset,
} from "@/components/gameplay/CricketGround";
import { DeliveryHistory } from "@/components/gameplay/DeliveryHistory";
import { InningsTransitionCard } from "@/components/gameplay/InningsTransitionCard";
import { MatchResultCard } from "@/components/gameplay/MatchResultCard";
import { QuestionCard } from "@/components/gameplay/QuestionCard";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { StrategySelector } from "@/components/gameplay/StrategySelector";
import type { TeamId } from "@/config/teams";
import type {
  MatchResultFixture,
  TeamScorecardRow,
} from "@/features/gameplay/resultFixtures";
import {
  getVibrationPreference,
  setVibrationPreference,
} from "@/services/haptics.service";
import {
  initAnonymousSession,
  savePlayerPreferences,
} from "@/services/player.service";
import {
  abandonPracticeMatch,
  advancePracticeMatch,
  callPracticeToss,
  fetchActivePractice,
  selectPracticeStrategy,
  startPracticeMatch,
  submitPracticeAnswer,
  submitPracticeTossDecision,
  tickPracticeMatch,
} from "@/services/practice.service";
import { soundManager } from "@/services/sound.service";
import type { PublicStrategy } from "@/utils/calculators";
import { cn } from "@/utils/cn";

function mapResultToPreset(
  res: PracticePublicState["lastDeliveryResult"],
): GroundAnimationPreset {
  if (!res) return "idle";
  if (res.isWicket) return "wicket";
  if (res.runs === 6) return "six";
  if (res.runs === 4) return "four";
  if (res.runs === 3) return "triple";
  if (res.runs === 2) return "double";
  if (res.runs === 1) return "single";
  return "dot";
}

function toResultRow(row: PracticeTeamScorecard): TeamScorecardRow {
  return {
    teamId: row.teamCode as TeamId,
    runs: row.runs,
    ballsFaced: row.ballsFaced,
    wicketsLost: row.wicketsLost,
    wicketsTaken: row.wicketsTaken,
    fours: row.fours,
    sixes: row.sixes,
    dotBalls: row.dotBalls,
    strikeRate: row.strikeRate,
    bowlingEconomy: row.bowlingEconomy,
    correctAnswers: row.correctAnswers,
    incorrectAnswers: row.incorrectAnswers,
    timeouts: row.timeouts,
    accuracy: row.accuracy,
    strategies: row.strategies,
  };
}

function toMatchResultFixture(state: PracticePublicState): MatchResultFixture | null {
  if (!state.finalResult) return null;
  return {
    outcomeType: state.finalResult.outcomeType,
    winnerTeamId: state.finalResult.winnerTeamCode as TeamId | null,
    headline: state.finalResult.headline,
    userTeamId: state.userTeamCode as TeamId,
    opponentTeamId: state.opponentTeamCode as TeamId,
    innings: state.completedInnings.map((i) => ({
      label: i.label,
      battingTeamId: i.battingTeamCode as TeamId,
      runs: i.runs,
      wickets: i.wickets,
      overs: i.overs,
      balls: i.balls.map((b) => ({ ...b, explanation: b.explanation ?? "" })),
    })),
    ...(state.superOverInnings.length > 0
      ? {
          superOverInnings: state.superOverInnings.map((i) => ({
            label: i.label,
            battingTeamId: i.battingTeamCode as TeamId,
            runs: i.runs,
            wickets: i.wickets,
            overs: i.overs,
            balls: i.balls.map((b) => ({ ...b, explanation: b.explanation ?? "" })),
          })),
        }
      : {}),
    teamStats: [
      toResultRow(state.finalResult.teamStats[0]),
      toResultRow(state.finalResult.teamStats[1]),
    ],
    ...(state.finalResult.superOverStats
      ? {
          superOverStats: [
            toResultRow(state.finalResult.superOverStats[0]),
            toResultRow(state.finalResult.superOverStats[1]),
          ],
        }
      : {}),
  };
}

export default function PracticeMatchPage() {
  const router = useRouter();
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [match, setMatch] = useState<PracticePublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [animPreset, setAnimPreset] = useState<GroundAnimationPreset>("idle");
  const [animTrigger, setAnimTrigger] = useState(0);
  const [deliveryRevealed, setDeliveryRevealed] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [exitModalOpen, setExitModalOpen] = useState(false);

  const lastDeliveryIdRef = useRef<string | null>(null);

  useEffect(() => {
    soundManager.preload();
    setVibrationEnabled(getVibrationPreference());

    const handleGesture = () => soundManager.unlock();
    window.addEventListener("pointerdown", handleGesture, { once: true });
    window.addEventListener("keydown", handleGesture, { once: true });

    let active = true;
    async function hydrate() {
      try {
        const session = await initAnonymousSession();
        if (!active) return;
        setCsrfToken(session.csrfToken);
        setSoundEnabled(session.preferences.soundEnabled);
        soundManager.setEnabled(session.preferences.soundEnabled);

        const existing = await fetchActivePractice();
        if (!active) return;
        setMatch(existing);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load practice match.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void hydrate();

    return () => {
      active = false;
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("keydown", handleGesture);
      soundManager.stopAll();
    };
  }, []);

  // Trigger delivery animation when a new DELIVERY_RESULT arrives
  useEffect(() => {
    if (!match || match.phase !== "DELIVERY_RESULT" || !match.lastDeliveryResult) {
      return;
    }
    const delId = match.lastDeliveryResult.reveal.deliveryId;
    if (lastDeliveryIdRef.current === delId) return;
    lastDeliveryIdRef.current = delId;
    setDeliveryRevealed(false);
    setAnimPreset(mapResultToPreset(match.lastDeliveryResult));
    setAnimTrigger((k) => k + 1);
  }, [match]);

  // Countdown timer synced to server deadlineMs + periodic server tick for bot / deadlines
  useEffect(() => {
    if (!match || !csrfToken) return;
    if (match.phase === "MATCH_FINISHED") return;

    const updateCountdown = () => {
      if (!match.deadlineMs) {
        setSecondsLeft(0);
        return;
      }
      const remaining = Math.max(
        0,
        Math.ceil((match.deadlineMs - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    updateCountdown();

    const secTimer = window.setInterval(updateCountdown, 300);

    // Poll server tick while waiting on opponent / deadlines / auto-transitions
    const needsTick =
      match.phase === "TOSS_SELECTION" ||
      match.phase === "TOSS_DECISION" ||
      match.phase === "STRATEGY_SELECTION" ||
      match.phase === "QUESTION_ACTIVE" ||
      match.phase === "ANSWER_LOCKED";

    const pollTimer = needsTick
      ? window.setInterval(() => {
          void tickPracticeMatch(match.matchId, csrfToken)
            .then((next) => setMatch(next))
            .catch(() => {});
        }, 700)
      : undefined;

    return () => {
      window.clearInterval(secTimer);
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [match, csrfToken]);

  // Auto-advance short transition screens (INNINGS_START, INNINGS_BREAK, SUPER_OVER)
  useEffect(() => {
    if (!match || !csrfToken) return;
    if (
      match.phase !== "INNINGS_START" &&
      match.phase !== "INNINGS_BREAK" &&
      match.phase !== "SUPER_OVER"
    ) {
      return;
    }

    const delayMs = match.phase === "INNINGS_START" ? 2200 : 3500;
    const timer = window.setTimeout(() => {
      void advancePracticeMatch(match.matchId, csrfToken)
        .then((next) => {
          setAnimPreset("idle");
          setDeliveryRevealed(false);
          setMatch(next);
        })
        .catch(() => {});
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [match, csrfToken]);

  // Auto-advance after DELIVERY_RESULT animation completes
  useEffect(() => {
    if (!match || !csrfToken || match.phase !== "DELIVERY_RESULT" || !deliveryRevealed) {
      return;
    }
    const timer = window.setTimeout(() => {
      void advancePracticeMatch(match.matchId, csrfToken)
        .then((next) => {
          setAnimPreset("idle");
          setDeliveryRevealed(false);
          setMatch(next);
        })
        .catch(() => {});
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [match, csrfToken, deliveryRevealed]);

  // Countdown tick sound during final 3 seconds
  useEffect(() => {
    if (
      match?.phase === "QUESTION_ACTIVE" &&
      secondsLeft <= 3 &&
      secondsLeft >= 1
    ) {
      soundManager.play("tick");
    }
  }, [match?.phase, secondsLeft]);

  const handleToggleSound = async () => {
    soundManager.unlock();
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.setEnabled(next);
    if (csrfToken) {
      try {
        await savePlayerPreferences({ soundEnabled: next }, csrfToken);
      } catch {
        // ignore
      }
    }
  };

  const handleToggleVibration = () => {
    const next = !vibrationEnabled;
    setVibrationEnabled(next);
    setVibrationPreference(next);
  };

  const handleCallToss = async (side: "heads" | "tails") => {
    if (!match || !csrfToken) return;
    soundManager.unlock();
    soundManager.play("toss");
    const next = await callPracticeToss(match.matchId, side, csrfToken);
    setMatch(next);
  };

  const handleTossDecision = async (choice: "bat" | "bowl") => {
    if (!match || !csrfToken) return;
    const next = await submitPracticeTossDecision(match.matchId, choice, csrfToken);
    setMatch(next);
  };

  const handleSelectStrategy = async (strategy: PublicStrategy) => {
    if (!match || !csrfToken) return;
    const next = await selectPracticeStrategy(match.matchId, strategy, csrfToken);
    setMatch(next);
  };

  const handleSelectOption = async (idx: number) => {
    if (!match || !csrfToken || !match.question) return;
    const opt = match.question.options[idx];
    if (!opt) return;
    const next = await submitPracticeAnswer(match.matchId, opt.tempId, csrfToken);
    setMatch(next);
  };

  const handleRestartPractice = async (sameOpponent: boolean) => {
    if (!match || !csrfToken) return;
    soundManager.stopAll();
    const next = await startPracticeMatch(
      {
        opponentTeamCode: sameOpponent ? match.opponentTeamCode : "random",
        botDifficulty: match.botDifficulty,
        category: match.category,
        difficultyMode: match.difficultyMode,
      },
      csrfToken,
    );
    lastDeliveryIdRef.current = null;
    setAnimPreset("idle");
    setDeliveryRevealed(false);
    setMatch(next);
  };

  const handleConfirmExit = async () => {
    if (match && csrfToken) {
      await abandonPracticeMatch(match.matchId, csrfToken).catch(() => {});
    }
    soundManager.stopAll();
    router.push("/");
  };

  const handleContactOrImpact = useCallback(() => {
    setDeliveryRevealed(true);
  }, []);

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[720px] items-center justify-center bg-[#F5F2E9] px-4 text-sm text-[#65685F]">
        Loading practice match...
      </main>
    );
  }

  if (!match) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[720px] flex-col items-center justify-center bg-[#F5F2E9] px-4 text-center space-y-4">
        <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
          No Active Practice Match
        </h1>
        <p className="text-sm text-[#65685F]">
          {error ?? "Select your IPL team on the homepage to start an unranked practice match."}
        </p>
        <Link
          href="/"
          className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
        >
          Back to {APP_NAME}
        </Link>
      </main>
    );
  }

  const maxQuestionSeconds =
    match.innings.superOverRound > 0
      ? 8
      : match.difficultyMode === "Advanced"
        ? 15
        : 10;

  const isInningsTransition =
    match.phase === "INNINGS_START" ||
    match.phase === "INNINGS_BREAK" ||
    match.phase === "SUPER_OVER";

  const isActiveDelivery =
    match.phase === "STRATEGY_SELECTION" ||
    match.phase === "QUESTION_ACTIVE" ||
    match.phase === "ANSWER_LOCKED" ||
    match.phase === "DELIVERY_RESULT";

  const resultFixture = toMatchResultFixture(match);

  const prevInnings =
    match.completedInnings[match.completedInnings.length - 1];

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-3 py-3 sm:px-6 sm:py-5 space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5] pb-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                match.phase === "MATCH_FINISHED"
                  ? router.push("/")
                  : setExitModalOpen(true)
              }
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{APP_NAME}</span>
            </button>
            <span className="border border-[#185440]/40 bg-[#FCFAF4] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
              Unranked Practice · {match.botDifficulty}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleSound()}
              aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-2 py-1 text-xs text-[#20251F]"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#185440]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#65685F]" />
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleVibration}
              className={cn(
                "border px-2 py-1 text-xs",
                vibrationEnabled
                  ? "border-[#185440] bg-[#FCFAF4] text-[#185440]"
                  : "border-[#D6D2C5] bg-[#FCFAF4] text-[#65685F]",
              )}
            >
              Haptics
            </button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={match.phase}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            {(match.phase === "TOSS_SELECTION" || match.phase === "TOSS_DECISION") && (
              <CoinTossOverlay
                phase={
                  match.phase === "TOSS_SELECTION"
                    ? "toss_selection"
                    : "bat_bowl_selection"
                }
                selectedSide={match.toss.userCalledSide ?? "heads"}
                revealedSide={match.toss.revealedSide ?? "heads"}
                selectionTimerSeconds={secondsLeft}
                decisionTimerSeconds={secondsLeft}
                selectedBatBowl="bat"
                triggerKey={1}
                onSelectSide={(s) => void handleCallToss(s)}
                onSelectBatBowl={(c) => void handleTossDecision(c)}
              />
            )}

            {isInningsTransition && (
              <InningsTransitionCard
                kind={
                  match.phase === "INNINGS_BREAK"
                    ? "innings_break"
                    : match.phase === "SUPER_OVER"
                      ? "super_over"
                      : match.innings.target !== null
                        ? "target_chase"
                        : "first_innings"
                }
                battingTeamId={
                  (match.role === "batting"
                    ? match.userTeamCode
                    : match.opponentTeamCode) as TeamId
                }
                bowlingTeamId={
                  (match.role === "batting"
                    ? match.opponentTeamCode
                    : match.userTeamCode) as TeamId
                }
                firstInningsRuns={prevInnings?.runs ?? 0}
                firstInningsWickets={prevInnings?.wickets ?? 0}
                firstInningsOvers={prevInnings?.overs ?? "1.0"}
                fours={prevInnings?.fours ?? 0}
                sixes={prevInnings?.sixes ?? 0}
                target={match.innings.target ?? (prevInnings ? prevInnings.runs + 1 : 1)}
                countdownSeconds={secondsLeft}
              />
            )}

            {isActiveDelivery && (
              <>
                <ScoreboardBar
                  userTeamId={match.userTeamCode as TeamId}
                  opponentTeamId={match.opponentTeamCode as TeamId}
                  role={match.role}
                  runs={match.innings.runs}
                  wickets={match.innings.wickets}
                  ballsBowled={match.innings.ballsBowled}
                  target={match.innings.target}
                />

                <CricketGround
                  preset={animPreset}
                  triggerKey={animTrigger}
                  vibrationEnabled={vibrationEnabled}
                  onContactOrImpact={handleContactOrImpact}
                />

                <DeliveryHistory
                  deliveries={match.innings.deliveries.map((label, idx) => ({
                    ballNumber: idx + 1,
                    label,
                  }))}
                  latestBallIndex={match.innings.ballsBowled - 1}
                />

                {match.phase === "DELIVERY_RESULT" &&
                  deliveryRevealed &&
                  match.lastDeliveryResult && (
                    <div className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "font-editorial text-sm font-bold",
                          match.lastDeliveryResult.isWicket
                            ? "text-[#AB422B]"
                            : "text-[#185440]",
                        )}
                      >
                        {match.lastDeliveryResult.label}
                      </span>
                      <span className="text-[#65685F]">
                        {match.lastDeliveryResult.explanation}
                      </span>
                    </div>
                  )}

                <StrategySelector
                  role={match.role}
                  selectedStrategy={match.selectedStrategy ?? "balanced"}
                  defensiveLeft={match.innings.defensiveLeft}
                  timerSeconds={secondsLeft}
                  showTimer={match.phase === "STRATEGY_SELECTION"}
                  disabled={match.phase !== "STRATEGY_SELECTION"}
                  onSelectStrategy={(s) => void handleSelectStrategy(s)}
                />

                {match.question && (
                  <QuestionCard
                    category={match.question.category}
                    countdownSeconds={secondsLeft}
                    maxCountdownSeconds={maxQuestionSeconds}
                    showTimer={match.phase === "QUESTION_ACTIVE"}
                    questionText={match.question.questionText}
                    options={match.question.options.map((o) => o.text)}
                    correctIndex={
                      match.lastDeliveryResult
                        ? match.question.options.findIndex(
                            (o) =>
                              o.tempId ===
                              match.lastDeliveryResult?.reveal.correctOptionTempId,
                          )
                        : -1
                    }
                    explanation={match.lastDeliveryResult?.reveal.explanation ?? ""}
                    phase={
                      match.phase === "QUESTION_ACTIVE"
                        ? "question_active"
                        : match.phase === "ANSWER_LOCKED"
                          ? "answer_locked"
                          : "delivery_result"
                    }
                    answerStatus={
                      match.phase === "DELIVERY_RESULT"
                        ? "answer_revealed"
                        : match.userAnswerLocked
                          ? "waiting_for_opponent"
                          : "thinking"
                    }
                    lockedOptionIndex={
                      match.lockedOptionTempId
                        ? match.question.options.findIndex(
                            (o) => o.tempId === match.lockedOptionTempId,
                          )
                        : null
                    }
                    opponentAnswered={match.opponentAnswered}
                    resultSummary={match.lastDeliveryResult?.explanation ?? ""}
                    onSelectOption={(idx) => void handleSelectOption(idx)}
                  />
                )}
              </>
            )}

            {match.phase === "MATCH_FINISHED" && resultFixture && (
              <MatchResultCard
                fixture={resultFixture}
                isPractice={true}
                onPlayAgain={() => void handleRestartPractice(false)}
                onRematch={() => void handleRestartPractice(true)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Exit Confirmation Modal */}
      {exitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 p-4"
        >
          <div className="w-full max-w-sm border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#20251F]">
              Leave Practice Match?
            </h2>
            <p className="text-xs text-[#65685F]">
              Leaving now will discard this unranked practice match.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1.5 text-xs font-medium text-[#20251F]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmExit()}
                className="bg-[#AB422B] px-3 py-1.5 text-xs font-medium text-[#FCFAF4]"
              >
                Leave Match
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
