import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { BrandMark } from "@/components/layout/brand";
import { getPageUser } from "@/lib/page-auth";
import { homeOf } from "@/lib/permissions";

export const metadata: Metadata = { title: "Sign in" };

const DEMO_ACCOUNTS = [
  { email: "ops.head@nexora.example", label: "Management" },
  { email: "admin@nexora.example", label: "Super admin" },
  { email: "manager.fac01@nexora.example", label: "Factory manager, Delhi" },
  { email: "production.fac01@nexora.example", label: "Production supervisor, Delhi" },
  { email: "quality.fac01@nexora.example", label: "Quality manager, Delhi" },
  { email: "inventory.fac01@nexora.example", label: "Inventory manager, Delhi" },
  { email: "regional.north@nexora.example", label: "Factory manager, two plants" },
];

export default async function LoginPage() {
  const user = await getPageUser();
  if (user) redirect(homeOf(user.role));
  const isDemo = process.env.DEMO_ACCOUNTS === "true";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <BrandMark className="size-10" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sign in to Nexora</h1>
          <p className="text-sm text-muted-foreground">Factory management for 11 plants</p>
        </div>
      </div>
      <SignInForm
        demo={isDemo ? { accounts: DEMO_ACCOUNTS, password: process.env.SEED_PASSWORD ?? "" } : undefined}
      />
    </main>
  );
}
