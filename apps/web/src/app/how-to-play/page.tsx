"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { APP_NAME } from "@fanxi/shared";
import { Footer } from "@/components/Footer";
import { GuidedTutorial } from "@/components/GuidedTutorial";
import { InfoModal } from "@/components/InfoModal";
import { ScoringCalculator } from "@/components/ScoringCalculator";
import { TargetCalculator } from "@/components/TargetCalculator";
import {
  SCORING_MATRIX,
  type InfoModalTopic,
} from "@/config/game";
import {
  initAnonymousSession,
  savePlayerPreferences,
} from "@/services/player.service";

const RULE_SECTIONS = [
  {
    title: "Team Selection & Anonymous Identity",
    body: "Pick your IPL franchise before playing. No registration, email, or nickname is required — your browser holds a secure anonymous session.",
  },
  {
    title: "Toss & Role Selection",
    body: "Each match begins with a server-controlled coin toss. The toss winner has 10 seconds to choose Batting or Bowling (defaults to Batting if time expires).",
  },
  {
    title: "Six Balls & Two Wickets",
    body: "Each normal innings lasts 1 over (6 legal deliveries) with 2 wickets in hand. An innings ends after 6 balls, 2 wickets, or as soon as the chasing team reaches the target.",
  },
  {
    title: "Batting & Bowling Simultaneously",
    body: "On every delivery, both players see the exact same question at the same time. The batter scores runs; the bowler tries to answer correctly to restrict runs or take a wicket.",
  },
  {
    title: "Three Batting Strategies",
    body: "Before seeing the question, the batter has 3 seconds to lock in Defensive (max 2 uses per normal innings), Balanced (unlimited, default on timeout), or Aggressive (unlimited).",
  },
  {
    title: "Target Chasing",
    body: "Target equals first innings runs + 1. Roles reverse for the second innings, and the match ends immediately when the chasing player reaches the target.",
  },
  {
    title: "Super Overs & Draws",
    body: "Tied normal scores trigger a Super Over: 3 balls per innings, 1 wicket, 1 Defensive use, and an 8-second timer, with alternating batting order. Up to 3 Super Overs can be played before a draw is declared.",
  },
  {
    title: "Timers & Timeouts",
    body: "Standard questions allow 10 seconds, Advanced allow 15 seconds, and Super Over deliveries allow 8 seconds. Timeouts count as incorrect answers, and response speed does not change runs.",
  },
  {
    title: "Ranked vs Friendly Matches",
    body: "Ranked matches contribute to your personal rating and global IPL franchise standings, and lock your chosen franchise for the monthly Asia/Kolkata season. Friendly matches do not lock your team or affect rankings.",
  },
] as const;

