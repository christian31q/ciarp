import { Check } from "lucide-react";

export const PASOS = [
  "Datos básicos",
  "Formación académica",
  "Experiencia calificada",
  "Productividad académica",
  "Resumen",
];

export function Stepper({
  paso,
  maxPaso,
  onGoto,
}: {
  paso: number;
  maxPaso: number;
  onGoto: (i: number) => void;
}) {
  return (
    <nav aria-label="Progreso de la valoración" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <span className="text-[13px] font-semibold leading-tight text-navy">{PASOS[paso]}</span>
        <span className="shrink-0 text-[12px] font-medium text-text-secondary">
          Paso {paso + 1} de {PASOS.length}
        </span>
      </div>
      <div className="flex items-start">
        {PASOS.map((nombre, i) => {
          const done = i < paso;
          const current = i === paso;
          const reachable = i <= maxPaso;
          return (
            <div key={i} className="flex flex-1 items-start last:flex-none">
              {/* Círculo + etiqueta */}
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => reachable && onGoto(i)}
                  aria-current={current ? "step" : undefined}
                  aria-label={`Paso ${i + 1}: ${nombre}`}
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-[14px] font-semibold transition-colors sm:size-9 ${
                    current
                      ? "border-navy bg-navy text-white ring-4 ring-yellow/40"
                      : done
                        ? "border-navy bg-navy text-white"
                        : "border-border-soft bg-surface text-text-secondary"
                  } ${reachable ? "cursor-pointer" : "cursor-not-allowed"}`}
                >
                  {done ? <Check aria-hidden="true" className="size-[18px]" strokeWidth={2.5} /> : i + 1}
                </button>
                <span
                  className={`hidden text-center text-[11px] leading-tight sm:block ${
                    current ? "font-semibold text-navy" : `font-medium ${done ? "text-navy/70" : "text-text-secondary"}`
                  }`}
                  style={{ maxWidth: "72px" }}
                >
                  {nombre}
                </span>
              </div>
              {/* Línea conectora */}
              {i < PASOS.length - 1 && (
                <div className="mx-1.5 mt-4 h-0.5 flex-1 rounded-full bg-border-soft sm:mx-2 sm:mt-[18px]">
                  <div
                    className="h-full rounded-full bg-yellow transition-all"
                    style={{ width: i < paso ? "100%" : "0%" }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
