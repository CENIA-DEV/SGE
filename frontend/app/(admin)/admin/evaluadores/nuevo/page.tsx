"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import {
  adminCreateUser,
  adminCreateUsersBulk,
  adminListWorkGroups,
  getMe,
  type CurrentUser,
  type WorkGroup,
} from "@/lib/api";
import {
  InviteBulkCard,
  InviteEmailCard,
  toastBulkCreateResult,
} from "@/components/user-invite-form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

type GroupOption = {
  id: string;
  name: string;
  description: string | null;
  label: string;
};

function toGroupOption(group: WorkGroup): GroupOption {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    label: group.description
      ? `${group.name} · ${group.description}`
      : group.name,
  };
}

export default function NewEvaluatorPage() {
  const router = useRouter();

  const [mode, setMode] = useState("individual");
  const [email, setEmail] = useState("");
  const [bulkEmails, setBulkEmails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [groupOptions, setGroupOptions] = useState<GroupOption[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupOption | null>(null);
  const [loadingAccess, setLoadingAccess] = useState(true);

  useEffect(() => {
    Promise.all([getMe(), adminListWorkGroups()])
      .then(([user, availableGroups]) => {
        if (user && !user.is_superuser && !user.can_create_evaluators) {
          toast.error("No tienes permisos para crear evaluadores.");
          router.replace("/admin/evaluadores");
          return;
        }
        setMe(user);
        const activeGroups = availableGroups
          .filter(
            (group) =>
              group.is_active &&
              (user?.is_superuser ||
                group.managers.some((manager) => manager.user_id === user?.id)),
          )
          .map(toGroupOption)
          .sort((a, b) => a.name.localeCompare(b.name, "es"));
        setGroupOptions(activeGroups);
        if (!user?.is_superuser && activeGroups.length === 1) {
          setSelectedGroup(activeGroups[0]);
        }
      })
      .finally(() => setLoadingAccess(false));
  }, [router]);

  const requiresGroup = Boolean(me && !me.is_superuser);
  const hasNoManagedGroups = requiresGroup && groupOptions.length === 0;
  const hasRequiredGroup = !requiresGroup || Boolean(selectedGroup);
  const formsDisabled = submitting || hasNoManagedGroups;

  const canSubmitIndividual = useMemo(
    () => Boolean(email.trim()) && hasRequiredGroup && !formsDisabled,
    [email, formsDisabled, hasRequiredGroup],
  );
  const canSubmitBulk = useMemo(
    () => bulkEmails.length > 0 && hasRequiredGroup && !formsDisabled,
    [bulkEmails.length, formsDisabled, hasRequiredGroup],
  );

  const submitIndividual = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitIndividual) return;

    setSubmitting(true);
    setError(null);

    const result = await adminCreateUser({
      email: email.trim(),
      role: "evaluador",
      ...(selectedGroup ? { group_id: selectedGroup.id } : {}),
    });

    setSubmitting(false);

    if (!result.ok) {
      const message =
        result.error ??
        "No se pudo agregar el evaluador. Inténtalo nuevamente.";
      setError(message);
      toast.error(message);
      return;
    }

    toast.success("Evaluador agregado", {
      description: `Se envió un correo con credenciales temporales a ${result.user?.email}`,
    });
    router.push("/admin/evaluadores");
  };

  const submitBulk = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitBulk) return;

    setSubmitting(true);
    setError(null);

    const result = await adminCreateUsersBulk({
      emails: bulkEmails,
      role: "evaluador",
      ...(selectedGroup ? { group_id: selectedGroup.id } : {}),
    });

    setSubmitting(false);

    if (!result.ok || !result.result) {
      const message =
        result.error ??
        "No se pudo completar la carga masiva. Inténtalo nuevamente.";
      setError(message);
      toast.error(message);
      return;
    }

    const { created, failed } = result.result;
    toastBulkCreateResult(result.result, "evaluador");

    if (created.length > 0) {
      router.push("/admin/evaluadores");
    } else {
      setError(
        failed[0]?.error ??
          "No se agregó ningún evaluador. Revisa los correos e inténtalo nuevamente.",
      );
    }
  };

  if (loadingAccess) {
    return <p className="text-muted-foreground text-sm">Cargando…</p>;
  }

  return (
    <div className="page-enter mx-auto max-w-2xl">
      <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
        <Link href="/admin/evaluadores" className="gob-link">
          Evaluadores
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground">Agregar evaluador</span>
      </div>

      <div className="mb-6">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Agregar evaluador
        </h1>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          Agrega uno por correo o carga un Excel con varios. Cada persona deberá
          completar su perfil y cambiar la contraseña temporal en el primer
          acceso.
          {requiresGroup
            ? " Todos los evaluadores se asignarán al grupo seleccionado."
            : ""}
        </p>
      </div>

      {requiresGroup ? (
        <Card className="border-border bg-card mb-5 space-y-2 p-5 shadow-none">
          <Label htmlFor="evaluator-group">Grupo de trabajo *</Label>
          <Combobox
            items={groupOptions}
            value={selectedGroup}
            onValueChange={(value) =>
              setSelectedGroup(value as GroupOption | null)
            }
            itemToStringLabel={(item) => item?.label ?? ""}
            isItemEqualToValue={(a, b) => a.id === b.id}
          >
            <ComboboxInputGroup>
              <ComboboxInput
                id="evaluator-group"
                placeholder="Buscar grupo por nombre…"
                disabled={formsDisabled}
              />
              <ComboboxClear aria-label="Limpiar grupo" />
              <ComboboxTrigger aria-label="Abrir lista de grupos" />
            </ComboboxInputGroup>
            <ComboboxContent>
              <ComboboxEmpty>
                {groupOptions.length === 0
                  ? "No tienes grupos de trabajo asignados."
                  : "Sin coincidencias."}
              </ComboboxEmpty>
              <ComboboxList>
                {(item: GroupOption) => (
                  <ComboboxItem key={item.id} value={item}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">{item.name}</span>
                      {item.description ? (
                        <span className="text-muted-foreground truncate text-xs">
                          {item.description}
                        </span>
                      ) : null}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          {hasNoManagedGroups ? (
            <p className="text-destructive text-xs" role="alert">
              No puedes agregar evaluadores sin tener un grupo de trabajo a
              cargo.
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              Solo puedes asignar evaluadores a grupos que administras.
            </p>
          )}
        </Card>
      ) : null}

      <Tabs
        value={mode}
        onValueChange={(v) => {
          if (v) {
            setMode(v);
            setError(null);
          }
        }}
        className="gap-5"
      >
        <TabsList>
          <TabsTrigger value="individual">Individual</TabsTrigger>
          <TabsTrigger value="masiva">Carga masiva</TabsTrigger>
        </TabsList>

        <TabsContent value="individual">
          <form onSubmit={submitIndividual} className="space-y-5">
            <InviteEmailCard
              email={email}
              onEmailChange={setEmail}
              required
              disabled={formsDisabled}
            />

            {error && mode === "individual" ? (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            ) : null}

            <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/admin/evaluadores")}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSubmitIndividual}>
                {submitting ? "Agregando…" : "Agregar evaluador"}
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="masiva">
          <form onSubmit={submitBulk} className="space-y-5">
            <InviteBulkCard
              emails={bulkEmails}
              onEmailsChange={setBulkEmails}
              disabled={formsDisabled}
            />

            {error && mode === "masiva" ? (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            ) : null}

            <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/admin/evaluadores")}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSubmitBulk}>
                {submitting
                  ? "Agregando…"
                  : `Agregar ${bulkEmails.length || ""} evaluador${bulkEmails.length === 1 ? "" : "es"}`.trim()}
              </Button>
            </div>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}
