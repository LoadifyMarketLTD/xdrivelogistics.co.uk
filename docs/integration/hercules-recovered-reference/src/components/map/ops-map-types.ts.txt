import type { Driver, Job } from "@/domain/types.ts";

export type OpsMapProps = {
  jobs: Job[];
  drivers?: Driver[];
  selectedJobId?: string | null;
  onSelectJob?: (id: string) => void;
  showRoutes?: boolean;
  className?: string;
};
