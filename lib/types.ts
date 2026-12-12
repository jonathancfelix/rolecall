export type RoomStatus = "collecting" | "revealed";

export interface RoomSummary {
  code: string;
  title: string;
  status: RoomStatus;
  memberCount: number;
  createdAt: string;
  revealedAt: string | null;
  seed: string | null;
  algorithmVersion: string | null;
}

export interface RoleState {
  id: string;
  name: string;
  emoji: string | null;
  description: string | null;
  position: number;
}

export interface MemberState {
  id: string;
  name: string;
  isHost: boolean;
  hasSubmitted: boolean;
  joinedAt: string;
}

export interface YouState {
  memberId: string;
  name: string;
  isHost: boolean;
  rankedRoleIds: string[];
}

export interface ResultState {
  memberId: string;
  memberName: string;
  roleId: string;
  roleName: string;
  roleEmoji: string | null;
  roleDescription: string | null;
  awardedRank: 1 | 2 | 3 | null;
  method: "preference" | "fallback";
}

export interface RoomState {
  room: RoomSummary;
  roles: RoleState[];
  members: MemberState[];
  progress: { submitted: number; total: number };
  you: YouState | null;
  results: ResultState[] | null;
}

export interface CreateRoomResponse {
  code: string;
  token: string;
  memberId: string;
  room: RoomState;
}

export interface JoinRoomResponse {
  token: string;
  memberId: string;
}
