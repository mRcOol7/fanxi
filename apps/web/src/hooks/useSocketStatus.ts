"use client";

import { useEffect, useState } from "react";
import {
  ConnectionState,
  SOCKET_EVENTS,
  type ConnectionAckPayload,
  type PresenceSnapshot,
} from "@fanxi/shared";
import { createSocketClient } from "@/services/socket.service";

export function useSocketStatus(sessionReady: boolean) {
  const [status, setStatus] = useState<ConnectionState>(ConnectionState.CONNECTING);
  const [socketId, setSocketId] = useState<string | null>(null);
  const [socketAuthenticated, setSocketAuthenticated] = useState<boolean>(false);
  const [presence, setPresence] = useState<PresenceSnapshot | null>(null);

  useEffect(() => {
    if (!sessionReady) return;

    const socket = createSocketClient();

    socket.on("connect", () => {
      setStatus(ConnectionState.CONNECTED);
      setSocketId(socket.id ?? null);
    });

    socket.on(SOCKET_EVENTS.CONNECTION_ACK, (payload: ConnectionAckPayload) => {
      setSocketId(payload.socketId);
      setSocketAuthenticated(payload.authenticated);
    });

    socket.on(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, (snapshot: PresenceSnapshot) => {
      setPresence(snapshot);
    });

    socket.on("disconnect", () => {
      setStatus(ConnectionState.DISCONNECTED);
    });

    socket.on("connect_error", () => {
      setStatus(ConnectionState.ERROR);
    });

    socket.connect();

    const heartbeatTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
      }
    }, 15_000);

    return () => {
      window.clearInterval(heartbeatTimer);
      socket.disconnect();
    };
  }, [sessionReady]);

  return {
    status,
    socketId,
    socketAuthenticated,
    onlinePlayers: presence?.onlinePlayers ?? null,
    presence,
  };
}
