export const ALGORITHM_VERSION = "1.0";

export interface RoleInput {
  id: string;
}

export interface MemberInput {
  id: string;
  /** Ordered, distinct role IDs. Empty for a member who never submitted. */
  prefs: string[];
}

export interface Assignment {
  memberId: string;
  roleId: string;
  awardedRank: 1 | 2 | 3 | null;
  method: "preference" | "fallback";
}
