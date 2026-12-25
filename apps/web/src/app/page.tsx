"use client";

import { useState } from "react";
import { Footer } from "@/components/Footer";
import { GlobalRankings } from "@/components/GlobalRankings";
import { Header } from "@/components/Header";
import { InfoModal } from "@/components/InfoModal";
import { MatchControls } from "@/components/MatchControls";
import { TeamSelector } from "@/components/TeamSelector";
import { YourStatsSection } from "@/components/YourStatsSection";
import type {
  DifficultyLevel,
  InfoModalTopic,
  LanguageCode,
  QuizCategory,
} from "@/config/game";
import type { TeamId } from "@/config/teams";
import { useSocketStatus } from "@/hooks/useSocketStatus";

export default function HomePage() {
  const { status: socketStatus } = useSocketStatus();

  const [selectedTeamId, setSelectedTeamId] = useState<TeamId | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<QuizCategory>("Mixed");
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>("Standard");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 sm:px-6">
        <Header
          socketStatus={socketStatus}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          language={language}
          onChangeLanguage={setLanguage}
          onOpenModal={setModalTopic}
        />

        <main>
          {/* Main Heading */}
          <section className="border-b border-[#D6D2C5] py-4 sm:py-6">
            <h1 className="font-editorial text-2xl font-semibold leading-tight tracking-tight text-[#20251F] sm:text-3xl">
              Which IPL team has the smartest fans?
            </h1>
            <p className="mt-1.5 text-sm text-[#65685F] sm:text-base">
              Pick your team. Face a rival fan. Play cricket with your knowledge.
            </p>
          </section>

          <TeamSelector
            selectedTeamId={selectedTeamId}
            onSelectTeam={(team) => setSelectedTeamId(team.id)}
          />

          <MatchControls
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedDifficulty={selectedDifficulty}
            onSelectDifficulty={setSelectedDifficulty}
            onOpenModal={setModalTopic}
          />

          <YourStatsSection />

          <GlobalRankings selectedTeamId={selectedTeamId} />
        </main>

        <Footer onOpenModal={setModalTopic} />
      </div>

      <InfoModal topic={modalTopic} onClose={() => setModalTopic(null)} />
    </div>
  );
}
