"use client";

import type { FormEvent } from "react";
import type { CurrentUser, PlatformUser, WorkGroupDetail } from "@/lib/api";
import {
  WorkGroupManagersPicker,
  type SelectedGroupManager,
} from "@/components/work-group-managers-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function WorkGroupMetaCard({
  group,
  me,
  manage,
  name,
  setName,
  description,
  setDescription,
  administrators,
  managers,
  setManagers,
  saving,
  saveMeta,
}: {
  group: WorkGroupDetail;
  me: CurrentUser | null;
  manage: boolean;
  name: string;
  setName: (name: string) => void;
  description: string;
  setDescription: (description: string) => void;
  administrators: PlatformUser[];
  managers: SelectedGroupManager[];
  setManagers: (managers: SelectedGroupManager[]) => void;
  saving: boolean;
  saveMeta: (e: FormEvent) => Promise<void>;
}) {
  return manage ? (
    <Card className="border-border p-6 shadow-none">
      <form onSubmit={saveMeta} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Nombre</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Descripción</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
          />
        </div>
        {me?.is_superuser ? (
          <WorkGroupManagersPicker
            administrators={administrators}
            selected={managers}
            onChange={setManagers}
            disabled={saving}
          />
        ) : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={
              saving ||
              !name.trim() ||
              (Boolean(me?.is_superuser) && managers.length === 0)
            }
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </Card>
  ) : group.description ? (
    <Card className="border-border p-6 shadow-none">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        Descripción
      </p>
      <p className="text-foreground mt-2 text-sm whitespace-pre-wrap">
        {group.description}
      </p>
    </Card>
  ) : null;
}
