import { cn } from "@/lib/utils";

// Shown under a length-capped field so the limit is visible before the
// backend rejects the text. Turns to the warning tone in the last 10%.
export function CharCount({
  value,
  max,
  id,
  className,
}: {
  value: string;
  max: number;
  id?: string;
  className?: string;
}) {
  const count = value.length;
  const nearLimit = count >= max * 0.9;

  return (
    <p
      id={id}
      className={cn(
        "text-xs tabular-nums",
        nearLimit ? "text-warning font-medium" : "text-muted-foreground",
        className,
      )}
    >
      {count.toLocaleString("es-CL")} / {max.toLocaleString("es-CL")} caracteres
      {count >= max ? " · alcanzaste el máximo" : null}
    </p>
  );
}
