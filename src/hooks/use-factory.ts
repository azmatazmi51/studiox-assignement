"use client";

import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/layout/app-context";
import type { FactoryRef } from "@/types/auth";

/** The plant a factory user is working on. The server checks the choice again on every request. */
export function useFactory(): FactoryRef {
  const { user } = useApp();
  const requested = useSearchParams().get("factoryId");
  return user.factories.find(({ id, code }) => id === requested || code === requested) ?? user.factories[0];
}
