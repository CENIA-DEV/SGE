"use client";

import type { ReactNode } from "react";
import { FolderKanban, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorkGroupMemberProcesses } from "@/components/work-group-member-processes";

export function WorkGroupWorkspaceTabs({
  groupId,
  value,
  onValueChange,
  integrantes,
  forAdmin = false,
  processDetailHref,
}: {
  groupId: string;
  value: string;
  onValueChange: (value: string) => void;
  integrantes: ReactNode;
  forAdmin?: boolean;
  processDetailHref?: (id: string) => string;
}) {
  return (
    <Tabs value={value} onValueChange={onValueChange}>
      <TabsList>
        <TabsTrigger value="integrantes" className="gap-1.5">
          <Users className="h-3.5 w-3.5" />
          Integrantes
        </TabsTrigger>
        {forAdmin ? (
          <TabsTrigger value="procesos" className="gap-1.5">
            <FolderKanban className="h-3.5 w-3.5" />
            Procesos de los integrantes
          </TabsTrigger>
        ) : null}
      </TabsList>

      <TabsContent value="integrantes" className="mt-4">
        {integrantes}
      </TabsContent>

      {forAdmin ? (
        <TabsContent value="procesos" className="mt-4">
          <WorkGroupMemberProcesses
            key={groupId}
            groupId={groupId}
            detailHref={processDetailHref}
          />
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
