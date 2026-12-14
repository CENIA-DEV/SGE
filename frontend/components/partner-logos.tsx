import Image from "next/image";
import { cn } from "@/lib/utils";

type PartnerLogosProps = {
  className?: string;
};

export function PartnerLogos({ className }: PartnerLogosProps) {
  return (
    <div className={cn("flex flex-col items-center gap-10", className)}>
      <p className="text-muted-foreground text-sm font-medium tracking-wide">
        Desarrollado en colaboración con:
      </p>

      <div className="flex flex-col items-center justify-center gap-10 text-center lg:flex-row lg:gap-16">
        <Image
          src="/brand/logo-cenia.png"
          alt="CENIA — Centro Nacional de Inteligencia Artificial"
          width={3295}
          height={1026}
          className="h-12 w-auto object-contain"
        />
        <Image
          src="/brand/logo-hazlo-con-ia.png"
          alt="Hazlo con IA"
          width={2013}
          height={1022}
          className="h-16 w-auto object-contain"
        />

        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
          <span className="text-muted-foreground text-sm font-medium">
            With support from
          </span>
          <Image
            src="/brand/logo-google-org.png"
            alt="Google.org"
            width={630}
            height={136}
            className="h-7 w-auto object-contain"
          />
        </div>
      </div>
    </div>
  );
}
