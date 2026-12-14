"use client";

import type { FormEvent } from "react";
import { UserPlus } from "lucide-react";
import type { CurrentUser } from "@/lib/api";
import { EmailBulkUpload } from "@/components/email-bulk-upload";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type EvaluatorOption = {
  id: string;
  email: string;
  name: string;
  label: string;
};

export function WorkGroupAddMembers({
  me,
  addMode,
  setAddMode,
  evaluatorOptions,
  selectedEvaluator,
  setSelectedEvaluator,
  bulkEmails,
  setBulkEmails,
  adding,
  onAddIndividual,
  onAddBulk,
}: {
  me: CurrentUser | null;
  addMode: string;
  setAddMode: (mode: string) => void;
  evaluatorOptions: EvaluatorOption[];
  selectedEvaluator: EvaluatorOption | null;
  setSelectedEvaluator: (evaluator: EvaluatorOption | null) => void;
  bulkEmails: string[];
  setBulkEmails: (emails: string[]) => void;
  adding: boolean;
  onAddIndividual: (e: FormEvent) => Promise<void>;
  onAddBulk: () => Promise<void>;
}) {
  return (
    <>
      <div>
        <h2 className="text-foreground text-sm font-semibold">Integrantes</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          {me?.is_superuser
            ? "Busca evaluadores existentes o ingresa un correo nuevo para invitarlo al grupo. Al agregarlos se envía un correo de aviso."
            : "El buscador solo muestra evaluadores de tus grupos. También puedes invitar por correo a alguien nuevo. Al agregarlos se envía un aviso."}
        </p>
      </div>
      <Card className="border-border space-y-4 p-6 shadow-none">
        <Tabs value={addMode} onValueChange={setAddMode}>
          <TabsList>
            <TabsTrigger value="individual">Individual</TabsTrigger>
            <TabsTrigger value="masiva">Masiva</TabsTrigger>
          </TabsList>
          <TabsContent value="individual" className="mt-4">
            <form
              onSubmit={onAddIndividual}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <Label htmlFor="member-evaluator">Evaluador</Label>
                <Combobox
                  items={evaluatorOptions}
                  value={selectedEvaluator}
                  onValueChange={(value) =>
                    setSelectedEvaluator(value as EvaluatorOption | null)
                  }
                  itemToStringLabel={(item) => item?.label ?? ""}
                  isItemEqualToValue={(a, b) => a.id === b.id}
                >
                  <ComboboxInputGroup>
                    <ComboboxInput
                      id="member-evaluator"
                      placeholder="Buscar por nombre o correo…"
                      disabled={adding}
                    />
                    <ComboboxClear aria-label="Limpiar selección" />
                    <ComboboxTrigger aria-label="Abrir lista de evaluadores" />
                  </ComboboxInputGroup>
                  <ComboboxContent>
                    <ComboboxEmpty>
                      {evaluatorOptions.length === 0
                        ? me?.is_superuser
                          ? "No hay evaluadores disponibles para agregar."
                          : "No hay otros evaluadores bajo tu control para agregar. Usa la carga por correo para invitar a alguien nuevo."
                        : "Sin coincidencias."}
                    </ComboboxEmpty>
                    <ComboboxList>
                      {(item: EvaluatorOption) => (
                        <ComboboxItem key={item.id} value={item}>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate font-medium">
                              {item.name}
                            </span>
                            <span className="text-muted-foreground truncate text-xs">
                              {item.email}
                            </span>
                          </span>
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </div>
              <Button
                type="submit"
                disabled={adding || !selectedEvaluator}
                className="gap-2"
              >
                <UserPlus className="h-4 w-4" />
                {adding ? "Agregando…" : "Agregar"}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="masiva" className="mt-4 space-y-4">
            <EmailBulkUpload
              emails={bulkEmails}
              onEmailsChange={setBulkEmails}
              disabled={adding}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={adding || bulkEmails.length === 0}
                onClick={onAddBulk}
                className="gap-2"
              >
                <UserPlus className="h-4 w-4" />
                {adding
                  ? "Agregando…"
                  : `Agregar ${bulkEmails.length || ""}`.trim()}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </Card>
    </>
  );
}