export default function HowToPlayPage() {
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [tutorialCompleted, setTutorialCompleted] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);

  useEffect(() => {
    let active = true;
    initAnonymousSession()
      .then((data) => {
        if (!active) return;
        setCsrfToken(data.csrfToken);
        setTutorialCompleted(data.preferences.tutorialCompleted);
      })
      .catch(() => {
        // Page remains fully usable offline.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCompleteTutorial = async () => {
    setTutorialCompleted(true);
    if (!csrfToken) {
      setSaveNotice("Completed locally for this view.");
      return;
    }
    try {
      const res = await savePlayerPreferences({ tutorialCompleted: true }, csrfToken);
      setTutorialCompleted(res.preferences.tutorialCompleted);
      setSaveNotice("Tutorial completion saved to your browser profile.");
    } catch {
      setSaveNotice("Could not reach server to save completion.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] sm:px-[4%] xl:px-[5%]">
        <header className="border-b border-[#D6D2C5] py-3">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to {APP_NAME}</span>
            </Link>

            <div className="flex items-center gap-2">
              <img
                src="/assets/brand/fanxi-crest.png"
                alt={`${APP_NAME} crest`}
                className="h-6 w-6 object-contain"
              />
              <span className="font-editorial text-lg font-bold text-[#20251F]">
                {APP_NAME}
              </span>
            </div>
          </div>
        </header>

        <main className="space-y-8 py-6">
          {/* Intro */}
          <section className="border-b border-[#D6D2C5] pb-6">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#20251F] sm:text-3xl">
                  How to Play Brain Cricket
                </h1>
                <p className="mt-1.5 text-sm text-[#65685F]">
                  One over. Two wickets. Outthink a rival fan ball by ball.
                </p>
              </div>
              <img
                src="/assets/illustrations/brain-cricket-emblem.png"
                alt="Brain Cricket illustration"
                className="h-20 w-auto shrink-0 object-contain sm:h-24"
              />
            </div>
          </section>

          {/* Guided Tutorial */}
          <section aria-labelledby="tutorial-heading">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="tutorial-heading"
                className="font-editorial text-xl font-semibold text-[#20251F]"
              >
                Guided Tutorial (Optional)
              </h2>
              {saveNotice && (
                <span className="text-xs text-[#185440]">{saveNotice}</span>
              )}
            </div>
            <GuidedTutorial
              tutorialCompleted={tutorialCompleted}
              onComplete={handleCompleteTutorial}
            />
          </section>

          {/* Scoring Matrix & Interactive Calculator */}
          <section aria-labelledby="scoring-heading" className="space-y-4">
            <div>
              <h2
                id="scoring-heading"
                className="font-editorial text-xl font-semibold text-[#20251F]"
              >
                Scoring Matrix &amp; Calculator
              </h2>
              <p className="mt-0.5 text-xs text-[#65685F]">
                Test any Batter, Bowler, and Strategy combination. W = Wicket.
              </p>
            </div>

            <ScoringCalculator />

            <div className="overflow-x-auto border border-[#D6D2C5] bg-[#FCFAF4]">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
                    <th className="px-3 py-2 font-semibold">Batter</th>
                    <th className="px-3 py-2 font-semibold">Bowler</th>
                    <th className="px-3 py-2 text-center font-semibold">Defensive</th>
                    <th className="px-3 py-2 text-center font-semibold">Balanced</th>
                    <th className="px-3 py-2 text-center font-semibold">Aggressive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6D2C5]">
                  {SCORING_MATRIX.map((row) => (
                    <tr key={`${row.batter}-${row.bowler}`}>
                      <td className="px-3 py-2 font-medium">{row.batter}</td>
                      <td className="px-3 py-2">{row.bowler}</td>
                      <td className="px-3 py-2 text-center font-semibold">{row.defensive}</td>
                      <td
                        className={`px-3 py-2 text-center font-semibold ${
                          row.balanced === "W" ? "text-[#AB422B]" : ""
                        }`}
                      >
                        {row.balanced}
                      </td>
                      <td
                        className={`px-3 py-2 text-center font-semibold ${
                          row.aggressive === "W" ? "text-[#AB422B]" : ""
                        }`}
                      >
                        {row.aggressive}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Target Calculator */}
          <section aria-labelledby="target-calc-heading" className="space-y-3">
            <div>
              <h2
                id="target-calc-heading"
                className="font-editorial text-xl font-semibold text-[#20251F]"
              >
                Target Calculator
              </h2>
              <p className="mt-0.5 text-xs text-[#65685F]">
                Calculate required runs, required rate, and match outcome during a chase.
              </p>
            </div>
            <TargetCalculator />
          </section>

          {/* Complete Rules Reference */}
          <section aria-labelledby="rules-reference-heading" className="space-y-3">
            <h2
              id="rules-reference-heading"
              className="font-editorial text-xl font-semibold text-[#20251F]"
            >
              Complete Rules
            </h2>
            <div className="divide-y divide-[#D6D2C5] border-y border-[#D6D2C5]">
              {RULE_SECTIONS.map((rule) => (
                <div key={rule.title} className="py-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#185440]">
                    {rule.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#20251F]">
                    {rule.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </main>

        <Footer onOpenModal={setModalTopic} />
      </div>

      <InfoModal topic={modalTopic} onClose={() => setModalTopic(null)} />
    </div>
  );
}
