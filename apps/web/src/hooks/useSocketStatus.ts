"use client";

import { useEffect, useState } from "react";
import {
  ConnectionState,
  SOCKET_EVENTS,
  type ConnectionAckPayload,
} from "@fanxi/shared";
import { createSocketClient } from "@/services/socket.service";

export function useSocketStatus() {
  const [status, setStatus] = useState<ConnectionState>(ConnectionState.CONNECTING);
  const [socketId, setSocketId] = useState<string | null>(null);

  useEffect(() => {
    const socket = createSocketClient();

    socket.on("connect", () => {
      setStatus(ConnectionState.CONNECTED);
      setSocketId(socket.id ?? null);
    });

    socket.on(SOCKET_EVENTS.CONNECTION_ACK, (payload: ConnectionAckPayload) => {
      setSocketId(payload.socketId);
    });

    socket.on("disconnect", () => {
      setStatus(ConnectionState.DISCONNECTED);
    });

    socket.on("connect_error", () => {
      setStatus(ConnectionState.ERROR);
    });

    socket.connect();

    return () => {
      socket.disconnect();
    };
  }, []);

  return { status, socketId };
}
