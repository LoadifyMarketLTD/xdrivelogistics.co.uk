import type { Place } from "@/domain/types.ts";

/** "Manchester → London" with regions underneath, used in every job and load table. */
export default function RouteCell({ origin, destination }: { origin: Place; destination: Place }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate font-medium">
        {origin.city} <span className="text-muted-foreground">→</span> {destination.city}
      </span>
      <span className="truncate text-xs text-muted-foreground">
        {origin.region} to {destination.region}
      </span>
    </div>
  );
}
