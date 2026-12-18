import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { ChevronDown, Download, FileText, GraduationCap, History, Landmark, Pencil, RotateCcw, type LucideIcon } from "lucide-react";
import { Button, Card, EmptyState, Modal, SearchInput, StatusBadge } from "../components/ui";
import { enSegundaValoracion, fmtFecha, resumenPuntaje, useStore, type Expediente } from "../lib/store";
import { etiquetaCategoria } from "../lib/rules";
import { descargarDocumento } from "../lib/pdf";

// ---------------------------------------------------------------------------
// Página Exportar
// ---------------------------------------------------------------------------

const POR_PAGINA = 10;

type AccionValoracion = {
  etiqueta: string;
  descripcion?: string;
  icono: LucideIcon;
  ejecutar: () => void;
};

function MenuAcciones({
  etiqueta,
  nombreAccesible,
  principal = false,
  acciones,
}: {
  etiqueta: string;
  nombreAccesible: string;
  principal?: boolean;
  acciones: AccionValoracion[];
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const menu = panel.current;
    const cerrar = () => {
      if (menu?.matches(":popover-open")) menu.hidePopover();
    };
    const alDesplazar = (event: Event) => {
      if (!(event.target instanceof Node) || !menu?.contains(event.target)) cerrar();
    };
    window.addEventListener("resize", cerrar);
    window.addEventListener("scroll", alDesplazar, true);
    return () => {
      window.removeEventListener("resize", cerrar);
      window.removeEventListener("scroll", alDesplazar, true);
    };
  }, [abierto]);

  // El popover nativo queda por encima del contenedor desplazable de la tabla.
  function posicionar(event: MouseEvent<HTMLButtonElement>) {
    if (!panel.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ancho = Math.min(256, window.innerWidth - 16);
    const espacioAbajo = window.innerHeight - rect.bottom - 12;
    const espacioArriba = rect.top - 12;
    const debajo = espacioAbajo >= 220 || espacioAbajo >= espacioArriba;
    Object.assign(panel.current.style, {
      width: `${ancho}px`,
      left: `${Math.max(8, Math.min(rect.right - ancho, window.innerWidth - ancho - 8))}px`,
      top: debajo ? `${rect.bottom + 4}px` : "auto",
      bottom: debajo ? "auto" : `${window.innerHeight - rect.top + 4}px`,
      maxHeight: `${Math.max(0, debajo ? espacioAbajo : espacioArriba)}px`,
    });
  }

  return (
    <div
      className="contents"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget) &&
          panel.current?.matches(":popover-open")
        ) {
          panel.current.hidePopover();
        }
      }}
    >
      <Button
        type="button"
        variant={principal ? "secondary" : "outline"}
        size="sm"
        className="h-9 whitespace-nowrap"
        aria-label={nombreAccesible}
        aria-expanded={abierto}
        aria-controls={id}
        popoverTarget={id}
        onClick={posicionar}
      >
        {principal && <Download aria-hidden="true" className="size-3.5 shrink-0" />}
        {etiqueta} <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 ${abierto ? "rotate-180" : ""}`} />
      </Button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="group"
        aria-label={nombreAccesible}
        onToggle={(event) => {
          const mostrar = event.newState === "open";
          setAbierto(mostrar);
          if (mostrar) event.currentTarget.querySelector("button")?.focus({ preventScroll: true });
        }}
        className="fixed inset-auto m-0 overflow-y-auto rounded-[10px] border border-border-soft bg-surface p-1 text-left shadow-[var(--shadow-pop)]"
      >
        {acciones.map(({ etiqueta, descripcion, icono: Icono, ejecutar }) => (
          <button
            key={etiqueta}
            type="button"
            className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] font-semibold text-navy hover:bg-bg focus-visible:bg-bg"
            onClick={() => {
              panel.current?.hidePopover();
              ejecutar();
            }}
          >
            <Icono aria-hidden="true" className="size-4 shrink-0" />
            <span>
              {etiqueta}
              {descripcion && <span className="block text-[11px] font-normal leading-4 text-text-secondary">{descripcion}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function etiquetaInicioValoracion(exp: Expediente | null) {
  const numero = (exp?.numeroValoracion ?? 1) + 1;
  return numero === 2 ? "Iniciar segunda valoración" : `Iniciar valoración ${numero}`;
}

export function Exportar({
  onDevolverEdicion,
  onSegundaValoracion,
  onContinuar,
}: {
  onDevolverEdicion?: (id: string) => void;
  onSegundaValoracion?: (id: string) => void;
  onContinuar?: (id: string) => void;
}) {
  const { expedientes, criteriosEscalafon, parametrosValoracion } = useStore();
  const [q, setQ] = useState("");
  const [pagina, setPagina] = useState(1);
  const [pendingDevolver, setPendingDevolver] = useState<Expediente | null>(null);
  const [pendingSegunda, setPendingSegunda] = useState<Expediente | null>(null);
  const [verHistorial, setVerHistorial] = useState<Expediente | null>(null);
  const cierreAnterior = pendingSegunda?.historial?.find((h) => h.numero === (pendingSegunda.numeroValoracion ?? 1));

  const completados = useMemo(
    () =>
      expedientes
        .filter((e) => e.estado === "Completada")
        .filter(
          (e) =>
            !q ||
            e.docente.nombre.toLowerCase().includes(q.toLowerCase()) ||
            e.id.toLowerCase().includes(q.toLowerCase())
        )
        .sort((a, b) => b.creado.localeCompare(a.creado)),
    [expedientes, q]
  );

  const totalPag = Math.max(1, Math.ceil(completados.length / POR_PAGINA));
  const pag = Math.min(pagina, totalPag);
  const visibles = completados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA);

  return (
    <div className="flex flex-col gap-5">
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy/10">
            <FileText className="size-5 text-navy" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-navy">Valoraciones para ingreso docente completadas</h2>
            <p className="mt-0.5 text-[13px] text-text-secondary">
              Descarga los PDF para Talento Humano y el profesor, consulta el historial y gestiona las valoraciones de cada expediente.
            </p>
          </div>
        </div>
      </Card>

      <div className="w-full max-w-sm">
        <SearchInput
          placeholder="Buscar por nombre o número…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPagina(1); }}
        />
      </div>

      <Card className="overflow-hidden">
        {visibles.length === 0 ? (
          <EmptyState
            title={q ? "No se encontraron docentes con estos criterios." : "No hay docentes con proceso completado."}
            hint={q ? "Ajuste la búsqueda para ver más resultados." : "Los expedientes finalizados aparecerán aquí."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-[14px]">
              <thead>
                <tr className="border-b border-border-soft bg-bg/60 text-left text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
                  <th className="px-3.5 py-2.5">Docente</th>
                  <th className="px-3.5 py-2.5">Número</th>
                  <th className="px-3.5 py-2.5">Sede</th>
                  <th className="px-3.5 py-2.5">Dedicación</th>
                  <th className="px-3.5 py-2.5">Fecha creación</th>
                  <th className="px-3.5 py-2.5">Estado</th>
                  <th className="px-3.5 py-2.5 text-right">Puntaje</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((e) => {
                  const cerrado = e.estado === "Completada"
                    ? (e.historial ?? []).find((h) => h.numero === (e.numeroValoracion ?? 1))
                    : undefined;
                  const calculado = resumenPuntaje(e, criteriosEscalafon, parametrosValoracion);
                  const res = cerrado
                    ? { ...calculado, total: cerrado.total, categoria: cerrado.puntosCategoria, categoriaCalculada: cerrado.categoria as "" | "Profesor Auxiliar" | "Profesor Asistente" | "Profesor Asociado" | "Profesor Titular", formacion: cerrado.formacion, experiencia: { ...calculado.experiencia, valor: cerrado.experiencia }, productividad: { ...calculado.productividad, valor: cerrado.productividad } }
                    : calculado;
                  const accionesSecundarias: AccionValoracion[] = [];
                  if (onContinuar) accionesSecundarias.push({
                    etiqueta: "Editar valoración",
                    icono: Pencil,
                    ejecutar: () => onContinuar(e.id),
                  });
                  if (onDevolverEdicion) accionesSecundarias.push({
                    etiqueta: "Editar expediente",
                    descripcion: "Corregir la valoración actual",
                    icono: RotateCcw,
                    ejecutar: () => setPendingDevolver(e),
                  });
                  if (onSegundaValoracion) accionesSecundarias.push({
                    etiqueta: etiquetaInicioValoracion(e),
                    descripcion: "Conservar el resultado anterior",
                    icono: History,
                    ejecutar: () => setPendingSegunda(e),
                  });
                  return (
                    <tr key={e.id} className="border-b border-border-soft last:border-0 hover:bg-bg/50">
                      <td className="px-3.5 py-2.5 font-medium text-text-primary">{e.docente.nombre || "—"}</td>
                      <td className="px-3.5 py-2.5 tabular-nums text-text-secondary">{e.id}</td>
                      <td className="px-3.5 py-2.5 text-text-secondary">{e.docente.sede || "—"}</td>
                      <td className="px-3.5 py-2.5 text-text-secondary">{e.docente.dedicacion || "—"}</td>
                      <td className="px-3.5 py-2.5 tabular-nums text-text-secondary">{fmtFecha(e.creado)}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge estado={e.estado} />
                          {enSegundaValoracion(e) && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800">
                              <History className="size-3" /> Valoración {e.numeroValoracion}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">
                        <span className="block font-semibold text-navy">{res.total.toFixed(2)} pts</span>
                        <span className="block text-[11px] text-text-secondary">{etiquetaCategoria(res.categoriaCalculada)}</span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <MenuAcciones
                            etiqueta="PDF"
                            nombreAccesible={`Descargar PDF de ${e.id}`}
                            principal
                            acciones={[
                              {
                                etiqueta: "PDF Talento Humano",
                                icono: Landmark,
                                ejecutar: () => descargarDocumento(e, "th", criteriosEscalafon, parametrosValoracion),
                              },
                              {
                                etiqueta: "PDF Profesor",
                                icono: GraduationCap,
                                ejecutar: () => descargarDocumento(e, "profesor", criteriosEscalafon, parametrosValoracion),
                              },
                            ]}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 whitespace-nowrap"
                            aria-label={`Historial de ${e.id}`}
                            onClick={() => setVerHistorial(e)}
                          >
                            <History aria-hidden="true" className="size-3.5 shrink-0" /> Historial
                          </Button>
                          {accionesSecundarias.length > 0 && (
                            <MenuAcciones
                              etiqueta="Más"
                              nombreAccesible={`Más acciones de ${e.id}`}
                              acciones={accionesSecundarias}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!pendingDevolver}
        onClose={() => setPendingDevolver(null)}
        title="Editar expediente"
      >
        <p className="text-[14px] text-text-primary">
          El expediente de <strong>{pendingDevolver?.docente.nombre}</strong> volverá al estado <em>En proceso</em> para corregir la valoración actual. Para evaluar certificados nuevos o corregidos conservando el resultado anterior, usa «{etiquetaInicioValoracion(pendingDevolver)}».
        </p>
        <p className="mt-2 text-[13px] text-text-secondary">
          El expediente dejará de aparecer en esta sección hasta que se finalice nuevamente.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="tertiary" onClick={() => setPendingDevolver(null)}>Cancelar</Button>
          <Button
            variant="secondary"
            onClick={() => {
              if (pendingDevolver) onDevolverEdicion?.(pendingDevolver.id);
              setPendingDevolver(null);
            }}
          >
            <RotateCcw className="size-4" /> Confirmar devolución
          </Button>
        </div>
      </Modal>

      <Modal open={!!pendingSegunda} onClose={() => setPendingSegunda(null)} title={etiquetaInicioValoracion(pendingSegunda)}>
        <div className="flex flex-col gap-2 text-[14px] text-text-primary">
          <p>
            Se abrirá la valoración {(pendingSegunda?.numeroValoracion ?? 1) + 1} de <strong>{pendingSegunda?.docente.nombre}</strong> con los datos de la anterior.
            {cierreAnterior && !cierreAnterior.camposAusentes?.includes("total") && (
              <> El puntaje anterior de <strong>{cierreAnterior.total.toFixed(2)} pts</strong> quedará en el histórico.</>
            )}
          </p>
          <p className="text-[13px] text-text-secondary">
            Podrás actualizar la formación, la experiencia y la productividad, añadir registros y comparar los puntajes.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="tertiary" onClick={() => setPendingSegunda(null)}>Cancelar</Button>
          <Button
            variant="secondary"
            onClick={() => {
              if (pendingSegunda) onSegundaValoracion?.(pendingSegunda.id);
              setPendingSegunda(null);
            }}
          >
            <History className="size-4" /> {etiquetaInicioValoracion(pendingSegunda)}
          </Button>
        </div>
      </Modal>

      <Modal open={!!verHistorial} onClose={() => setVerHistorial(null)} title="Historial del expediente">
        {verHistorial && (
          <>
            <p className="text-[13px] text-text-secondary">
              <strong className="text-text-primary">{verHistorial.id}</strong> · {verHistorial.docente.nombre || "—"}
            </p>
            {(verHistorial.historial ?? []).length > 0 && (
              <div className="mt-4 flex flex-col gap-3">
                <h3 className="text-[13px] font-semibold text-navy">Exportar una valoración del histórico</h3>
                {[...(verHistorial.historial ?? [])]
                  .sort((a, b) => a.numero - b.numero)
                  .map((h) => (
                    <div key={h.numero} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-soft p-3">
                      <div>
                        <p className="text-[13px] font-semibold text-text-primary">Valoración {h.numero}</p>
                        <p className="text-[12px] text-text-secondary">
                          {h.baseRecalculada && "Base recalculada · "}{h.categoria} · {h.total.toFixed(2)} pts · Corte {h.fechaCorte ? fmtFecha(h.fechaCorte) : "no registrado"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => descargarDocumento(verHistorial, "th", criteriosEscalafon, parametrosValoracion, h.numero)}
                        >
                          PDF Talento Humano
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => descargarDocumento(verHistorial, "profesor", criteriosEscalafon, parametrosValoracion, h.numero)}
                        >
                          PDF Profesor
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
            {verHistorial.bitacora.length === 0 ? (
              <p className="mt-4 text-[14px] text-text-secondary">El expediente no registra movimientos.</p>
            ) : (
              <ol className="mt-4 max-h-[380px] overflow-y-auto pr-1">
                {verHistorial.bitacora.map((b, i) => (
                  <li key={`${b.fecha}-${i}`} className="border-b border-border-soft py-2.5 last:border-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-navy">{b.accion}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          b.rol === "Administrador"
                            ? "bg-yellow/20 text-yellow-800"
                            : "bg-navy/10 text-navy"
                        }`}
                      >
                        {b.rol}
                      </span>
                      <span className="text-[11px] tabular-nums text-text-secondary">{b.fecha}</span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-text-secondary">
                      {b.usuario} · {b.elemento}
                      {b.detalle ? ` — ${b.detalle}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        <div className="mt-5 flex justify-end">
          <Button variant="tertiary" onClick={() => setVerHistorial(null)}>Cerrar</Button>
        </div>
      </Modal>

      {completados.length > POR_PAGINA && (
        <div className="flex items-center justify-between text-[13px] text-text-secondary">
          <span>
            {completados.length} resultado(s) · Página {pag} de {totalPag}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={pag <= 1} onClick={() => setPagina(pag - 1)}>
              Anterior
            </Button>
            <Button variant="outline" disabled={pag >= totalPag} onClick={() => setPagina(pag + 1)}>
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
