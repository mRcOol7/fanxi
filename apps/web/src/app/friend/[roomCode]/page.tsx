"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Share2 } from "lucide-react";
import QRCode from "qrcode";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type FriendRoomPublicState,
  type PresenceSnapshot,
} from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { ENV } from "@/config/env";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import {
  getFriendRoomApi,
  joinFriendRoomApi,
} from "@/services/friend.service";
import { initAnonymousSession } from "@/services/player.service";
import { createSocketClient, type FanXISocket } from "@/services/socket.service";
import { cn } from "@/utils/cn";

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function FriendRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode: rawCode } = use(params);
  const roomCode = rawCode.trim().toUpperCase();
  const router = useRouter();

  const [room, setRoom] = useState<FriendRoomPublicState | null>(null);
  const [csrfToken, setCsrfToken] = useState<string>("");
  const [selectedJoinTeam, setSelectedJoinTeam] = useState<TeamId>("rcb");
  const [joining, setJoining] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [expiresCountdown, setExpiresCountdown] = useState<string>("10:00");
  const [presence, setPresence] = useState<PresenceSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<FanXISocket | null>(null);
  const serverOffsetMsRef = useRef<number>(0);

  const inviteUrl = useMemo(() => {
    const base = ENV.SITE_URL.replace(/\/$/, "");
    return `${base}/friend/${roomCode}`;
  }, [roomCode]);

  // 1. Initialize anonymous session and load room state
  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const session = await initAnonymousSession();
        if (!active) return;
        setCsrfToken(session.csrfToken);
        if (session.stats.selectedTeamCode) {
          setSelectedJoinTeam(session.stats.selectedTeamCode as TeamId);
        }

        const initialRoom = await getFriendRoomApi(roomCode);
        if (!active) return;
        if (initialRoom.status === "MATCH_STARTING" && initialRoom.matchId) {
          router.push(`/match/${initialRoom.matchId}`);
          return;
        }
        serverOffsetMsRef.current = initialRoom.serverNowMs - Date.now();
        setRoom(initialRoom);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load friend room.");
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [roomCode]);

  // 2. Generate local QR code for host waiting screen
  useEffect(() => {
    if (room?.viewerRole !== "host" || room.status !== "WAITING_FOR_FRIEND") return;
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 156,
      margin: 1,
      color: { dark: "#20251F", light: "#FCFAF4" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [inviteUrl, room?.viewerRole, room?.status]);

  // 3. Connect Socket.IO once participant (host or guest)
  const isParticipant = room?.viewerRole === "host" || room?.viewerRole === "guest";
  useEffect(() => {
    if (!isParticipant) return;
    let active = true;
    let heartbeatTimer = 0;

    const socket = createSocketClient();
    socketRef.current = socket;

    socket.on(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, (snapshot) => {
      if (active) setPresence(snapshot);
    });

    socket.on(SOCKET_EVENTS.CONNECTION_ACK, (ack) => {
      if (!active) return;
      if (!ack.authenticated) {
        setError("Session authentication failed. Please refresh.");
        return;
      }
      socket.emit(SOCKET_EVENTS.FRIEND_JOIN_LOBBY, { roomCode });
    });

    socket.on(SOCKET_EVENTS.FRIEND_ROOM_STATE, (nextRoom) => {
      if (!active || nextRoom.roomCode !== roomCode) return;
      if (nextRoom.status === "MATCH_STARTING" && nextRoom.matchId) {
        router.push(`/match/${nextRoom.matchId}`);
        return;
      }
      serverOffsetMsRef.current = nextRoom.serverNowMs - Date.now();
      setRoom(nextRoom);
      setError(null);
    });

    socket.on(SOCKET_EVENTS.FRIEND_ROOM_ERROR, (err) => {
      if (active) setError(err.message);
    });

    socket.connect();

    heartbeatTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
      }
    }, 15_000);

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isParticipant, roomCode]);

  // 4. Live room expiration countdown
  useEffect(() => {
    const exp = room?.expiresAtMs;
    if (!exp) return;
    const update = () => {
      const serverNow = Date.now() + serverOffsetMsRef.current;
      setExpiresCountdown(formatCountdown(exp - serverNow));
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [room?.expiresAtMs]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 2000);
    } catch {}
  };

  const handleJoinMatch = async () => {
    if (!csrfToken || joining) return;
    setJoining(true);
    setError(null);
    try {
      const joined = await joinFriendRoomApi(roomCode, selectedJoinTeam, csrfToken);
      serverOffsetMsRef.current = joined.serverNowMs - Date.now();
      setRoom(joined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join friend room.");
    } finally {
      setJoining(false);
    }
  };

  const handleToggleReady = () => {
    if (!room || !socketRef.current) return;
    const currentlyReady =
      room.viewerRole === "host" ? room.host.ready : Boolean(room.guest?.ready);
    socketRef.current.emit(SOCKET_EVENTS.FRIEND_SET_READY, {
      roomCode,
      ready: !currentlyReady,
    });
  };

  const handleCancelRoom = () => {
    socketRef.current?.emit(SOCKET_EVENTS.FRIEND_CANCEL_ROOM, { roomCode });
    router.push("/");
  };

  const handleLeaveRoom = () => {
    socketRef.current?.emit(SOCKET_EVENTS.FRIEND_LEAVE_ROOM, { roomCode });
    router.push("/");
  };

  const hostTeam =
    IPL_TEAMS.find((t) => t.id === (room?.host.teamCode as TeamId)) ?? IPL_TEAMS[0]!;
  const guestTeam = room?.guest
    ? IPL_TEAMS.find((t) => t.id === (room.guest!.teamCode as TeamId)) ?? IPL_TEAMS[1]!
    : null;

  const inviteText = `Think you can beat me at Brain Cricket?\nI'm representing ${hostTeam.shortName}. Join my FanXI match!\n${inviteUrl}\nRoom Code: ${roomCode}`;

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      void handleCopy(inviteText, "link");
      return;
    }
    try {
      await navigator.share({
        title: "FanXI — Play a Friend",
        text: `Think you can beat me at Brain Cricket? I'm representing ${hostTeam.shortName}. Join my FanXI match! (Code: ${roomCode})`,
        url: inviteUrl,
      });
    } catch {}
  };

  const isEnded = room?.status === "CANCELLED" || room?.status === "EXPIRED";

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <Link
            href="/"
            onClick={(e) => {
              if (!isEnded && room?.viewerRole === "host") {
                e.preventDefault();
                handleCancelRoom();
              } else if (!isEnded && room?.viewerRole === "guest") {
                e.preventDefault();
                handleLeaveRoom();
              }
            }}
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </Link>

          <span className="text-[#65685F] tabular-nums">
            {presence ? `${presence.onlinePlayers} online` : "Friend Match"}
          </span>
        </header>

        {(error || isEnded) && (
          <section className="border border-[#AB422B]/50 bg-[#FCFAF4] p-5 text-center space-y-3">
            <p className="text-sm font-medium text-[#AB422B]">
              {room?.cancellationReason || error || "Friend room is unavailable."}
            </p>
            <Link
              href="/"
              className="inline-block bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
            >
              Back to Homepage
            </Link>
          </section>
        )}

        {!error && !isEnded && !room && (
          <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center text-sm text-[#65685F]">
            Loading friend room...
          </section>
        )}

        {/* HOST WAITING LOBBY */}
        {!error &&
          !isEnded &&
          room &&
          room.viewerRole === "host" &&
          room.status === "WAITING_FOR_FRIEND" && (
            <section
              aria-label="Host Lobby"
              className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-5 text-center"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                <span className="text-[#185440]">Waiting for your friend...</span>
                <span className="tabular-nums">Expires in {expiresCountdown}</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <TeamLogo team={hostTeam} size="lg" fallbackMode="monogram" />
                <div className="font-editorial text-lg font-semibold text-[#20251F]">
                  {hostTeam.fullName}
                </div>
                <div className="text-xs text-[#65685F]">
                  {room.category} · {room.difficultyMode} · Unranked
                </div>
              </div>

              {/* Room Code + Copy */}
              <div className="mx-auto max-w-xs border border-[#D6D2C5] bg-[#F5F2E9] p-3 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                  Room Code
                </div>
                <div className="font-mono text-2xl font-bold tracking-[0.3em] text-[#20251F]">
                  {room.roomCode}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(room.roomCode, "code")}
                  className="inline-flex items-center gap-1.5 border border-[#185440] bg-[#FCFAF4] px-3 py-1 text-xs font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
                >
                  {copiedLabel === "code" ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied Code</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>

              {/* QR Code */}
              {qrDataUrl && (
                <div className="flex flex-col items-center gap-1">
                  <img
                    src={qrDataUrl}
                    alt={`QR code for room ${room.roomCode}`}
                    width={156}
                    height={156}
                    className="border border-[#D6D2C5]"
                  />
                  <span className="text-[11px] text-[#65685F]">
                    Scan to join match
                  </span>
                </div>
              )}

              {/* Share Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(inviteUrl, "link")}
                  className="inline-flex items-center gap-1.5 border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-xs font-medium text-[#20251F] hover:border-[#185440]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>
                    {copiedLabel === "link" ? "Link Copied" : "Copy Invitation Link"}
                  </span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-[#185440] bg-[#185440] px-3 py-2 text-xs font-medium text-[#FCFAF4]"
                >
                  WhatsApp Share
                </a>

                {typeof navigator !== "undefined" &&
                  typeof navigator.share === "function" && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="inline-flex items-center gap-1.5 border border-[#185440] bg-[#FCFAF4] px-3 py-2 text-xs font-medium text-[#185440]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                  )}
              </div>

              <div className="border-t border-[#D6D2C5] pt-3">
                <button
                  type="button"
                  onClick={handleCancelRoom}
                  className="border border-[#AB422B] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#AB422B] hover:bg-[#AB422B] hover:text-[#FCFAF4]"
                >
                  Cancel Room
                </button>
              </div>
            </section>
          )}

        {/* FRIEND PREVIEW / JOIN SCREEN */}
        {!error && !isEnded && room && room.viewerRole === "preview" && (
          <section
            aria-label="Join Friend Match"
            className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-5"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
              <span className="text-[#185440]">Friend Match Invite · {room.roomCode}</span>
              <span className="tabular-nums">Expires in {expiresCountdown}</span>
            </div>

            <div className="flex items-center justify-between border-y border-[#D6D2C5] py-3">
              <div className="flex items-center gap-3">
                <TeamLogo team={hostTeam} size="md" fallbackMode="monogram" />
                <div>
                  <div className="text-xs font-bold text-[#20251F]">
                    Host: {hostTeam.shortName}
                  </div>
                  <div className="text-[11px] text-[#65685F]">
                    {room.category} · {room.difficultyMode} · Unranked
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                Choose Your Team for This Match
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {IPL_TEAMS.map((team) => {
                  const selected = team.id === selectedJoinTeam;
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => setSelectedJoinTeam(team.id)}
                      aria-pressed={selected}
                      className={cn(
                        "flex flex-col items-center gap-1 border p-2 transition-colors",
                        selected
                          ? "border-[#185440] bg-[#185440]/10"
                          : "border-[#D6D2C5] bg-[#F5F2E9] hover:border-[#185440]",
                      )}
                    >
                      <TeamLogo team={team} size="sm" fallbackMode="monogram" />
                      <span className="text-[11px] font-semibold text-[#20251F]">
                        {team.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={joining}
              onClick={() => void handleJoinMatch()}
              className="w-full bg-[#185440] py-2.5 text-sm font-medium text-[#FCFAF4] hover:opacity-95"
            >
              {joining ? "Joining Match..." : "Join Match"}
            </button>
          </section>
        )}

        {/* CONNECTED LOBBY (BOTH PLAYERS PRESENT) */}
        {!error &&
          !isEnded &&
          room &&
          (room.status === "CONNECTED" || room.status === "BOTH_PLAYERS_READY") &&
          guestTeam && (
            <section
              aria-label="Connected Friend Lobby"
              className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-5 text-center"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                <span className="text-[#185440]">
                  {room.status === "BOTH_PLAYERS_READY"
                    ? "Both Players Ready"
                    : `Room ${room.roomCode} · Connected`}
                </span>
                <span className="tabular-nums">
                  {room.category} · {room.difficultyMode}
                </span>
              </div>

              {(() => {
                const youData = room.viewerRole === "host" ? room.host : room.guest!;
                const oppData = room.viewerRole === "host" ? room.guest! : room.host;
                const youTeam = room.viewerRole === "host" ? hostTeam : guestTeam;
                const oppTeam = room.viewerRole === "host" ? guestTeam : hostTeam;

                return (
                  <div className="flex items-center justify-center gap-6 sm:gap-10 py-2">
                    <div className="flex flex-col items-center gap-1.5">
                      <TeamLogo team={youTeam} size="lg" fallbackMode="monogram" />
                      <span className="text-sm font-bold text-[#20251F]">
                        {youTeam.shortName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                        You · {youData.ready ? "Ready" : "Not ready"}
                      </span>
                    </div>

                    <span className="font-editorial text-xl font-semibold text-[#65685F]">
                      vs
                    </span>

                    <div className="flex flex-col items-center gap-1.5">
                      <TeamLogo team={oppTeam} size="lg" fallbackMode="monogram" />
                      <span className="text-sm font-bold text-[#20251F]">
                        {oppTeam.shortName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                        Opponent · {oppData.connected ? (oppData.ready ? "Ready" : "Not ready") : "Reconnecting..."}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {room.status === "BOTH_PLAYERS_READY" ? (
                <div className="border border-[#185440]/40 bg-[#F5F2E9] p-3 text-xs font-medium text-[#185440]">
                  Both players are ready for the unranked friend match.
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#D6D2C5] pt-4">
                <button
                  type="button"
                  onClick={handleToggleReady}
                  className={cn(
                    "min-w-[140px] px-5 py-2 text-xs font-semibold transition-colors",
                    (room.viewerRole === "host" ? room.host.ready : room.guest?.ready)
                      ? "border border-[#185440] bg-[#F5F2E9] text-[#185440]"
                      : "bg-[#185440] text-[#FCFAF4]",
                  )}
                >
                  {(room.viewerRole === "host" ? room.host.ready : room.guest?.ready)
                    ? "Unready"
                    : "Ready"}
                </button>

                {room.viewerRole === "host" ? (
                  <button
                    type="button"
                    onClick={handleCancelRoom}
                    className="border border-[#AB422B] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#AB422B] hover:bg-[#AB422B] hover:text-[#FCFAF4]"
                  >
                    Cancel Room
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
                  >
                    Leave Room
                  </button>
                )}
              </div>
            </section>
          )}
      </div>
    </div>
  );
}
