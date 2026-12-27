import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, createSession, findSessionUser } from "@/services/session.service";
import type { ApiResponse } from "@/types/api";

export interface Actor {
  id: string;
  cookie: string;
}

export async function signInAs(email: string): Promise<Actor> {
  const { id } = await prisma.user.findUniqueOrThrow({ where: { email: `${email}@nexora.example` } });
  const { token } = await createSession(id);
  return { id, cookie: `${SESSION_COOKIE}=${token}` };
}

export const sessionUser = async (actor: Actor) => (await findSessionUser(actor.cookie.split("=")[1]))!;

export function request(path: string, actor?: Actor, method = "GET", body?: unknown, headers = {}) {
  return new NextRequest(`http://localhost:3001/api/${path}`, {
    method,
    headers: { host: "localhost:3001", ...(actor && { cookie: actor.cookie }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// The context type differs per route; a test passes whatever its route needs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Route = (request: NextRequest, context: any) => Promise<Response>;

/** Calls a route handler the way Next.js would, and unwraps the envelope. */
export async function call<T = unknown>(route: Route, ...args: [...Parameters<typeof request>]) {
  const id = /\/records\/([^/?]+)|(?:users|alerts|factories)\/([^/?]+)/.exec(args[0]);
  const context = { params: Promise.resolve({ id: id?.[1] ?? id?.[2] }) };
  const response = await route(request(...args), context);
  const payload = (await response.json()) as ApiResponse<T>;
  return {
    status: response.status,
    data: payload.success ? payload.data : (undefined as T),
    error: payload.success ? undefined : payload.error,
  };
}
