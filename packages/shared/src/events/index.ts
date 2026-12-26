import type {
  BatBowlChoice,
  CoinSide,
  FriendRoomPublicState,
  JoinQueuePayload,
  MatchFoundPayload,
  MultiplayerMatchStatePayload,
  MultiplayerRematchState,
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
  JOIN_MATCH_ROOM: "join_match_room",
  MATCH_READY: "match_ready",
  MATCH_STATE: "match_state",
  TOSS_CALL: "toss_call",
  TOSS_DECISION: "toss_decision",
  LEAVE_MATCH: "leave_match",
  FORFEIT_MATCH: "forfeit_match",
  MATCH_ERROR: "match_error",
  SELECT_STRATEGY: "select_strategy",
  SUBMIT_ANSWER: "submit_answer",
  REMATCH_REQUEST: "rematch_request",
  REMATCH_RESPOND: "rematch_respond",
  REMATCH_CANCEL: "rematch_cancel",
  REMATCH_STATE: "rematch_state",
  FRIEND_JOIN_LOBBY: "friend:join_lobby",
  FRIEND_SET_READY: "friend:set_ready",
  FRIEND_LEAVE_ROOM: "friend:leave_room",
  FRIEND_CANCEL_ROOM: "friend:cancel_room",
  FRIEND_ROOM_STATE: "friend:room_state",
  FRIEND_ROOM_ERROR: "friend:room_error",
  TEAM_LEADERBOARD_UPDATED: "rankings:teams_updated",
  FAN_LEADERBOARD_UPDATED: "rankings:fans_updated",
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
  [SOCKET_EVENTS.MATCH_STATE]: (payload: MultiplayerMatchStatePayload) => void;
  [SOCKET_EVENTS.MATCH_ERROR]: (payload: {
    code: string;
    message: string;
  }) => void;
  [SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED]: (payload: {
    updatedAtMs: number;
  }) => void;
  [SOCKET_EVENTS.FAN_LEADERBOARD_UPDATED]: (payload: {
    category?: string;
    teamCodes?: string[];
    updatedAtMs: number;
  }) => void;
  [SOCKET_EVENTS.REMATCH_STATE]: (payload: {
    matchId: string;
    rematch: MultiplayerRematchState;
  }) => void;
  [SOCKET_EVENTS.FRIEND_ROOM_STATE]: (payload: FriendRoomPublicState) => void;
  [SOCKET_EVENTS.FRIEND_ROOM_ERROR]: (payload: {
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
  [SOCKET_EVENTS.JOIN_MATCH_ROOM]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.MATCH_READY]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.TOSS_CALL]: (payload: { matchId: string; side: CoinSide }) => void;
  [SOCKET_EVENTS.TOSS_DECISION]: (payload: {
    matchId: string;
    choice: BatBowlChoice;
  }) => void;
  [SOCKET_EVENTS.LEAVE_MATCH]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.FORFEIT_MATCH]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.SELECT_STRATEGY]: (payload: {
    matchId: string;
    strategy: "defensive" | "balanced" | "aggressive";
  }) => void;
  [SOCKET_EVENTS.SUBMIT_ANSWER]: (payload: {
    matchId: string;
    deliveryId: string;
    optionTempId: string;
  }) => void;
  [SOCKET_EVENTS.REMATCH_REQUEST]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.REMATCH_RESPOND]: (payload: {
    matchId: string;
    accept: boolean;
  }) => void;
  [SOCKET_EVENTS.REMATCH_CANCEL]: (payload: { matchId: string }) => void;
  [SOCKET_EVENTS.FRIEND_JOIN_LOBBY]: (payload: { roomCode: string }) => void;
  [SOCKET_EVENTS.FRIEND_SET_READY]: (payload: {
    roomCode: string;
    ready: boolean;
  }) => void;
  [SOCKET_EVENTS.FRIEND_LEAVE_ROOM]: (payload: { roomCode: string }) => void;
  [SOCKET_EVENTS.FRIEND_CANCEL_ROOM]: (payload: { roomCode: string }) => void;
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
