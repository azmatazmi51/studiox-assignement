import { redirect } from "next/navigation";
import { assignedFactory } from "@/lib/access";
import { ForbiddenError } from "@/lib/errors";
import { requirePortal } from "@/lib/page-auth";

/** The signed-in factory user and their plant. A plant they may not see falls back to their own. */
export async function requireFactory(requested: string | string[] | undefined, path: string) {
  const user = await requirePortal("factory");
  try {
    return { user, factory: assignedFactory(user, Array.isArray(requested) ? requested[0] : requested) };
  } catch (error) {
    if (error instanceof ForbiddenError && user.factories.length > 0) redirect(path);
    throw error;
  }
}
