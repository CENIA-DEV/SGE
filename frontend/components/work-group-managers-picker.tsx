"use client";

import { Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { PlatformUser, WorkGroupManager } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";

export type SelectedGroupManager = {
  user_id: string;
  name: string;
  email: string;
  is_superuser: boolean;
};

type AdminOption = SelectedGroupManager & {
  id: string;
  label: string;
};

type Props = {
  administrators: PlatformUser[];
  selected: SelectedGroupManager[];
  onChange: (next: SelectedGroupManager[]) => void;
  disabled?: boolean;
  id?: string;
};

export function toSelectedManagers(
  managers: WorkGroupManager[],
): SelectedGroupManager[] {
  return managers.map((manager) => ({
    user_id: manager.user_id,
    name: manager.name,
    email: manager.email,
    is_superuser: manager.is_superuser,
  }));
}

function toOption(admin: PlatformUser): AdminOption {
  const roleLabel = admin.is_superuser ? "plataforma" : "grupo";
  return {
    id: admin.id,
    user_id: admin.id,
    name: admin.name,
    email: admin.email,
    is_superuser: Boolean(admin.is_superuser),
    label: `${admin.name} · ${admin.email} · ${roleLabel}`,
  };
}

export function WorkGroupManagersPicker({
  administrators,
  selected,
  onChange,
  disabled = false,
  id = "group-managers",
}: Props) {
  const [pending, setPending] = useState<AdminOption | null>(null);

  const selectedIds = useMemo(
    () => new Set(selected.map((item) => item.user_id)),
    [selected],
  );

  const available = useMemo(
    () =>
      administrators
        .filter((admin) => admin.is_active && !selectedIds.has(admin.id))
        .map(toOption)
        .sort((a, b) => {
          if (a.is_superuser !== b.is_superuser) {
            return a.is_superuser ? 1 : -1;
          }
          return a.name.localeCompare(b.name, "es");
        }),
    [administrators, selectedIds],
  );

  const addPending = () => {
    if (!pending || disabled || selectedIds.has(pending.user_id)) return;
    onChange([
      ...selected,
      {
        user_id: pending.user_id,
        name: pending.name,
        email: pending.email,
        is_superuser: pending.is_superuser,
      },
    ]);
    setPending(null);
  };

  const removeManager = (userId: string) => {
    if (disabled) return;
    onChange(selected.filter((item) => item.user_id !== userId));
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Administradores del grupo *</Label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <Combobox
            items={available}
            value={pending}
            onValueChange={(value) => setPending(value as AdminOption | null)}
            itemToStringLabel={(item) => item?.label ?? ""}
            isItemEqualToValue={(a, b) => a.id === b.id}
          >
            <ComboboxInputGroup>
              <ComboboxInput
                id={id}
                placeholder="Buscar por nombre o correo…"
                disabled={disabled || available.length === 0}
              />
              <ComboboxClear aria-label="Limpiar selección" />
              <ComboboxTrigger aria-label="Abrir lista de administradores" />
            </ComboboxInputGroup>
            <ComboboxContent>
              <ComboboxEmpty>
                {available.length === 0
                  ? "No hay administradores disponibles para agregar."
                  : "Sin coincidencias."}
              </ComboboxEmpty>
              <ComboboxList>
                {(item: AdminOption) => (
                  <ComboboxItem key={item.id} value={item}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">{item.name}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {item.email}
                        {item.is_superuser ? " · plataforma" : " · grupo"}
                      </span>
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !pending}
          onClick={addPending}
          className="sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </Button>
      </div>

      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {selected.map((manager) => (
            <Badge
              key={manager.user_id}
              variant="outline"
              className="border-border bg-muted/40 text-foreground h-7 gap-1.5 pr-1"
            >
              <span className="max-w-[220px] truncate">
                {manager.name}
                <span className="text-muted-foreground font-normal">
                  {manager.is_superuser ? " · plataforma" : " · grupo"}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Quitar a ${manager.name}`}
                disabled={disabled}
                className="text-muted-foreground hover:text-foreground inline-flex size-5 items-center justify-center rounded-full disabled:opacity-50"
                onClick={() => removeManager(manager.user_id)}
              >
                <X className="size-3.5" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}

      <p className="text-muted-foreground text-xs">
        Puedes asignar administradores de plataforma y de grupo. Los de grupo
        solo pueden gestionar un grupo a la vez; los de plataforma pueden
        aparecer en varios.
      </p>
    </div>
  );
}
