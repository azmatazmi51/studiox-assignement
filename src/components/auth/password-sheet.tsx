"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, fieldErrors } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ApiError, api } from "@/lib/api-client";

export function PasswordSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Change password</SheetTitle>
          <SheetDescription>Your other devices will be signed out.</SheetDescription>
        </SheetHeader>
        <PasswordForm onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const save = useMutation({
    mutationFn: () => api("auth/password", { method: "PATCH", body: { currentPassword, newPassword } }),
    onSuccess: () => {
      toast.success("Password changed");
      onDone();
    },
    onError: (error) => {
      if (!(error instanceof ApiError && error.details.length)) toast.error(error.message);
    },
  });
  const errors = fieldErrors(save.error instanceof ApiError ? save.error.details : []);
  return (
    <form
      noValidate
      className="space-y-4 px-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <Field label="Current password" error={errors.currentPassword}>
        {(props) => (
          <Input
            {...props}
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrent(event.target.value)}
          />
        )}
      </Field>
      <Field label="New password" hint="At least 10 characters" error={errors.newPassword}>
        {(props) => (
          <Input
            {...props}
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNew(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
