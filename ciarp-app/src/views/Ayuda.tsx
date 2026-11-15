import { BookOpen, LifeBuoy, Mail, Phone } from "lucide-react";
import { Card } from "../components/ui";

const SOPORTE_EMAIL = "soporte.valoracion@unimilitar.edu.co";

export function Ayuda() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex size-11 items-center justify-center rounded-[10px] bg-navy/5 text-navy">
          <BookOpen className="size-5" />
        </div>
        <div>
          <h2 className="text-[18px] font-semibold text-navy">Manual de uso</h2>
          <p className="mt-1 text-[14px] text-text-secondary">
            Guía del proceso de registro, validación documental y valoración de la hoja de vida
            docente conforme al Decreto 1279 de 2002.
          </p>
        </div>
        <a
          href={`mailto:${SOPORTE_EMAIL}?subject=${encodeURIComponent("Solicitud manual de uso CIARP")}`}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-[8px] bg-navy px-4 text-[14px] font-semibold leading-5 text-white transition-colors hover:bg-navy-600"
        >
          Solicitar manual
        </a>
      </Card>

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex size-11 items-center justify-center rounded-[10px] bg-navy/5 text-navy">
          <LifeBuoy className="size-5" />
        </div>
        <div>
          <h2 className="text-[18px] font-semibold text-navy">Contacto con soporte</h2>
          <div className="mt-3 flex flex-col gap-2 text-[14px] text-text-primary">
            <span className="inline-flex items-center gap-2">
              <Mail className="size-4 text-text-secondary" /> {SOPORTE_EMAIL}
            </span>
            <span className="inline-flex items-center gap-2">
              <Phone className="size-4 text-text-secondary" /> (601) 650 0000 · ext. 1450
            </span>
          </div>
        </div>
        <a
          href={`mailto:${SOPORTE_EMAIL}`}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-[8px] bg-yellow px-4 text-[14px] font-semibold leading-5 text-navy transition-colors hover:bg-yellow-600"
        >
          Contactar soporte
        </a>
      </Card>
    </div>
  );
}
