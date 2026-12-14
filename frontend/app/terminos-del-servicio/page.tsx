import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Términos del servicio · SGE",
  description: "Términos del servicio de la plataforma SGE.",
};

export default function TerminosDelServicioPage() {
  return (
    <LegalPage
      title="Términos del servicio"
      updatedAt="28 de julio de 2026"
      intro="Estos Términos del Servicio regulan el acceso y uso de la plataforma SGE (Sistema de Gestión de Evaluaciones). Al utilizar la plataforma, aceptas las condiciones descritas a continuación."
      sections={[
        {
          heading: "Aceptación de los términos",
          body: "Al acceder o utilizar SGE declaras haber leído y aceptado estos términos. Si no estás de acuerdo con ellos, no debes utilizar la plataforma.",
        },
        {
          heading: "Uso de la plataforma",
          body: "SGE se ofrece para la revisión, filtrado y evaluación de postulaciones en procesos de selección. Te comprometes a utilizarla de forma lícita y conforme a su finalidad institucional.",
        },
        {
          heading: "Cuentas y responsabilidades",
          body: "Eres responsable de mantener la confidencialidad de tus credenciales y de toda actividad realizada bajo tu cuenta institucional. Debes notificar cualquier uso no autorizado.",
        },
        {
          heading: "Propiedad intelectual",
          body: "Los contenidos, marcas y elementos de la plataforma pertenecen a sus respectivos titulares y están protegidos por la legislación aplicable. No se concede ningún derecho salvo el necesario para el uso del servicio.",
        },
        {
          heading: "Limitación de responsabilidad",
          body: "La plataforma se entrega \u201Ctal cual\u201D. En la medida permitida por la ley, no se garantiza que el servicio sea ininterrumpido o libre de errores, ni la exactitud absoluta de los resultados generados.",
        },
        {
          heading: "Modificaciones",
          body: "Podemos actualizar estos términos en cualquier momento. Los cambios se publicarán en esta página junto con su fecha de actualización, y regirán desde su publicación.",
        },
        {
          heading: "Contacto",
          body: "Ante cualquier duda sobre estos términos, puedes escribir al equipo responsable de la plataforma a través de los canales oficiales de tu institución.",
        },
      ]}
    />
  );
}
