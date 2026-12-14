"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import {
  adminCreateUser,
  adminCreateUsersBulk,
  getMe,
  type CurrentUser,
} from "@/lib/api";
import {
  InviteBulkCard,
  InviteEmailCard,
  toastBulkCreateResult,
} from "@/components/user-invite-form";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { AdminKindCard } from "@/components/users/admin-kind-card";
import { NewAdminPermissionsCard } from "@/components/users/new-admin-permissions-card";
import { useNewAdminPermissions } from "@/components/users/use-new-admin-permissions";

export default function NewAdministratorPage() {
  const router = useRouter();

  const [me, setMe] = useState<CurrentUser | null>(null);
  const [mode, setMode] = useState("individual");
  const [email, setEmail] = useState("");
  const [bulkEmails, setBulkEmails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const permissions = useNewAdminPermissions(me);
  const {
    isGroupAdministrator,
    selectGroupAdministrator,
    selectPlatformSuperadmin,
    permissionsPayload,
  } = permissions;

  useEffect(() => {
    getMe().then((user) => {
      setMe(user);
      if (user && !user.is_superuser) {
        toast.error("Solo un superadmin puede crear administradores.");
        router.replace("/admin/administradores");
      }
    });
  }, [router]);

  const canSubmitIndividual = Boolean(email.trim()) && !submitting;
  const canSubmitBulk = bulkEmails.length > 0 && !submitting;

  const submitIndividual = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitIndividual) return;

    setSubmitting(true);
    setError(null);

    const result = await adminCreateUser({
      email: email.trim(),
      role: "admin",
      ...permissionsPayload,
    });

    setSubmitting(false);

    if (!result.ok) {
      const message =
        result.error ??
        "No se pudo agregar el administrador. Inténtalo nuevamente.";
      setError(message);
      toast.error(message);
      return;
    }

    toast.success("Administrador agregado", {
      description: `Se envió un correo con credenciales temporales a ${result.user?.email}`,
    });
    router.push("/admin/administradores");
  };

  const submitBulk = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitBulk) return;

    setSubmitting(true);
    setError(null);

    const result = await adminCreateUsersBulk({
      emails: bulkEmails,
      role: "admin",
      ...permissionsPayload,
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
    toastBulkCreateResult(result.result, "administrador");

    if (created.length > 0) {
      router.push("/admin/administradores");
    } else {
      setError(
        failed[0]?.error ??
          "No se agregó ningún administrador. Revisa los correos e inténtalo nuevamente.",
      );
    }
  };

  return (
    <div className="page-enter mx-auto max-w-2xl">
      <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
        <Link href="/admin/administradores" className="gob-link">
          Administradores
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground">Agregar administrador</span>
      </div>

      <div className="mb-6">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Agregar administrador
        </h1>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          Agrega uno por correo o carga un Excel con varios. Cada persona deberá
          completar su perfil y cambiar la contraseña temporal en el primer
          acceso. Los permisos marcados aplican a todos los de la lista.
        </p>
      </div>

      <div className="space-y-5">
        <AdminKindCard
          isGroupAdministrator={isGroupAdministrator}
          selectGroupAdministrator={selectGroupAdministrator}
          selectPlatformSuperadmin={selectPlatformSuperadmin}
        />

        <Tabs
          value={mode}
          onValueChange={(v) => {
            if (v) {
              setMode(v);
              setError(null);
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="individual">Individual</TabsTrigger>
            <TabsTrigger value="masiva">Carga masiva</TabsTrigger>
          </TabsList>

          <TabsContent value="individual" className="mt-5">
            <InviteEmailCard email={email} onEmailChange={setEmail} />
          </TabsContent>

          <TabsContent value="masiva" className="mt-5">
            <InviteBulkCard
              emails={bulkEmails}
              onEmailsChange={setBulkEmails}
              disabled={submitting}
            />
          </TabsContent>
        </Tabs>

        <NewAdminPermissionsCard mode={mode} permissions={permissions} />

        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}

        <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/admin/administradores")}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={
              mode === "individual" ? !canSubmitIndividual : !canSubmitBulk
            }
            onClick={(e) => {
              if (mode === "individual") {
                void submitIndividual(e as unknown as FormEvent);
              } else {
                void submitBulk(e as unknown as FormEvent);
              }
            }}
          >
            {submitting
              ? "Agregando…"
              : mode === "masiva"
                ? `Agregar ${bulkEmails.length || ""} administrador${bulkEmails.length === 1 ? "" : "es"}`.trim()
                : "Agregar administrador"}
          </Button>
        </div>
      </div>
    </div>
  );
}
