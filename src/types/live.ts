export interface LiveEvent {
  kind: "record" | "target" | "alert";
  factoryId: string;
  /** Ready to show, for example "Noida Manufacturing Plant submitted production". */
  message: string;
  userId: string;
}
