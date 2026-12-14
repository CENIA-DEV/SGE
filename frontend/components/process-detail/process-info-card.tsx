"use client";

import { useEffect, useState } from "react";
import { CalendarDays, UserRound } from "lucide-react";
import {
  getMe,
  getUserProfile,
  type CurrentUser,
  type EvaluationProcess,
  type PlatformUser,
} from "@/lib/api";
import { CreatedByLink } from "@/components/created-by-link";
import { UserProfileSheet } from "@/components/user-profile-sheet";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/session";
import { MetaItem } from "./meta-item";

/**
 * Creator and dates of the process, shown in the sidebar, plus the side sheet
 * that opens the creator's profile.
 */
export function ProcessInfoCard({ process }: { process: EvaluationProcess }) {
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [openingCreatedBy, setOpeningCreatedBy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMe().then((user) => {
      if (!cancelled) setMe(user);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const canEditPermissions = Boolean(me?.is_superuser || me?.can_create_admins);
  const canEditProfile = Boolean(
    me?.is_superuser || me?.can_edit_evaluator_profiles,
  );

  const openCreatedBy = async (createdById: string) => {
    if (openingCreatedBy) return;
    if (selectedUser?.id === createdById) return;

    setOpeningCreatedBy(true);
    const creator = await getUserProfile(createdById);
    setOpeningCreatedBy(false);

    if (!creator) {
      toast.error("No se pudo abrir el perfil de quien creó el proceso.");
      return;
    }
    setSelectedUser(creator);
  };

  return (
    <>
      <Card className="border-border bg-card p-5 shadow-none">
        <h2 className="text-foreground mb-4 text-sm font-semibold">
          Información del proceso
        </h2>
        <div className="space-y-4">
          {process.created_by_name || process.created_by_id ? (
            <div className="flex items-start gap-3">
              <div className="bg-primary/10 text-primary mt-0.5 flex h-8 w-8 items-center justify-center rounded-md">
                <UserRound className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-muted-foreground text-xs">Creado por</p>
                <p className="text-foreground text-sm font-semibold">
                  <CreatedByLink
                    name={process.created_by_name}
                    id={process.created_by_id}
                    onOpen={openCreatedBy}
                    currentUserId={me?.id}
                  />
                </p>
              </div>
            </div>
          ) : null}
          <MetaItem
            icon={CalendarDays}
            label="Creado"
            value={formatDateTime(process.created_at)}
          />
          <MetaItem
            icon={CalendarDays}
            label="Última modificación"
            value={formatDateTime(process.updated_at)}
          />
        </div>
      </Card>

      <UserProfileSheet
        user={selectedUser}
        open={selectedUser !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        editor={me}
        canEditPermissions={canEditPermissions}
        canEditProfile={canEditProfile}
        onOpenCreatedBy={openCreatedBy}
        onUserUpdated={(updated) => setSelectedUser(updated)}
      />
    </>
  );
}
