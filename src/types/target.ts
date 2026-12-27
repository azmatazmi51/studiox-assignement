export interface TargetProduct {
  productId: string;
  sku: string;
  name: string;
  monthly: number | null;
  daily: { date: string; quantity: number }[];
  /** Units built this month. */
  actual: number;
}

export interface TargetPlan {
  month: string;
  /** False once the month is over: its targets are part of the record. */
  isEditable: boolean;
  today: string;
  factories: { id: string; code: string; name: string; monthlyCapacity: number; total: number }[];
  factoryId: string;
  products: TargetProduct[];
}
