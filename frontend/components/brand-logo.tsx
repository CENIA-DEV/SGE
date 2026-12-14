import Image from "next/image";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  /** Visual size of the mark in pixels (square). */
  size?: number;
  className?: string;
  /**
   * Hide the white disc so only the mark shows (e.g. landing header before
   * scroll). The disc fades in/out when this prop changes.
   */
  transparent?: boolean;
  priority?: boolean;
};

/** SGE monogram mark used across login, auth and platform chrome. */
export function BrandLogo({
  size = 40,
  className,
  transparent = false,
  priority = false,
}: BrandLogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-full bg-white transition-opacity duration-300 ease-out",
          transparent ? "opacity-0" : "opacity-100",
        )}
      />
      <Image
        src="/brand/sge-logo.png"
        alt="SGE"
        width={size}
        height={size}
        className="relative z-10 object-contain"
        priority={priority}
      />
    </span>
  );
}
