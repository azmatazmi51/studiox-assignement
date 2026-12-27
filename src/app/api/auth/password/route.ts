import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { setSessionCookie } from "@/lib/session-cookie";
import { passwordSchema } from "@/lib/validations/admin";
import { createSession } from "@/services/session.service";
import { changePassword } from "@/services/user.service";

/** Ends every session of the user, then starts a new one for this device. */
export const PATCH = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const { currentPassword, newPassword } = passwordSchema.parse(await request.json());
  await changePassword(user, currentPassword, newPassword);
  const { token, expiresAt } = await createSession(user.id);
  const response = NextResponse.json({ success: true, data: null });
  setSessionCookie(request, response, token, expiresAt);
  return response;
});
