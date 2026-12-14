"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/**
 * A points input that keeps the raw text while focused, so a typed `0` shows
 * as "0" instead of an empty box and clearing the field does not silently
 * commit a 0. `step="any"` because scores are floats: the default step=1
 * marks "12,5" invalid.
 */
// A factor/subfactor name: a single line of text that wraps and grows
// (Textarea uses field-sizing-content) instead of scrolling sideways. Enter
// and pasted line breaks are dropped so the name stays one paragraph.
export function NameTextarea({
  id,
  value,
  disabled,
  onValueChange,
}: {
  id: string;
  value: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}) {
  return (
    <Textarea
      id={id}
      rows={1}
      value={value}
      disabled={disabled}
      className="min-h-9 resize-none"
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
      onChange={(e) => onValueChange(e.target.value.replace(/\s*\n\s*/g, " "))}
    />
  );
}

export function ScoreInput({
  id,
  value,
  disabled,
  onValueChange,
}: {
  id: string;
  value: number;
  disabled?: boolean;
  onValueChange: (value: number) => void;
}) {
  // null means "mirror the model"; a string means the user is typing.
  const [text, setText] = useState<string | null>(null);

  return (
    <Input
      id={id}
      type="number"
      min={0}
      step="any"
      inputMode="decimal"
      value={text ?? String(value)}
      disabled={disabled}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const parsed = raw === "" ? 0 : Number(raw);
        // Reject NaN: it would serialize as null and 422 on `puntaje: float`.
        if (Number.isFinite(parsed) && parsed >= 0) onValueChange(parsed);
      }}
      // Re-mirrors the model, which also picks up an external replacement of
      // the draft (e.g. "Volver a esta versión", whose dialog blurs the input).
      onBlur={() => setText(null)}
    />
  );
}
