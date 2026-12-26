import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAuthPayload,
} from "@fanxi/shared";
import { ENV } from "@/config/env";

export type FanXISocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createSocketClient(auth?: SocketAuthPayload): FanXISocket {
  const url = ENV.SOCKET_URL || undefined;
  return io(url, {
    autoConnect: false,
    withCredentials: true,
    transports: ["websocket", "polling"],
    auth: auth ?? { clientVersion: "0.1.0" },
  });
}
