import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ENTRY_CONFIG } from "@/components/entries/entry-config";
import { EntryView } from "@/components/entries/entry-view";
import { DEFAULT_TIMEZONE, isValidDay, todayInTimezone } from "@/lib/date-filters";
import { requireFactory } from "@/lib/factory-page";
import type { SearchParams } from "@/lib/page-params";
import { firstEntryDay } from "@/lib/planning";
import { DOMAINS, type Domain } from "@/types/operations";

interface Props {
  params: Promise<{ domain: string }>;
  searchParams: SearchParams;
}

const isDomain = (value: string): value is Domain => (DOMAINS as readonly string[]).includes(value);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { domain } = await params;
  return { title: isDomain(domain) ? ENTRY_CONFIG[domain].title : "Page not found" };
}

export default async function EntryPage({ params, searchParams }: Props) {
  const [{ domain }, { factoryId, date }] = await Promise.all([params, searchParams]);
  if (!isDomain(domain)) notFound();
  await requireFactory(factoryId, `/factory/${domain}`);
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  const isOpen =
    typeof date === "string" && isValidDay(date) && date >= firstEntryDay(today) && date <= today;
  const initialDate = isOpen ? date : today;
  return <EntryView key={`${domain}:${initialDate}`} domain={domain} initialDate={initialDate} />;
}
