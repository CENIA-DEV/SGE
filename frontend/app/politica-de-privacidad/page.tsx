import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Política de privacidad · SGE",
  description: "Política de privacidad de la plataforma SGE.",
};

export default function PoliticaDePrivacidadPage() {
  return (
    <LegalPage
      title="Política de privacidad"
      updatedAt="28 de julio de 2026"
      intro="Esta Política de Privacidad describe cómo SGE (Sistema de Gestión de Evaluaciones) recopila, utiliza y protege los datos personales en el marco de los procesos de evaluación."
      sections={[
        {
          heading: "Información que recopilamos",
          body: "Recopilamos datos de cuenta (como nombre y correo institucional) y la información asociada a las evaluaciones y postulaciones que gestionas dentro de la plataforma.",
        },
        {
          heading: "Uso de la información",
          body: "Utilizamos los datos para operar la plataforma, autenticar usuarios, gestionar procesos de selección y generar los resultados de evaluación correspondientes.",
        },
        {
          heading: "Base legal y consentimiento",
          body: "El tratamiento de los datos se realiza conforme a la normativa aplicable y a las finalidades propias del servicio. Cuando corresponda, se solicitará el consentimiento del usuario.",
        },
        {
          heading: "Conservación de datos",
          body: "Conservamos los datos durante el tiempo necesario para cumplir las finalidades descritas y las obligaciones legales que resulten aplicables.",
        },
        {
          heading: "Compartición de datos",
          body: "No compartimos datos personales con terceros, salvo cuando sea necesario para operar el servicio, exista una obligación legal o medie autorización expresa.",
        },
        {
          heading: "Tus derechos",
          body: "Puedes solicitar el acceso, la rectificación o la eliminación de tus datos personales, así como oponerte a determinados tratamientos, según lo permita la normativa vigente.",
        },
        {
          heading: "Seguridad",
          body: "Aplicamos medidas técnicas y organizativas razonables para proteger la información frente a accesos no autorizados, pérdida o alteración.",
        },
        {
          heading: "Contacto",
          body: "Para ejercer tus derechos o resolver dudas sobre esta política, contacta al equipo responsable de la plataforma a través de los canales oficiales de tu institución.",
        },
      ]}
    />
  );
}
