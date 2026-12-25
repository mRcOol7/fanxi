export const SOCKET_EVENTS = {
  CONNECTION_ACK: "system:connection_ack",
  PING: "system:ping",
  PONG: "system:pong",
  ERROR: "system:error",
} as const;

export interface ConnectionAckPayload {
  socketId: string;
  authenticated: boolean;
  serverTime: string;
}

export interface PingPayload {
  clientTime: number;
}

export interface PongPayload {
  clientTime: number;
  serverTime: number;
}

export interface SocketErrorPayload {
  code: string;
  message: string;
}

export interface ServerToClientEvents {
  [SOCKET_EVENTS.CONNECTION_ACK]: (payload: ConnectionAckPayload) => void;
  [SOCKET_EVENTS.PONG]: (payload: PongPayload) => void;
  [SOCKET_EVENTS.ERROR]: (payload: SocketErrorPayload) => void;
}

export interface ClientToServerEvents {
  [SOCKET_EVENTS.PING]: (payload: PingPayload) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  sessionId: string;
  authenticated: boolean;
  connectedAt: string;
}
