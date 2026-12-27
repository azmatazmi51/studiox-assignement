import type { SessionUser } from "./auth";

export interface UserItem extends SessionUser {
  isActive: boolean;
  lastLoginAt: string | null;
  canEdit: boolean;
}
