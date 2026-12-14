"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Network } from "lucide-react";
import {
  getMyWorkGroup,
  listMyWorkGroups,
  type WorkGroup,
  type WorkGroupDetail,
} from "@/lib/api";
import { MyWorkGroupsBrowser } from "@/components/my-work-groups-browser";
import { WorkGroupMembersDirectory } from "@/components/work-group-members-directory";
import { WorkGroupWorkspaceTabs } from "@/components/work-group-workspace-tabs";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

function GrupoDeTrabajoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("grupo");

  const [groups, setGroups] = useState<WorkGroup[]>([]);
  const [detail, setDetail] = useState<WorkGroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("integrantes");

  const shownDetail = requestedId && detail?.id === requestedId ? detail : null;

  useEffect(() => {
    let active = true;
    listMyWorkGroups()
      .then((data) => {
        if (!active) return;
        setGroups(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!requestedId) return;

    let active = true;
    getMyWorkGroup(requestedId).then((data) => {
      if (!active) return;
      if (!data) {
        toast.error("Grupo no encontrado.");
        router.replace("/grupo-de-trabajo");
        return;
      }
      setDetail(data);
    });
    return () => {
      active = false;
    };
  }, [requestedId, router]);

  useEffect(() => {
    if (!requestedId || groups.length === 0) return;
    if (!groups.some((g) => g.id === requestedId)) {
      toast.error("No perteneces a ese grupo de trabajo.");
      router.replace("/grupo-de-trabajo");
    }
  }, [requestedId, groups, router]);

  const openGroup = (id: string) => {
    setTab("integrantes");
    router.push(`/grupo-de-trabajo?grupo=${id}`);
  };

  if (loading) {
    return <p className="text-muted-foreground text-sm">Cargando grupos…</p>;
  }

  if (!requestedId) {
    if (groups.length === 0) {
      return (
        <div className="page-enter">
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            Grupo de trabajo
          </h1>
          <Card className="border-border mt-6 flex flex-col items-center gap-3 p-10 text-center shadow-none">
            <span className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-xl">
              <Network className="h-5 w-5" />
            </span>
            <div>
              <p className="text-foreground font-medium">
                Aún no perteneces a un grupo
              </p>
              <p className="text-muted-foreground mt-1 max-w-md text-sm">
                Cuando un administrador te agregue a un grupo de trabajo,
                aparecerá aquí junto a sus integrantes.
              </p>
            </div>
          </Card>
        </div>
      );
    }

    return (
      <div className="page-enter">
        <MyWorkGroupsBrowser
          groups={groups}
          loading={false}
          onOpenGroup={openGroup}
        />
      </div>
    );
  }

  if (!shownDetail) {
    return <p className="text-muted-foreground text-sm">Cargando grupo…</p>;
  }

  return (
    <div className="page-enter space-y-6">
      <div>
        <nav className="text-muted-foreground mb-3 flex flex-wrap items-center gap-1 text-xs">
          <Link href="/grupo-de-trabajo" className="gob-link">
            Grupos de trabajo
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground">{shownDetail.name}</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">
              {shownDetail.name}
            </h1>
            {shownDetail.description ? (
              <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
                {shownDetail.description}
              </p>
            ) : (
              <p className="text-muted-foreground mt-1 text-sm">
                Consulta los integrantes de tu equipo.
              </p>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            {shownDetail.member_count} integrante
            {shownDetail.member_count === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <WorkGroupWorkspaceTabs
        groupId={shownDetail.id}
        value={tab}
        onValueChange={setTab}
        integrantes={
          <WorkGroupMembersDirectory
            members={shownDetail.members}
            emptyDescription="No hay integrantes para mostrar."
          />
        }
      />
    </div>
  );
}

export default function GrupoDeTrabajoPage() {
  return (
    <Suspense
      fallback={
        <p className="text-muted-foreground text-sm">Cargando grupos…</p>
      }
    >
      <GrupoDeTrabajoContent />
    </Suspense>
  );
}
