"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/layout/app-context";
import { Field, SelectControl, fieldErrors } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { ErrorState } from "@/components/shared/states";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api-client";
import { formatTimestamp } from "@/lib/format";
import { ROLES, ROLE_LABELS, canAdminister, portalOf, type Role } from "@/lib/permissions";
import type { FactoryRef } from "@/types/auth";
import type { UserItem } from "@/types/user";

export function UsersView({ factories }: { factories: FactoryRef[] }) {
  const { timeZone } = useApp();
  const [editing, setEditing] = useState<UserItem | "new" | null>(null);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["users"],
    queryFn: ({ signal }) => api<UserItem[]>("users", { signal }),
  });

  const columns: Column<UserItem>[] = [
    {
      id: "name",
      header: "Name",
      sortValue: (user) => user.name,
      cell: (user) => (
        <>
          <span className="block font-medium">{user.name}</span>
          <span className="block text-xs text-muted-foreground">{user.email}</span>
        </>
      ),
    },
    {
      id: "role",
      header: "Role",
      sortValue: (user) => ROLES.indexOf(user.role),
      cell: (user) => (
        <>
          <span className="block">{ROLE_LABELS[user.role]}</span>
          <span className="block text-xs text-muted-foreground">{user.title}</span>
        </>
      ),
    },
    {
      id: "factories",
      header: "Factories",
      sortValue: (user) => user.factories[0]?.code ?? null,
      cell: (user) =>
        portalOf(user.role) === "management"
          ? "All factories"
          : user.factories.map(({ name }) => name).join(", "),
    },
    {
      id: "lastLogin",
      header: "Last sign-in",
      sortValue: (user) => user.lastLoginAt,
      cell: (user) => (user.lastLoginAt ? formatTimestamp(user.lastLoginAt, timeZone) : "Never"),
    },
    {
      id: "status",
      header: "Access",
      sortValue: (user) => Number(user.isActive),
      cell: (user) =>
        user.isActive ? "Active" : <span className="font-medium text-critical-ink">Deactivated</span>,
    },
    {
      id: "actions",
      header: "Actions",
      cell: (user) =>
        user.canEdit && (
          <Button
            variant="ghost"
            size="sm"
            className="text-primary"
            aria-label={`Edit ${user.name}`}
            onClick={() => setEditing(user)}
          >
            Edit
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Users & Access"
        description="Factory users only see and change the plants assigned to them"
      >
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add user
        </Button>
      </PageHeader>
      {isError ? (
        <div className="rounded-lg border bg-card">
          <ErrorState message={error.message} onRetry={() => refetch()} />
        </div>
      ) : !data ? (
        <Skeleton className="h-96 bg-border/70" />
      ) : (
        <DataTable
          title="Users"
          columns={columns}
          rows={data}
          rowKey={(user) => user.id}
          searchText={(user) =>
            `${user.name} ${user.email} ${ROLE_LABELS[user.role]} ${user.factories.map(({ name }) => name).join(" ")}`
          }
          searchPlaceholder="Search name, role or factory"
        />
      )}
      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:sm:max-w-md">
          {editing && (
            <UserForm
              key={editing === "new" ? "new" : editing.id}
              user={editing === "new" ? null : editing}
              factories={factories}
              onDone={() => setEditing(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function UserForm({
  user,
  factories,
  onDone,
}: {
  user: UserItem | null;
  factories: FactoryRef[];
  onDone: () => void;
}) {
  const actor = useApp().user;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    title: user?.title ?? "",
    role: user?.role ?? ("PRODUCTION_SUPERVISOR" as Role),
    factoryIds: user?.factories.map(({ id }) => id) ?? [],
    isActive: user?.isActive ?? true,
    password: "",
  });
  const set = (patch: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...patch }));
  const save = useMutation({
    mutationFn: () => {
      const { email, isActive, ...shared } = draft;
      return user
        ? api(`users/${user.id}`, { method: "PATCH", body: { ...shared, isActive } })
        : api("users", { method: "POST", body: { ...shared, email } });
    },
    onSuccess: () => {
      toast.success(user ? "User updated" : "User added");
      onDone();
      return queryClient.invalidateQueries();
    },
    onError: (error) => {
      if (!(error instanceof ApiError && error.details.length > 0)) toast.error(error.message);
    },
  });
  const errors = fieldErrors(save.error instanceof ApiError ? save.error.details : []);
  const text = (
    name: "name" | "email" | "title" | "password",
    label: string,
    type = "text",
    hint?: string,
  ) => (
    <Field label={label} hint={hint} error={errors[name]}>
      {(props) => (
        <Input
          {...props}
          type={type}
          autoComplete={type === "password" ? "new-password" : "off"}
          value={draft[name]}
          onChange={(event) => set({ [name]: event.target.value })}
        />
      )}
    </Field>
  );

  return (
    <>
      <SheetHeader>
        <SheetTitle>{user ? `Edit ${user.name}` : "Add user"}</SheetTitle>
        <SheetDescription>{user ? user.email : "Give the password to the user in person."}</SheetDescription>
      </SheetHeader>
      <form
        noValidate
        className="space-y-4 px-4 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        {text("name", "Name")}
        {!user && text("email", "Email", "email")}
        {text("title", "Job title")}
        <Field label="Role" error={errors.role}>
          {(props) => (
            <SelectControl
              {...props}
              options={ROLES.filter((role) => canAdminister(actor.role, role)).map((role) => ({
                value: role,
                label: ROLE_LABELS[role],
              }))}
              value={draft.role}
              onChange={(role) => set({ role: role as Role })}
            />
          )}
        </Field>
        {portalOf(draft.role) === "factory" && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Factories</legend>
            <div className="space-y-1.5">
              {factories.map((factory) => (
                <label key={factory.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={draft.factoryIds.includes(factory.id)}
                    onChange={(event) =>
                      set({
                        factoryIds: event.target.checked
                          ? [...draft.factoryIds, factory.id]
                          : draft.factoryIds.filter((id) => id !== factory.id),
                      })
                    }
                  />
                  {factory.name}
                </label>
              ))}
            </div>
            {errors.factoryIds && (
              <p role="alert" className="mt-1 text-xs text-critical-ink">
                {errors.factoryIds}
              </p>
            )}
          </fieldset>
        )}
        {text(
          "password",
          user ? "New password (optional)" : "Password",
          "password",
          user ? "Setting one signs the user out everywhere" : "At least 10 characters",
        )}
        {user && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={draft.isActive}
              onChange={(event) => set({ isActive: event.target.checked })}
            />
            Can sign in
          </label>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : user ? "Save changes" : "Add user"}
        </Button>
      </form>
    </>
  );
}
