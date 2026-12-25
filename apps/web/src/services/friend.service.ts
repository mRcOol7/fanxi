import type { FriendRoomPublicState } from "@fanxi/shared";
import { ENV } from "@/config/env";

async function parseFriendError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || fallback;
  } catch {
    return fallback;
  }
}

export async function createFriendRoomApi(
  payload: { category: string; difficultyMode: "Standard" | "Advanced" },
  csrfToken: string,
): Promise<FriendRoomPublicState> {
  const res = await fetch(`${ENV.API_URL}/api/friend/rooms`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseFriendError(res, "Could not create friend room."));
  }
  const data = (await res.json()) as { room: FriendRoomPublicState };
  return data.room;
}

export async function getFriendRoomApi(
  roomCode: string,
): Promise<FriendRoomPublicState> {
  const res = await fetch(
    `${ENV.API_URL}/api/friend/rooms/${encodeURIComponent(roomCode)}`,
    {
      method: "GET",
      credentials: "include",
    },
  );
  if (!res.ok) {
    throw new Error(await parseFriendError(res, "Room not found or expired."));
  }
  const data = (await res.json()) as { room: FriendRoomPublicState };
  return data.room;
}

export async function joinFriendRoomApi(
  roomCode: string,
  teamCode: string,
  csrfToken: string,
): Promise<FriendRoomPublicState> {
  const res = await fetch(
    `${ENV.API_URL}/api/friend/rooms/${encodeURIComponent(roomCode)}/join`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ teamCode }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseFriendError(res, "Could not join friend room."));
  }
  const data = (await res.json()) as { room: FriendRoomPublicState };
  return data.room;
}
