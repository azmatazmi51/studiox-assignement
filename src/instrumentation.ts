/** Runs the alert engine on server start and then on an interval. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const minutes = Number(process.env.ALERT_INTERVAL_MINUTES ?? 15);
  if (!(minutes > 0)) return;

  const { evaluateCurrentPeriods } = await import("@/services/alert.service");
  const run = async () => {
    try {
      const { created, updated, autoResolved } = await evaluateCurrentPeriods();
      console.log(`[alerts] created ${created}, updated ${updated}, auto-resolved ${autoResolved}`);
    } catch (error) {
      // A failed sweep must not take the server down; the next one retries.
      console.error("[alerts] evaluation failed", error);
    }
  };
  void run();
  setInterval(run, minutes * 60_000).unref();
}
