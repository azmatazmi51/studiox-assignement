"use client";

import { useState } from "react";
import { Field, fieldErrors } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useEntryMutation } from "@/hooks/use-entries";
import { ApiError } from "@/lib/api-client";
import { formatDay } from "@/lib/date-filters";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import type { EntryRecord } from "@/types/entry";
import type { Domain } from "@/types/operations";
import { ENTRY_CONFIG, fromDraft, toDraft } from "./entry-config";
import { EntryFields, TEXTAREA_CLASS } from "./entry-fields";

export function CorrectSheet({
  domain,
  record,
  mayVoid,
  onClose,
}: {
  domain: Domain;
  record: EntryRecord | null;
  mayVoid: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={record !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:sm:max-w-md">
        {record && (
          <CorrectForm key={record.id} domain={domain} record={record} mayVoid={mayVoid} onDone={onClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function CorrectForm({
  domain,
  record,
  mayVoid,
  onDone,
}: {
  domain: Domain;
  record: EntryRecord;
  mayVoid: boolean;
  onDone: () => void;
}) {
  const { fields } = ENTRY_CONFIG[domain];
  // An order that has not been delivered yet is simply updated.
  const isOpenOrder = domain === "deliveries" && record.values.dispatchStatus !== "DELIVERED";
  const [draft, setDraft] = useState(() => toDraft(fields, record.values));
  const [reason, setReason] = useState("");
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const correct = useEntryMutation(domain, isOpenOrder ? "Order updated" : "Record corrected", onDone);
  const remove = useEntryMutation(domain, "Record voided", onDone);
  const isPending = correct.isPending || remove.isPending;
  const failed = correct.error ?? remove.error;
  const errors = { ...fieldErrors(failed instanceof ApiError ? failed.details : []), ...localErrors };

  const run = (method: "PATCH" | "DELETE") => {
    const version = record.version;
    const body = method === "PATCH" ? { version, reason, ...fromDraft(fields, draft) } : { version, reason };
    const schema = method === "PATCH" ? ENTRY_SCHEMAS[domain].correct : voidSchema;
    const result = schema.safeParse(body);
    const issues = result.success
      ? []
      : result.error.issues.map(({ path, message }) => ({ field: path.join("."), message }));
    if (method === "PATCH" && !isOpenOrder && !reason.trim()) {
      issues.push({ field: "reason", message: "Give a reason for the correction." });
    }
    setLocalErrors(fieldErrors(issues));
    if (issues.length > 0) return;
    (method === "PATCH" ? correct : remove).mutate({ method, id: record.id, body });
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {isOpenOrder ? "Update" : "Correct"} {record.title}
        </SheetTitle>
        <SheetDescription>
          {formatDay(record.day)}
          {record.submittedBy && `, submitted by ${record.submittedBy}`}. The previous values stay in the
          history.
        </SheetDescription>
      </SheetHeader>
      <form
        noValidate
        className="space-y-5 px-4 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          run("PATCH");
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <EntryFields
            fields={fields}
            draft={draft}
            errors={errors}
            onChange={(name, value) => setDraft((current) => ({ ...current, [name]: value }))}
          />
        </div>
        <Field
          label={isOpenOrder ? "Reason (optional)" : "Reason for the change"}
          hint="Kept in the audit history"
          error={errors.reason}
        >
          {(props) => (
            <textarea
              {...props}
              className={TEXTAREA_CLASS}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" disabled={isPending}>
            {correct.isPending ? "Saving…" : isOpenOrder ? "Save changes" : "Save correction"}
          </Button>
          {mayVoid && (
            <Button type="button" variant="destructive" disabled={isPending} onClick={() => run("DELETE")}>
              {remove.isPending ? "Voiding…" : "Void record"}
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
