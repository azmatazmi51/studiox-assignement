import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeOf, portalOf, type Portal } from "@/lib/permissions";
import { SESSION_COOKIE, findSessionUser } from "@/services/session.service";
import type { SessionUser } from "@/types/auth";

/** One database lookup per request, however many components ask. */
export const getPageUser = cache(async () => findSessionUser((await cookies()).get(SESSION_COOKIE)?.value));

/** Every page calls this itself: a layout is not re-run on client navigation. */
export async function requirePortal(portal: Portal): Promise<SessionUser> {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (portalOf(user.role) !== portal) redirect(homeOf(user.role));
  return user;
}
