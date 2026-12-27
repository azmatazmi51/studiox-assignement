import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type z } from "zod";
import type { ApiFailure, ApiSuccess } from "@/types/api";
import {
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
} from "./errors";
import { can, type Permission } from "./permissions";
import { SESSION_COOKIE, findSessionUser } from "@/services/session.service";
import type { SessionUser } from "@/types/auth";

/** "signed-in" admits any user; the handler must then narrow the data with `scoped`. */
export type Access = "public" | "signed-in" | Permission;
type UserFor<A extends Access> = A extends "public" ? null : SessionUser;
type Handler<A extends Access, C, T> = (request: NextRequest, context: C, user: UserFor<A>) => Promise<T>;

/** Blocks other sites, including other apps on localhost, from sending changes with our cookie. */
function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (request.method === "GET" || !origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!URL.canParse(origin) || new URL(origin).host !== host) {
    throw new ForbiddenError("This request came from another site.");
  }
}

async function authorize<A extends Access>(request: NextRequest, access: A): Promise<UserFor<A>> {
  if (access === "public") return null as UserFor<A>;
  const user = await findSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) throw new UnauthenticatedError();
  if (access !== "signed-in" && !can(user.role, access as Permission)) {
    throw new ForbiddenError("Your role does not allow this.");
  }
  return user as UserFor<A>;
}

function failure(status: number, error: ApiFailure["error"]) {
  return NextResponse.json<ApiFailure>({ success: false, error }, { status });
}

/**
 * Wraps a route handler. The first argument states who may call it, so no endpoint can be
 * written without deciding that. The handler returns plain data, and success, validation,
 * not-found and unexpected errors all leave in the same envelope. A handler that returns
 * a Response, such as a file download, is passed through unchanged.
 */
export function apiHandler<A extends Access, C, T>(access: A, handler: Handler<A, C, T>) {
  return async (request: NextRequest, context: C) => {
    try {
      assertSameOrigin(request);
      const data = await handler(request, context, await authorize(request, access));
      if (data instanceof Response) return data;
      return NextResponse.json<ApiSuccess<T>>(
        { success: true, data },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof ZodError) {
        return failure(400, {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message ?? "The request is invalid.",
          details: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
      }
      if (error instanceof SyntaxError) {
        return failure(400, { code: "VALIDATION_ERROR", message: "The body is not valid JSON." });
      }
      if (error instanceof InvalidInputError) {
        const { field, message } = error;
        return failure(400, { code: "VALIDATION_ERROR", message, details: [{ field, message }] });
      }
      if (error instanceof UnauthenticatedError) {
        return failure(401, { code: "UNAUTHENTICATED", message: error.message });
      }
      if (error instanceof ForbiddenError) {
        return failure(403, { code: "FORBIDDEN", message: error.message });
      }
      if (error instanceof RateLimitedError) {
        return failure(429, { code: "RATE_LIMITED", message: error.message });
      }
      if (error instanceof NotFoundError) {
        return failure(404, { code: "NOT_FOUND", message: error.message });
      }
      if (error instanceof ConflictError) {
        return failure(409, { code: "CONFLICT", message: error.message });
      }
      console.error(`[api] ${request.method} ${request.nextUrl.pathname}`, error);
      return failure(500, {
        code: "INTERNAL_ERROR",
        message: "Something went wrong on our side. Please try again.",
      });
    }
  };
}

export function parseQuery<S extends z.ZodType>(request: NextRequest, schema: S): z.output<S> {
  return schema.parse(Object.fromEntries(request.nextUrl.searchParams));
}
