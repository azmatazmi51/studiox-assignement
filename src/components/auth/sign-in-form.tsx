"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Field } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";

interface Demo {
  accounts: { email: string; label: string }[];
  password: string;
}

/** Only follows links back into this site. */
function safeNext(): string | null {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !URL.canParse(next, window.location.origin)) return null;
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search : null;
}

export function SignInForm({ demo }: { demo?: Demo }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [isPending, setPending] = useState(false);

  const signIn = async (credentials: { email: string; password: string }) => {
    setPending(true);
    setError(undefined);
    try {
      const { home } = await api<{ home: string }>("auth/login", { method: "POST", body: credentials });
      // A full load, so nothing cached for a previous user survives.
      window.location.assign(safeNext() ?? home);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed. Please try again.");
      setPending(false);
    }
  };

  return (
    <>
      <form
        className="space-y-4 rounded-lg border bg-card p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void signIn({ email, password });
        }}
      >
        <Field label="Email">
          {(props) => (
            <Input
              {...props}
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </Field>
        <Field label="Password">
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="rounded-md bg-critical-soft px-3 py-2 text-sm text-critical-ink">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
          {isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      {demo && (
        <section aria-label="Demo accounts" className="rounded-lg border bg-card">
          <h2 className="px-5 pt-4 pb-2 text-sm font-medium">Demo accounts</h2>
          <ul className="divide-y">
            {demo.accounts.map((account) => (
              <li key={account.email}>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => void signIn({ email: account.email, password: demo.password })}
                  className="flex w-full flex-wrap items-center justify-between gap-x-3 px-5 py-2.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted disabled:opacity-50"
                >
                  <span>{account.label}</span>
                  <span className="text-xs text-muted-foreground">{account.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
