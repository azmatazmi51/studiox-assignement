import { canAccessFactory } from "@/lib/access";
import { apiHandler } from "@/lib/api-handler";
import { subscribe } from "@/services/events.service";
import { SESSION_COOKIE, findSessionUser } from "@/services/session.service";

const HEARTBEAT_MS = 25_000;

/** Server-sent events: one message per change the user may see. */
export const GET = apiHandler("signed-in", async (request, _ctx: unknown, signedIn) => {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const encoder = new TextEncoder();
  let user = signedIn;
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      const unsubscribe = subscribe((event) => {
        if (canAccessFactory(user, event.factoryId)) send(`data: ${JSON.stringify(event)}\n\n`);
      });
      const timer = setInterval(async () => {
        // The connection outlives the request, so access is checked again while it is open.
        const current = await findSessionUser(token).catch(() => user);
        if (stopped) return;
        if (!current) return finish();
        user = current;
        send(": ping\n\n");
      }, HEARTBEAT_MS);
      let stopped = false;
      stop = () => {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        unsubscribe();
      };
      const finish = () => {
        if (stopped) return;
        stop();
        controller.close();
      };
      request.signal.addEventListener("abort", finish);
      send("retry: 5000\n\n");
    },
    cancel: () => stop(),
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
