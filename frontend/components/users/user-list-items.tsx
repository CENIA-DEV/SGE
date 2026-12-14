"use client";

import type { ReactNode } from "react";
import { Mail } from "lucide-react";
import type { PlatformUser } from "@/lib/api";
import { formatDate, initialsFromName } from "@/lib/session";
import { ActiveStatusControl } from "@/components/active-status-control";
import { CreatedByLink } from "@/components/created-by-link";
import { Card } from "@/components/ui/card";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { statusOf, type StatusValue } from "@/components/users/user-status";
import { WorkGroupsCell } from "@/components/users/work-groups-cell";

type UserListItemProps = {
  u: PlatformUser;
  showPermissions: boolean;
  canEditStatus: boolean;
  isStatusLocked?: (user: PlatformUser) => boolean;
  renderExtra?: (user: PlatformUser) => ReactNode;
  updatingId: string | null;
  onStatusChange: (user: PlatformUser, next: StatusValue) => void;
  setSelectedUser: (user: PlatformUser) => void;
  openCreatedBy: (createdById: string) => Promise<void>;
};

export function UserTableRow({
  u,
  showPermissions,
  canEditStatus,
  isStatusLocked,
  renderExtra,
  updatingId,
  onStatusChange,
  setSelectedUser,
  openCreatedBy,
}: UserListItemProps) {
  const inactive = !u.is_active;
  const editable = canEditStatus && !(isStatusLocked?.(u) ?? false);

  return (
    <TableRow
      className={cn(
        "cursor-pointer",
        inactive
          ? "bg-muted/40 text-muted-foreground hover:bg-muted/55"
          : "hover:bg-accent/50",
      )}
      onClick={() => setSelectedUser(u)}
    >
      <TableCell>
        <div
          className={cn("flex items-center gap-3", inactive && "opacity-70")}
        >
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              inactive
                ? "bg-muted text-muted-foreground"
                : "bg-primary/10 text-primary",
            )}
          >
            {initialsFromName(u.name)}
          </div>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-sm font-medium",
                inactive ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {u.name}
            </p>
            <p className="text-muted-foreground flex items-center gap-1 truncate text-xs">
              <Mail className="h-3 w-3 shrink-0" />
              {u.email}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground text-sm">
        <span
          className={cn(inactive ? "text-muted-foreground" : "text-foreground")}
        >
          {u.institution ?? "—"}
        </span>
        <br />
        <span className="text-xs">
          {u.position ?? (showPermissions ? "Administrador" : "Evaluador")}
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground text-sm">
        {showPermissions ? (
          <div
            className={cn("flex flex-wrap gap-1.5", inactive && "opacity-70")}
          >
            {renderExtra?.(u)}
          </div>
        ) : (
          (u.rut ?? "—")
        )}
      </TableCell>
      {showPermissions ? (
        <TableCell className="hidden lg:table-cell">
          <WorkGroupsCell groups={u.managed_groups ?? []} inactive={inactive} />
        </TableCell>
      ) : (
        <TableCell className="hidden lg:table-cell">
          <WorkGroupsCell groups={u.member_groups ?? []} inactive={inactive} />
        </TableCell>
      )}
      <TableCell className="text-muted-foreground text-sm">
        <CreatedByLink
          name={u.created_by_name}
          id={u.created_by_id}
          onOpen={openCreatedBy}
        />
      </TableCell>
      <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
        {formatDate(u.created_at)}
      </TableCell>
      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end">
          <ActiveStatusControl
            status={statusOf(u)}
            label={u.name}
            editable={editable}
            disabled={updatingId === u.id}
            onChange={(next) => onStatusChange(u, next)}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

export function UserGridCard({
  u,
  showPermissions,
  canEditStatus,
  isStatusLocked,
  renderExtra,
  updatingId,
  onStatusChange,
  setSelectedUser,
  openCreatedBy,
}: UserListItemProps) {
  const inactive = !u.is_active;
  const editable = canEditStatus && !(isStatusLocked?.(u) ?? false);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => setSelectedUser(u)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setSelectedUser(u);
        }
      }}
      className={cn(
        "border-border cursor-pointer p-4 shadow-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        inactive
          ? "bg-muted/40 hover:bg-muted/55"
          : "bg-card hover:border-primary/40 hover:bg-accent/30",
      )}
    >
      <div className={cn("flex items-start gap-3", inactive && "opacity-70")}>
        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            inactive
              ? "bg-muted text-muted-foreground"
              : "bg-primary/10 text-primary",
          )}
        >
          {initialsFromName(u.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-sm font-semibold",
              inactive ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {u.name}
          </p>
          <p className="text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-xs">
            <Mail className="h-3 w-3 shrink-0" />
            {u.email}
          </p>
          <p className="text-muted-foreground mt-2 truncate text-xs">
            {u.position ?? (showPermissions ? "Administrador" : "Evaluador")}
            {u.institution ? ` · ${u.institution}` : ""}
          </p>
          {!showPermissions && (
            <p className="text-muted-foreground mt-1 text-xs">
              RUT: {u.rut ?? "—"}
            </p>
          )}
          <p className="text-muted-foreground mt-1 text-xs">
            <CreatedByLink
              name={u.created_by_name}
              id={u.created_by_id}
              onOpen={openCreatedBy}
              prefix="Habilitado por: "
            />
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            Creado el: {formatDate(u.created_at)}
          </p>
          {showPermissions && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {renderExtra?.(u)}
            </div>
          )}
          <div className="mt-2 text-xs">
            <p className="text-muted-foreground mb-1">Grupo de trabajo</p>
            <WorkGroupsCell
              groups={
                showPermissions
                  ? (u.managed_groups ?? [])
                  : (u.member_groups ?? [])
              }
              inactive={inactive}
            />
          </div>
        </div>
      </div>

      <div
        className="mt-4 flex justify-end"
        onClick={(e) => e.stopPropagation()}
      >
        <ActiveStatusControl
          status={statusOf(u)}
          label={u.name}
          editable={editable}
          disabled={updatingId === u.id}
          onChange={(next) => onStatusChange(u, next)}
        />
      </div>
    </Card>
  );
}
