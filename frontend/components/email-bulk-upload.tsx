"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Trash2, Upload, X } from "lucide-react";
import { parseEmailsFromSpreadsheet } from "@/lib/parse-emails-spreadsheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

type EmailBulkUploadProps = {
  emails: string[];
  onEmailsChange: (emails: string[]) => void;
  disabled?: boolean;
};

export function EmailBulkUpload({
  emails,
  onEmailsChange,
  disabled = false,
}: EmailBulkUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setParsing(true);
    try {
      const result = await parseEmailsFromSpreadsheet(file);
      if (result.emails.length === 0) {
        toast.error(
          "No se encontraron correos válidos en el archivo. Usa un encabezado como “Correos electrónicos” y los correos en las filas de abajo.",
        );
        setFileName(null);
        setInvalid(result.invalid);
        onEmailsChange([]);
        return;
      }
      setFileName(result.fileName);
      setInvalid(result.invalid);
      onEmailsChange(result.emails);
      toast.success(
        `${result.emails.length} correo${result.emails.length === 1 ? "" : "s"} listo${result.emails.length === 1 ? "" : "s"} para confirmar`,
      );
      if (result.invalid.length > 0) {
        toast.warning(
          `${result.invalid.length} valor${result.invalid.length === 1 ? "" : "es"} inválido${result.invalid.length === 1 ? "" : "s"} se omitió${result.invalid.length === 1 ? "" : "ron"}.`,
        );
      }
    } catch {
      toast.error("No se pudo leer el archivo. Usa .xlsx, .xls o .csv.");
      setFileName(null);
      setInvalid([]);
      onEmailsChange([]);
    } finally {
      setParsing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const clear = () => {
    setFileName(null);
    setInvalid([]);
    onEmailsChange([]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeEmail = (email: string) => {
    const next = emails.filter((e) => e !== email);
    onEmailsChange(next);
    if (next.length === 0) {
      setFileName(null);
      setInvalid([]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border-border bg-muted/30 flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div>
            <p className="text-foreground text-sm font-medium">
              Carga masiva desde Excel
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Archivo .xlsx, .xls o .csv. Puede tener un encabezado (p. ej.{" "}
              <span className="font-medium">Correos electrónicos</span>) y los
              correos debajo, o solo la lista de correos.
            </p>
            {fileName ? (
              <p className="text-muted-foreground mt-1 text-xs">
                Archivo: {fileName}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            className="hidden"
            disabled={disabled || parsing}
            onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || parsing}
            className="gap-1.5"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {parsing ? "Leyendo…" : "Cargar Excel"}
          </Button>
          {emails.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || parsing}
              className="gap-1.5"
              onClick={clear}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpiar
            </Button>
          ) : null}
        </div>
      </div>

      {emails.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-foreground text-sm font-medium">
              Confirma los correos a agregar
            </p>
            <Badge variant="outline" className="text-xs font-medium">
              {emails.length} correo{emails.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <ul className="border-border max-h-56 overflow-y-auto rounded-md border">
            {emails.map((email) => (
              <li
                key={email}
                className="border-border flex items-center justify-between gap-2 border-b px-3 py-2 text-sm last:border-b-0"
              >
                <span className="text-foreground min-w-0 truncate">
                  {email}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Quitar ${email}`}
                  className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer rounded-sm p-1"
                  onClick={() => removeEmail(email)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {invalid.length > 0 ? (
            <p className="text-muted-foreground text-xs">
              Omitidos por formato inválido: {invalid.slice(0, 5).join(", ")}
              {invalid.length > 5 ? ` (+${invalid.length - 5})` : ""}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
