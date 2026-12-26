"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PracticeCategoryAvailability,
  PublicPlayerPreferences,
  PublicPlayerStats,
  UpdatePreferencesRequest,
} from "@fanxi/shared";
import { Footer } from "@/components/Footer";
import { FriendRoomModal } from "@/components/FriendRoomModal";
import { GlobalRankings } from "@/components/GlobalRankings";
import { Header } from "@/components/Header";
import { InfoModal } from "@/components/InfoModal";
import { MatchControls } from "@/components/MatchControls";
import { PracticeSetupModal } from "@/components/PracticeSetupModal";
import { TeamSelector } from "@/components/TeamSelector";
import { TurnstileGate } from "@/components/TurnstileGate";
import { YourStatsSection } from "@/components/YourStatsSection";
import type {
  DifficultyLevel,
  InfoModalTopic,
  LanguageCode,
  QuizCategory,
} from "@/config/game";
import type { IplTeam, TeamId } from "@/config/teams";
import { useSocketStatus } from "@/hooks/useSocketStatus";
import { createFriendRoomApi } from "@/services/friend.service";
import {
  initAnonymousSession,
  savePlayerPreferences,
  savePlayerTeam,
  fetchPlayerStats,
} from "@/services/player.service";
import {
  fetchPracticeAvailability,
  startPracticeMatch,
} from "@/services/practice.service";
import {
  fetchTurnstileStatus,
  type TurnstileStatusResponse,
} from "@/services/security.service";
import { soundManager } from "@/services/sound.service";

type SyncMessage = {
  type: "SESSION_SYNC";
  stats: PublicPlayerStats;
  preferences: PublicPlayerPreferences;
};

const SYNC_CHANNEL_NAME = "fanxi_session_sync";

