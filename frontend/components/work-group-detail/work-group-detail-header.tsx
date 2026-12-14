"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { WorkGroupDetail } from "@/lib/api";
import { formatDate } from "@/lib/session";
import { CreatedByLink } from "@/components/created-by-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function WorkGroupDetailHeader({
  group,
  manage,
  saving,
  openCreatedBy,
  toggleActive,
}: {
  group: WorkGroupDetail;
  manage: boolean;
  saving: boolean;
  openCreatedBy: (createdById: string) => Promise<void>;
  toggleActive: () => Promise<void>;
}) {
  return (
    <div>
      <nav className="text-muted-foreground mb-3 flex flex-wrap items-center gap-1 text-xs">
        <Link href="/admin/grupos-de-trabajo" className="gob-link">
          Grupos de trabajo
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground">{group.name}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            {group.name}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {group.member_count} integrante
            {group.member_count === 1 ? "" : "s"}
            {(group.managers ?? []).length > 0 ? (
              <>
                {" · administrado por "}
                {(group.managers ?? []).map((manager, index) => (
                  <span key={manager.user_id}>
                    {index > 0 ? ", " : null}
                    <CreatedByLink
                      name={manager.name}
                      id={manager.user_id}
                      onOpen={openCreatedBy}
                    />
                  </span>
                ))}
              </>
            ) : null}
            {` · ${formatDate(group.created_at)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={
              group.is_active
                ? "border-success/30 bg-success-muted text-success"
                : undefined
            }
          >
            {group.is_active ? "Activo" : "Inactivo"}
          </Badge>
          {manage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={toggleActive}
            >
              {group.is_active ? "Desactivar" : "Activar"}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
