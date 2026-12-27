import { LinkButton } from "@/components/shared/link-button";
import { EmptyState } from "@/components/shared/states";

export default function NotFound() {
  return (
    <div className="rounded-lg border bg-card">
      <EmptyState title="We could not find that page">
        <p>It may have been removed, or the link is wrong.</p>
        <LinkButton variant="outline" className="mt-3" href="/">
          Back to the start page
        </LinkButton>
      </EmptyState>
    </div>
  );
}
