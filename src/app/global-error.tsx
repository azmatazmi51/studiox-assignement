"use client";

/** Last resort when the layout itself fails, typically because the database is unreachable. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100vh",
          margin: 0,
        }}
      >
        <main style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 20 }}>Nexora MI is unavailable</h1>
          <p>
            The database could not be reached, or it has not been seeded yet. See the setup steps in
            README.md.
          </p>
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
