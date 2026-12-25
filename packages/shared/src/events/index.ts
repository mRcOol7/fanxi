import type {
  JoinQueuePayload,
  MatchFoundPayload,
  PresenceSnapshot,
  QueueJoinedPayload,
  QueueStatusPayload,
} from "../types";

export const SOCKET_EVENTS = {
  CONNECTION_ACK: "system:connection_ack",
  PING: "system:ping",
  PONG: "system:pong",
  ERROR: "system:error",
  PRESENCE_HEARTBEAT: "presence:heartbeat",
  ONLINE_COUNT_UPDATED: "online_count_updated",
  TEAM_PRESENCE_UPDATED: "team_presence_updated",
  JOIN_QUEUE: "join_queue",
  LEAVE_QUEUE: "leave_queue",
  QUEUE_JOINED: "queue_joined",
  QUEUE_STATUS: "queue_status",
  MATCH_FOUND: "match_found",
  MATCH_CANCELLED: "match_cancelled",
  MATCHMAKING_ERROR: "matchmaking_error",
  DEV_RELEASE_MATCH: "dev_release_match",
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
  [SOCKET_EVENTS.ONLINE_COUNT_UPDATED]: (payload: PresenceSnapshot) => void;
  [SOCKET_EVENTS.TEAM_PRESENCE_UPDATED]: (payload: {
    byTeam: Record<string, number>;
  }) => void;
  [SOCKET_EVENTS.QUEUE_JOINED]: (payload: QueueJoinedPayload) => void;
  [SOCKET_EVENTS.QUEUE_STATUS]: (payload: QueueStatusPayload) => void;
  [SOCKET_EVENTS.MATCH_FOUND]: (payload: MatchFoundPayload) => void;
  [SOCKET_EVENTS.MATCH_CANCELLED]: (payload: {
    matchId: string;
    reason: string;
  }) => void;
  [SOCKET_EVENTS.MATCHMAKING_ERROR]: (payload: {
    code: string;
    message: string;
  }) => void;
}

export interface ClientToServerEvents {
  [SOCKET_EVENTS.PING]: (payload: PingPayload) => void;
  [SOCKET_EVENTS.PRESENCE_HEARTBEAT]: () => void;
  [SOCKET_EVENTS.JOIN_QUEUE]: (payload: JoinQueuePayload) => void;
  [SOCKET_EVENTS.LEAVE_QUEUE]: () => void;
  [SOCKET_EVENTS.DEV_RELEASE_MATCH]: (payload: { matchId: string }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  sessionId: string;
  playerId: string | null;
  teamCode: string | null;
  authenticated: boolean;
  connectedAt: string;
}
