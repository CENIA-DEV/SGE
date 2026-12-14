"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Mail, Trash2 } from "lucide-react";
import type { WorkGroupMember } from "@/lib/api";
import { formatDate, initialsFromName } from "@/lib/session";
import {
  compareText,
  dateMs,
  SortableHead,
  ViewModeToggle,
  type SortDir,
  type ViewMode,
} from "@/components/directory";
import { EmptyResults } from "@/components/empty-results";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchField } from "@/components/ui/search-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type SortKey = "name" | "email" | "added_at";

const SORT_DIRECTION_LABEL: Record<SortKey, Record<SortDir, string>> = {
  name: { asc: "A–Z", desc: "Z–A" },
  email: { asc: "A–Z", desc: "Z–A" },
  added_at: { asc: "Más antiguos", desc: "Más recientes" },
};

function RemoveMemberButton({
  memberName,
  disabled,
  onRemove,
}: {
  memberName: string;
  disabled?: boolean;
  onRemove: () => void;
}) {
  const label = `Eliminar integrante`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            onClick={onRemove}
            aria-label={`${label}: ${memberName}`}
            className="shrink-0"
          />
        }
      >
        <Trash2 className="text-destructive h-4 w-4" />
      </TooltipTrigger>
      <TooltipContent side="left" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function compareMembers(
  a: WorkGroupMember,
  b: WorkGroupMember,
  key: SortKey,
  dir: SortDir,
): number {
  let diff = 0;
  if (key === "added_at") {
    diff = dateMs(a.added_at) - dateMs(b.added_at);
  } else if (key === "email") {
    diff = compareText(a.email, b.email);
  } else {
    diff = compareText(a.name, b.name);
  }
  if (diff === 0 && key !== "name") {
    diff = compareText(a.name, b.name);
  }
  return dir === "asc" ? diff : -diff;
}

export function WorkGroupMembersDirectory({
  members,
  emptyDescription = "Este grupo aún no tiene integrantes.",
  canManage = false,
  removingId = null,
  onRemove,
  header,
}: {
  members: WorkGroupMember[];
  emptyDescription?: string;
  canManage?: boolean;
  removingId?: string | null;
  onRemove?: (userId: string, memberName: string) => void;
  header?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [viewMode, setViewMode] = useState<ViewMode>("table");

  const onSort = (column: SortKey) => {
    if (sortKey === column) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(column);
    setSortDir(column === "added_at" ? "desc" : "asc");
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const next = members.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.added_by_name ?? "").toLowerCase().includes(q),
    );
    next.sort((a, b) => compareMembers(a, b, sortKey, sortDir));
    return next;
  }, [members, query, sortKey, sortDir]);

  if (members.length === 0) {
    return (
      <div className="space-y-4">
        {header}
        <Card className="border-border bg-card p-0 shadow-none">
          <EmptyResults description={emptyDescription} />
        </Card>
      </div>
    );
  }

  return (
    <TooltipProvider delay={400}>
      <div className="space-y-4">
        {header}
        <Card className="border-border bg-card gob-elevation-1 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o correo…"
              className="min-w-[240px] flex-1"
              aria-label="Buscar integrantes"
            />
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        </Card>

        {viewMode === "table" ? (
          <Card className="border-border bg-card overflow-hidden p-0 shadow-none">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <SortableHead
                    label="Nombre"
                    column="name"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <SortableHead
                    label="Correo"
                    column="email"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <SortableHead
                    label="Agregado"
                    column="added_at"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                    className="hidden sm:table-cell"
                  />
                  {canManage ? <TableHead className="w-12" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((member) => (
                  <TableRow key={member.id} className="hover:bg-accent/50">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                          {initialsFromName(member.name)}
                        </div>
                        <p className="text-foreground truncate text-sm font-medium">
                          {member.name}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {member.email}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm sm:table-cell">
                      {formatDate(member.added_at)}
                      {member.added_by_name ? (
                        <span className="block text-xs">
                          por {member.added_by_name}
                        </span>
                      ) : null}
                    </TableCell>
                    {canManage && onRemove ? (
                      <TableCell className="text-right">
                        <RemoveMemberButton
                          memberName={member.name}
                          disabled={removingId === member.user_id}
                          onRemove={() => onRemove(member.user_id, member.name)}
                        />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {filtered.length === 0 ? (
              <EmptyResults description="Ajusta la búsqueda para ver integrantes." />
            ) : null}
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="border-border bg-card p-0 shadow-none">
            <EmptyResults description="Ajusta la búsqueda para ver integrantes." />
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((member) => (
              <Card
                key={member.id}
                className="border-border bg-card p-4 shadow-none"
              >
                <div className="flex items-start gap-3">
                  <div className="bg-primary/10 text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                    {initialsFromName(member.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-semibold">
                      {member.name}
                    </p>
                    <p className="text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-xs">
                      <Mail className="h-3 w-3 shrink-0" />
                      {member.email}
                    </p>
                    <p className="text-muted-foreground mt-2 text-xs">
                      Agregado: {formatDate(member.added_at)}
                    </p>
                    {member.added_by_name ? (
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        por {member.added_by_name}
                      </p>
                    ) : null}
                  </div>
                  {canManage && onRemove ? (
                    <RemoveMemberButton
                      memberName={member.name}
                      disabled={removingId === member.user_id}
                      onRemove={() => onRemove(member.user_id, member.name)}
                    />
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
