"use client";

import { withSelfSuffix } from "@/lib/session";

export function CreatedByLink({
  name,
  id,
  onOpen,
  className,
  prefix,
  currentUserId,
}: {
  name: string | null | undefined;
  id: string | null | undefined;
  onOpen: (createdById: string) => void;
  className?: string;
  prefix?: string;
  currentUserId?: string | null;
}) {
  if (!name) {
    return <span className={className}>{prefix ? `${prefix}—` : "—"}</span>;
  }

  const label = withSelfSuffix(name, id, currentUserId);

  if (!id) {
    return (
      <span className={className}>
        {prefix}
        {label}
      </span>
    );
  }

  return (
    <span className={className}>
      {prefix}
      <button
        type="button"
        className="gob-link-primary cursor-pointer font-medium"
        onClick={(e) => {
          e.stopPropagation();
          onOpen(id);
        }}
      >
        {label}
      </button>
    </span>
  );
}
