import type { Role } from "@/lib/permissions";

export interface FactoryRef {
  id: string;
  code: string;
  name: string;
}

/** The signed-in person, loaded from the database on every request. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  title: string;
  role: Role;
  /** Factories the user is assigned to. Empty for management, who may see all of them. */
  factories: FactoryRef[];
}
