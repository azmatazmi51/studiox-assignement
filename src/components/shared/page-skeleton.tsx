import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-6 w-56 bg-border" />
        <Skeleton className="h-4 w-80 max-w-full bg-border" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: cards }, (_, index) => (
          <Skeleton key={index} className="h-36 bg-border/70" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-5">
        <Skeleton className="h-96 bg-border/70 xl:col-span-3" />
        <Skeleton className="h-96 bg-border/70 xl:col-span-2" />
      </div>
      <Skeleton className="h-72 bg-border/70" />
    </div>
  );
}
