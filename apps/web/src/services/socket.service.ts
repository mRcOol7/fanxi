import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAuthPayload,
} from "@fanxi/shared";
import { ENV } from "@/config/env";

export type FanXISocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createSocketClient(auth?: SocketAuthPayload): FanXISocket {
  return io(ENV.SOCKET_URL, {
    autoConnect: false,
    withCredentials: true,
    transports: ["websocket", "polling"],
    auth: auth ?? { clientVersion: "0.1.0" },
  });
}
