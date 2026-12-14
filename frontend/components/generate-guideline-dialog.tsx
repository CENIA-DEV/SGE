"use client";

import { useState } from "react";
import { STAFF_CATEGORY_OPTIONS, type StaffCategory } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type GenerateGuidelineInput = {
  staffCategory: StaffCategory;
};

type GenerateGuidelineDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: GenerateGuidelineInput) => void;
};

export function GenerateGuidelineDialog({
  open,
  onOpenChange,
  onConfirm,
}: GenerateGuidelineDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Remounted each time the dialog opens, so the estamento selection
            never carries over from a previous session. */}
        <GenerateGuidelineForm
          key={open ? "open" : "closed"}
          onCancel={() => onOpenChange(false)}
          onConfirm={(input) => {
            onConfirm(input);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function GenerateGuidelineForm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (input: GenerateGuidelineInput) => void;
}) {
  const [staffCategory, setStaffCategory] = useState<StaffCategory | "">("");

  const canSubmit = staffCategory !== "";

  return (
    <>
      <DialogHeader>
        <DialogTitle>Generar pauta</DialogTitle>
        <DialogDescription>
          Indica el tipo de cargo a evaluar. La pauta se genera a partir de él y
          del perfil ya registrado en el proceso, y luego puedes ajustarla en el
          editor.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-1">
        <div className="space-y-1.5">
          <Label htmlFor="generate-guideline-staff-category">
            Tipo de cargo a evaluar *
          </Label>
          <Select
            value={staffCategory}
            onValueChange={(value) => setStaffCategory(value as StaffCategory)}
          >
            <SelectTrigger
              id="generate-guideline-staff-category"
              className="w-full"
            >
              <SelectValue placeholder="Selecciona un estamento" />
            </SelectTrigger>
            <SelectContent>
              {STAFF_CATEGORY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={!canSubmit}
          onClick={() =>
            onConfirm({ staffCategory: staffCategory as StaffCategory })
          }
        >
          Generar
        </Button>
      </DialogFooter>
    </>
  );
}
