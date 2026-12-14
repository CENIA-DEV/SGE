"use client";

import * as React from "react";
import { CirclePlus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SearchFieldProps = Omit<React.ComponentProps<"input">, "type" | "size"> & {
  /** gob.cl: with icon | with Search button */
  variant?: "icon" | "withButton";
  onSearch?: () => void;
  searchLabel?: string;
};

/**
 * gob.cl search field — floating label with icon / with button.
 * @see UI Kit Search / Examples
 */
export function SearchField({
  className,
  variant = "icon",
  onSearch,
  searchLabel = "Buscar",
  disabled,
  value,
  defaultValue,
  onChange,
  ...props
}: SearchFieldProps) {
  const [uncontrolled, setUncontrolled] = React.useState(() =>
    String(defaultValue ?? ""),
  );
  const controlled = value !== undefined;
  const current = controlled ? String(value ?? "") : uncontrolled;
  const showClear = current.length > 0 && !disabled;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!controlled) setUncontrolled(e.target.value);
    onChange?.(e);
  };

  const clear = () => {
    if (!controlled) setUncontrolled("");
    onChange?.({
      target: { value: "" },
      currentTarget: { value: "" },
    } as React.ChangeEvent<HTMLInputElement>);
  };

  const clearButton = showClear ? (
    <button
      type="button"
      onClick={clear}
      className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 z-10 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md transition-colors"
      aria-label="Borrar búsqueda"
    >
      <X className="size-4" strokeWidth={2} />
    </button>
  ) : null;

  if (variant === "withButton") {
    return (
      <div
        className={cn(
          "border-input bg-card focus-within:border-ring focus-within:ring-ring/40 flex h-11 w-full min-w-0 overflow-hidden rounded-[var(--gob-radius-m)] border focus-within:ring-3",
          disabled && "opacity-50",
          className,
        )}
      >
        <div className="relative min-w-0 flex-1">
          <Input
            {...props}
            type="search"
            disabled={disabled}
            value={current}
            onChange={handleChange}
            className={cn(
              "h-full min-w-0 rounded-none border-0 bg-transparent px-3 shadow-none focus-visible:ring-0 md:text-sm [&::-webkit-search-cancel-button]:hidden",
              showClear && "pr-10",
            )}
          />
          {clearButton}
        </div>
        <Button
          type="button"
          disabled={disabled}
          onClick={onSearch}
          className="h-full shrink-0 gap-2 rounded-none px-4 text-sm font-medium"
        >
          {searchLabel}
          <CirclePlus className="size-4" strokeWidth={2} />
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("relative w-full min-w-0", className)}>
      <Search
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2"
        aria-hidden
      />
      <Input
        {...props}
        type="search"
        disabled={disabled}
        value={current}
        onChange={handleChange}
        className={cn(
          "border-input bg-card h-11 rounded-[var(--gob-radius-m)] pl-10 md:text-sm [&::-webkit-search-cancel-button]:hidden",
          showClear ? "pr-10" : "pr-3",
        )}
      />
      {clearButton}
    </div>
  );
}