export default function HomePage() {
  const [sessionReady, setSessionReady] = useState(false);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [stats, setStats] = useState<PublicPlayerStats | null>(null);

  const [selectedTeamId, setSelectedTeamId] = useState<TeamId | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<QuizCategory>("Mixed");
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>("Standard");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [tutorialCompleted, setTutorialCompleted] = useState<boolean>(false);

  const [isSavingTeam, setIsSavingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);
  const [turnstileStatus, setTurnstileStatus] =
    useState<TurnstileStatusResponse | null>(null);
  const [showTurnstile, setShowTurnstile] = useState(false);
  const [availability, setAvailability] = useState<PracticeCategoryAvailability[]>([]);
  const [practiceSetupOpen, setPracticeSetupOpen] = useState(false);
  const [startingPractice, setStartingPractice] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [friendModalOpen, setFriendModalOpen] = useState(false);
  const [creatingFriendRoom, setCreatingFriendRoom] = useState(false);
  const [friendError, setFriendError] = useState<string | null>(null);

  const router = useRouter();
  const channelRef = useRef<BroadcastChannel | null>(null);
  const { status: socketStatus, onlinePlayers } = useSocketStatus(sessionReady);

  const applyServerState = (
    nextStats: PublicPlayerStats,
    nextPrefs: PublicPlayerPreferences,
  ) => {
    setStats(nextStats);
    setSelectedTeamId((nextStats.selectedTeamCode as TeamId | null) ?? null);
    setSelectedCategory(nextPrefs.category as QuizCategory);
    setSelectedDifficulty(nextPrefs.difficulty as DifficultyLevel);
    setSoundEnabled(nextPrefs.soundEnabled);
    soundManager.setEnabled(nextPrefs.soundEnabled);
    setLanguage(nextPrefs.language as LanguageCode);
    setTutorialCompleted(nextPrefs.tutorialCompleted);
  };

  const broadcastSync = (
    nextStats: PublicPlayerStats,
    nextPrefs: PublicPlayerPreferences,
  ) => {
    const msg: SyncMessage = {
      type: "SESSION_SYNC",
      stats: nextStats,
      preferences: nextPrefs,
    };
    channelRef.current?.postMessage(msg);
  };

  useEffect(() => {
    let active = true;

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<SyncMessage>) => {
        if (event.data?.type === "SESSION_SYNC" && active) {
          applyServerState(event.data.stats, event.data.preferences);
        }
      };
      channelRef.current = channel;
    }

    async function bootstrapSession() {
      try {
        const data = await initAnonymousSession();
        if (!active) return;
        setCsrfToken(data.csrfToken);
        applyServerState(data.stats, data.preferences);
        void fetchTurnstileStatus()
          .then((ts) => {
            if (active) setTurnstileStatus(ts);
          })
          .catch(() => {});
      } catch {
        // Keep current UI usable even if backend is temporarily unreachable.
      } finally {
        if (active) setSessionReady(true);
      }
    }

    void bootstrapSession();
    void fetchPracticeAvailability().then((list) => {
      if (active) setAvailability(list);
    }).catch(() => {});

    return () => {
      active = false;
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  const currentPreferencesSnapshot = (): PublicPlayerPreferences => ({
    category: selectedCategory,
    difficulty: selectedDifficulty,
    soundEnabled,
    language,
    tutorialCompleted,
  });

  const handleSelectTeam = async (team: IplTeam) => {
    if (!csrfToken) {
      setTeamError("Session is not ready yet. Please check your connection.");
      return;
    }

    setTeamError(null);
    setIsSavingTeam(true);

    try {
      const result = await savePlayerTeam(team.id, csrfToken);
      setStats(result.stats);
      setSelectedTeamId((result.stats.selectedTeamCode as TeamId | null) ?? null);
      broadcastSync(result.stats, currentPreferencesSnapshot());
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : "Could not save team selection.");
    } finally {
      setIsSavingTeam(false);
    }
  };

  const handleUpdatePreferences = async (patch: UpdatePreferencesRequest) => {
    if (!csrfToken) {
      setPrefError("Unable to save preferences while offline.");
      return;
    }

    setPrefError(null);
    try {
      const result = await savePlayerPreferences(patch, csrfToken);
      const nextPrefs = result.preferences;
      setSelectedCategory(nextPrefs.category as QuizCategory);
      setSelectedDifficulty(nextPrefs.difficulty as DifficultyLevel);
      setSoundEnabled(nextPrefs.soundEnabled);
      soundManager.setEnabled(nextPrefs.soundEnabled);
      setLanguage(nextPrefs.language as LanguageCode);

      let nextStats = stats;
      if (patch.category !== undefined) {
        try {
          const statsResult = await fetchPlayerStats(nextPrefs.category);
          nextStats = statsResult.stats;
          setStats(nextStats);
        } catch {
          // Keep existing stats if refresh fails
        }
      }

      if (nextStats) {
        broadcastSync(nextStats, nextPrefs);
      }
    } catch (err) {
      setPrefError(err instanceof Error ? err.message : "Failed to save preference.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 sm:px-6">
        <Header
          socketStatus={socketStatus}
          onlinePlayers={onlinePlayers}
          soundEnabled={soundEnabled}
          onToggleSound={() => void handleUpdatePreferences({ soundEnabled: !soundEnabled })}
          language={language}
          onChangeLanguage={(lang) => void handleUpdatePreferences({ language: lang })}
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
            onSelectTeam={(team) => void handleSelectTeam(team)}
            isSaving={isSavingTeam}
            isLocked={Boolean(stats?.teamLockedForSeason)}
            errorMessage={teamError}
          />

          {prefError && (
            <p role="alert" className="pt-2 text-xs font-medium text-[#AB422B]">
              {prefError}
            </p>
          )}

          <MatchControls
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => void handleUpdatePreferences({ category: cat })}
            selectedDifficulty={selectedDifficulty}
            onSelectDifficulty={(diff) => void handleUpdatePreferences({ difficulty: diff })}
            availability={availability}
            canPlay={Boolean(selectedTeamId)}
            onPlayStranger={() => {
              if (!selectedTeamId) {
                setTeamError("Please select your IPL team before searching.");
                return;
              }
              if (turnstileStatus && !turnstileStatus.available) {
                setTeamError(
                  "Human verification is temporarily unavailable. Practice and Play a Friend remain open.",
                );
                return;
              }
              const isVerified =
                turnstileStatus &&
                (!turnstileStatus.enabled ||
                  (turnstileStatus.verified &&
                    (!turnstileStatus.expiresAtMs ||
                      Date.now() < turnstileStatus.expiresAtMs)));

              if (!isVerified && csrfToken) {
                setShowTurnstile(true);
                return;
              }

              const params = new URLSearchParams({
                category: selectedCategory,
                difficulty: selectedDifficulty,
              });
              router.push(`/play?${params.toString()}`);
            }}
            turnstileSlot={
              showTurnstile && csrfToken ? (
                <TurnstileGate
                  csrfToken={csrfToken}
                  onCancel={() => setShowTurnstile(false)}
                  onVerified={(expiresAtMs) => {
                    setTurnstileStatus({
                      enabled: true,
                      verified: true,
                      expiresAtMs,
                      available: true,
                    });
                    setShowTurnstile(false);
                    const params = new URLSearchParams({
                      category: selectedCategory,
                      difficulty: selectedDifficulty,
                    });
                    router.push(`/play?${params.toString()}`);
                  }}
                />
              ) : undefined
            }
            onOpenFriendModal={() => {
              setFriendError(null);
              setFriendModalOpen(true);
            }}
            onOpenPracticeSetup={() => {
              if (!selectedTeamId) {
                setTeamError("Please select your IPL team before starting practice.");
                return;
              }
              setPracticeError(null);
              setPracticeSetupOpen(true);
            }}
            onOpenModal={setModalTopic}
          />

          <YourStatsSection stats={stats} />

          <GlobalRankings selectedTeamId={selectedTeamId} />
        </main>

        <Footer onOpenModal={setModalTopic} />
      </div>

      <InfoModal topic={modalTopic} onClose={() => setModalTopic(null)} />

      <PracticeSetupModal
        isOpen={practiceSetupOpen}
        userTeamId={selectedTeamId}
        category={selectedCategory}
        difficultyMode={selectedDifficulty}
        isStarting={startingPractice}
        errorMessage={practiceError}
        onClose={() => setPracticeSetupOpen(false)}
        onStart={async ({ opponentTeamCode, botDifficulty }) => {
          if (!csrfToken) {
            setPracticeError("Session is not ready yet.");
            return;
          }
          setStartingPractice(true);
          setPracticeError(null);
          try {
            await startPracticeMatch(
              {
                opponentTeamCode,
                botDifficulty,
                category: selectedCategory,
                difficultyMode: selectedDifficulty,
              },
              csrfToken,
            );
            setPracticeSetupOpen(false);
            router.push("/practice");
          } catch (err) {
            setPracticeError(
              err instanceof Error ? err.message : "Could not start practice match.",
            );
          } finally {
            setStartingPractice(false);
          }
        }}
      />

      <FriendRoomModal
        isOpen={friendModalOpen}
        userTeamId={selectedTeamId}
        category={selectedCategory}
        difficultyMode={selectedDifficulty}
        categoryReady={Boolean(
          availability.find((a) => a.category === selectedCategory)?.[
            selectedDifficulty === "Advanced" ? "advancedReady" : "standardReady"
          ] ?? true,
        )}
        isCreating={creatingFriendRoom}
        errorMessage={friendError}
        onClose={() => setFriendModalOpen(false)}
        onCreateRoom={async () => {
          if (!csrfToken) {
            setFriendError("Session is not ready yet.");
            return;
          }
          setCreatingFriendRoom(true);
          setFriendError(null);
          try {
            const room = await createFriendRoomApi(
              { category: selectedCategory, difficultyMode: selectedDifficulty },
              csrfToken,
            );
            setFriendModalOpen(false);
            router.push(`/friend/${room.roomCode}`);
          } catch (err) {
            setFriendError(
              err instanceof Error ? err.message : "Could not create friend room.",
            );
          } finally {
            setCreatingFriendRoom(false);
          }
        }}
        onJoinRoomCode={(code) => {
          setFriendModalOpen(false);
          router.push(`/friend/${code}`);
        }}
      />
    </div>
  );
}
