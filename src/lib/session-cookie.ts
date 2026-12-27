import type { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/services/session.service";

export function setSessionCookie(request: NextRequest, response: NextResponse, token: string, expires: Date) {
  const protocol = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol;
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Not required on plain http, so that `npm start` works on localhost in every browser.
    secure: protocol.startsWith("https"),
    path: "/",
    expires,
  });
}
