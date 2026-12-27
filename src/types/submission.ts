import type { Shift } from "@/lib/planning";
import type { Domain } from "./operations";
import type { Day } from "./reporting";

/** One record a factory is expected to submit for a day. */
export interface SubmissionItem {
  domain: Exclude<Domain, "deliveries">;
  label: string;
  done: boolean;
  /** Production only: some shifts are in, others are not. */
  started?: boolean;
}

/** What is planned and already recorded for one product on one day. */
export interface ProductPlan {
  productId: string;
  sku: string;
  name: string;
  unitCost: number;
  /** Target for the whole day, assigned by management. */
  target: number;
  /** Shifts already on record. */
  shifts: Shift[];
  produced: number;
  goodUnits: number;
  hasQuality: boolean;
  hasInventory: boolean;
  /** Closing stock of the last snapshot before this day. */
  previousClosing: number | null;
}

export interface DaySubmissions {
  factoryId: string;
  factoryCode: string;
  factoryName: string;
  day: Day;
  target: number;
  produced: number;
  products: ProductPlan[];
  hasEquipment: boolean;
  items: SubmissionItem[];
}
