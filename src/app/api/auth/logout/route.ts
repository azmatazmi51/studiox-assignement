import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { SESSION_COOKIE, deleteSession } from "@/services/session.service";

export const POST = apiHandler("public", async (request) => {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(token);
  const response = NextResponse.json({ success: true, data: null });
  response.cookies.delete(SESSION_COOKIE);
  return response;
});
