import { apiHandler } from "@/lib/api-handler";
import { homeOf } from "@/lib/permissions";
import { setSessionCookie } from "@/lib/session-cookie";
import { signInSchema } from "@/lib/validations/admin";
import { signIn } from "@/services/session.service";
import { NextResponse } from "next/server";

export const POST = apiHandler("public", async (request) => {
  const { email, password } = signInSchema.parse(await request.json());
  const { role, token, expiresAt } = await signIn(email, password);
  const response = NextResponse.json({ success: true, data: { home: homeOf(role) } });
  setSessionCookie(request, response, token, expiresAt);
  return response;
});
