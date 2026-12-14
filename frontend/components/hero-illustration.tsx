import { cn } from "@/lib/utils";

type HeroIllustrationProps = {
  className?: string;
};

/**
 * Decorative hero illustration: team planning an evaluation wireframe flow.
 * SVG so it stays crisp at any size.
 */
export function HeroIllustration({ className }: HeroIllustrationProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local SVG; next/image is not ideal for vectors
    <img
      src="/illustrations/hero-wireframe.svg"
      alt="Ilustración de equipo planificando un flujo de evaluación"
      width={933}
      height={528}
      decoding="async"
      fetchPriority="high"
      className={cn("h-auto w-full", className)}
    />
  );
}
