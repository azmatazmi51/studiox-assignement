"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, LogOut } from "lucide-react";
import { toast } from "sonner";
import { PasswordSheet } from "@/components/auth/password-sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api-client";
import { ROLE_LABELS } from "@/lib/permissions";
import { useApp } from "./app-context";

export function UserMenu() {
  const { user } = useApp();
  const [isPasswordOpen, setPasswordOpen] = useState(false);
  const signOut = useMutation({
    mutationFn: () => api("auth/logout", { method: "POST" }),
    // A full load, so that nothing cached for this user stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/login"),
    onError: (error) => toast.error(error.message),
  });
  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" className="h-10 gap-2 px-1.5" aria-label={`Account: ${user.name}`} />
          }
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          <span className="hidden flex-col items-start leading-tight 2xl:flex">
            <span className="text-sm">{user.name}</span>
            <span className="text-xs font-normal text-muted-foreground">{ROLE_LABELS[user.role]}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="px-2 py-1.5">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-xs text-muted-foreground">
              {ROLE_LABELS[user.role]}, {user.title}
            </p>
            <p className="text-xs text-muted-foreground">{user.email}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
            <KeyRound /> Change password
          </DropdownMenuItem>
          <DropdownMenuItem disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PasswordSheet open={isPasswordOpen} onOpenChange={setPasswordOpen} />
    </>
  );
}
