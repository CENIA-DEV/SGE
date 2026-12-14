"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export function WorkGroupsCell({
  groups,
  inactive = false,
}: {
  groups: { id: string; name: string }[];
  inactive?: boolean;
}) {
  if (groups.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className={cn("flex flex-col gap-0.5", inactive && "opacity-70")}>
      {groups.map((group) => (
        <Link
          key={group.id}
          href={`/admin/grupos-de-trabajo/${group.id}`}
          className="gob-link-primary truncate text-sm font-medium"
          onClick={(e) => e.stopPropagation()}
        >
          {group.name}
        </Link>
      ))}
    </div>
  );
}
