import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Home,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  Field,
  InlineAlert,
  Input,
  Modal,
  Select,
  Textarea,
  Toast,
} from "../../components/ui";
import { ProgramaAdscripcionSelect } from "../../components/ProgramaAdscripcionSelect";
import { AccionesRegistro, EnvioBadge, LeyendaEnvios, tonoTexto } from "../../components/revision";
import {
  CATEGORIAS,
  CRITERIO_SIMULTANEIDAD,
  COP,
  HORAS_MAX_SEMANALES,
  PAISES,
  puntoVigente,
  PUNTOS_EXPERIENCIA_ANIO,
  duracionCalendario,
  etiquetaCategoria,
  excesoDedicacionSimultanea,
  fechasInconsistentes,
  fmtDiasReconocidos,
  fmtDuracion,
  hoyLocalISO,
  horasNum,
  type Categoria,
  type ParametrosValoracion,
  type TipoArticulo,
} from "../../lib/rules";
import {
  descFormacion,
  enSegundaValoracion,
  esEducacionSuperior,
  esVigente,
  expedienteVigente,
  fechaMinimaExperiencia,
  finEfectivo,
  fmtFecha,
  motorFormacion,
  nowStr,
  pendienteConvalidacion,
  potencialFormacionItem,
  pregradosSinMatricula,
  puntajeProducto,
  requiereMatricula,
  resumenPuntaje,
  snapshotValoracion,
  tieneMaestriaReconocida,
  useStore,
  type BitacoraEntry,
  type DesgloseFormacion,
  type EstadoRevision,
  type Expediente,
  type Experiencia,
  type Formacion,
  type Producto,
  type SubtotalGrupo,
  type TrazaRevision,
  type Sede,
} from "../../lib/store";
import {
  facultadParaSede,
  facultadesParaSede,
  programaPorId,
  programaValidoParaAdscripcion,
} from "../../lib/catalogo-academico";
import type { ConfigCategoriaEscalafon, ResultadoCriterio } from "../../lib/escalafon";
import { normalizeDoi, type DoiMetadata } from "@/lib/doi";

type BitFn = (accion: string, elemento: string, detalle?: string) => void;
type SetFn = (fn: (e: Expediente) => Expediente) => void;
import { PASOS, Stepper } from "./Stepper";
import { Exito } from "./Exito";

const rid = () => Math.random().toString(36).slice(2, 9);

// ---------------------------------------------------------------------
// Operaciones sobre colecciones del expediente con trazabilidad de la
// segunda valoración (registros del primer envío nunca se sobrescriben).
// ---------------------------------------------------------------------
type ColKey = "formacion" | "experiencia" | "productividad";
type Item = TrazaRevision & { id: string };

function useColeccion<T extends Item>(exp: Expediente, set: SetFn, bit: BitFn, col: ColKey, elemento: string, describir: (x: T) => string) {
  const segunda = enSegundaValoracion(exp);
  const lista = exp[col] as unknown as T[];
  const mutar = (fn: (arr: T[]) => T[]) =>
    set((e) => ({ ...e, [col]: fn(e[col] as unknown as T[]) }) as Expediente);

  const guardar = (item: T) => {
    const existe = lista.some((x) => x.id === item.id);
    const nuevo: T = !existe && segunda ? { ...item, origenEnvio: "segundo_envio", estadoRevision: "vigente" } : item;
    mutar((arr) => {
      const i = arr.findIndex((x) => x.id === nuevo.id);
      let next = i === -1 ? [...arr, nuevo] : arr.map((x) => (x.id === nuevo.id ? nuevo : x));
      if (i === -1 && nuevo.reemplazaA)
        next = next.map((x) => (x.id === nuevo.reemplazaA ? { ...x, estadoRevision: "reemplazado" as EstadoRevision, reemplazadoPor: nuevo.id } : x));
      return next;
    });
    const accion = existe ? `${elemento} editada` : nuevo.reemplazaA ? `${elemento} corregida (segundo envío)` : `${elemento} añadida al expediente`;
    bit(accion, elemento, describir(nuevo));
  };

  const eliminar = (item: T) => {
    mutar((arr) =>
      arr
        .filter((x) => x.id !== item.id)
        // Si se elimina una corrección, el registro original vuelve a estar vigente.
        .map((x) => (item.reemplazaA && x.id === item.reemplazaA ? { ...x, estadoRevision: "vigente" as EstadoRevision, reemplazadoPor: undefined } : x))
    );
    bit(`${elemento} eliminada`, elemento, describir(item));
  };

  const marcar = (item: T, estado: EstadoRevision) => {
    mutar((arr) => arr.map((x) => (x.id === item.id ? { ...x, estadoRevision: estado } : x)));
    bit(estado === "no_tenido_en_cuenta" ? `${elemento} marcada como no tenida en cuenta` : `${elemento} vuelve a tenerse en cuenta`, elemento, describir(item));
  };

  // Copia editable del registro original para cargar el certificado corregido.
  const prepararReemplazo = (item: T): T => ({ ...item, id: rid(), origenEnvio: "segundo_envio", estadoRevision: "vigente", reemplazaA: item.id, reemplazadoPor: undefined });

  return { segunda, guardar, eliminar, marcar, prepararReemplazo };
}

// Detecta cambios no añadidos en un formulario (para advertir al salir del paso).
function usePendiente<T>(valor: T, onPendingChange: (p: boolean) => void) {
  const [inicial] = useState(() => JSON.stringify(valor));
  useEffect(() => {
    onPendingChange(JSON.stringify(valor) !== inicial);
  }, [valor, inicial, onPendingChange]);
  useEffect(() => () => onPendingChange(false), [onPendingChange]);
}

function CorreccionAviso() {
  return (
    <div className="mb-4">
      <InlineAlert tone="info">
        Edita los datos del registro anterior. Al guardar, solo la versión actualizada sumará puntos. El original quedará en el histórico.
      </InlineAlert>
    </div>
  );
}

function CampoObservacion({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <div className="md:col-span-2">
      <Field label="Observación sobre este registro (opcional)" hint="Si se diligencia, se incluye en la sección «Observaciones» de los documentos descargables.">
        <Textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="Ej. El certificado no indica la intensidad horaria semanal." />
      </Field>
    </div>
  );
}

const SEDES = ["Sede Calle 100", "Sede Cajicá", "Sede Medicina"] as const;
const DEDICACIONES = ["Tiempo completo", "Medio tiempo"] as const;

// =====================================================================
// Panel de puntaje en tiempo real
// =====================================================================

function PanelPuntaje({
  exp,
  criterios,
  parametros,
}: {
  exp: Expediente;
  criterios: ConfigCategoriaEscalafon[];
  parametros: ParametrosValoracion;
}) {
  const r = resumenPuntaje(exp, criterios, parametros);
  const pregrados = exp.formacion.filter((f) => f.nivel === "Pregrado" && esVigente(f));
  const filas = [
    { label: "Formación", valor: r.formacion },
    { label: "Categoría", valor: r.categoria },
    { label: "Experiencia", valor: r.experiencia.valor },
    { label: "Productividad", valor: r.productividad.valor },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-border-soft bg-navy/5 px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-navy">Puntaje acumulado</p>
          <p className="text-[12px] text-text-secondary">
            Categoría:{" "}
            <span className="font-semibold text-navy">{etiquetaCategoria(r.categoriaCalculada)}</span>
          </p>
          {pregrados.length > 0 && (
            <div className="mt-1 flex flex-col gap-0.5">
              {pregrados.map((p) => (
                <p key={p.id} className="truncate text-[11px] text-text-secondary">
                  Pregrado: <span className="font-medium text-text-primary">{p.titulo || "Sin título"}</span> · Grado:{" "}
                  <span className="tabular-nums font-medium">{fmtFecha(p.fechaGrado)}</span>
                  {requiereMatricula(p) && (
                    <>
                      {" · "}Matrícula profesional:{" "}
                      <span className={`tabular-nums font-medium ${!p.fechaMatriculaProfesional ? "text-error" : ""}`}>
                        {p.fechaMatriculaProfesional ? fmtFecha(p.fechaMatriculaProfesional) : "Pendiente"}
                      </span>
                    </>
                  )}
                </p>
              ))}
            </div>
          )}
        </div>
        <p className="shrink-0 text-[20px] font-bold tabular-nums text-navy">{r.total.toFixed(2)} pts</p>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 px-4 py-3">
        {filas.map((f) => (
          <div key={f.label} className="flex items-center gap-1.5 text-[13px]">
            <span className="text-text-secondary">{f.label}:</span>
            <span className="tabular-nums font-semibold text-navy">{f.valor.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// =====================================================================
// Modales de confirmación de edición y eliminación
// =====================================================================

function ConfirmEditModal({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="¿Deseas editar esta información?"
      footer={
        <>
          <Button variant="tertiary" onClick={onCancel}>Cancelar</Button>
          <Button onClick={onConfirm}>Continuar editando</Button>
        </>
      }
    >
      <p className="text-[14px] text-text-secondary">
        Los cambios realizados pueden modificar el puntaje de la valoración.
      </p>
    </Modal>
  );
}

function ConfirmDeleteModal({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="¿Estás seguro de que deseas eliminar este registro?"
      footer={
        <>
          <Button variant="tertiary" onClick={onCancel}>Cancelar</Button>
          <Button variant="danger" onClick={onConfirm}>Eliminar</Button>
        </>
      }
    >
      <p className="text-[14px] text-text-secondary">
        Esta acción eliminará la información seleccionada y puede afectar el puntaje de la valoración.
      </p>
    </Modal>
  );
}

// =====================================================================
// PASO 1 — Datos básicos
// =====================================================================

function PasoDatos({
  exp,
  set,
  errores,
}: {
  exp: Expediente;
  set: (fn: (e: Expediente) => Expediente) => void;
  errores: Record<string, string>;
}) {
  const d = exp.docente;
  const [avisoPrograma, setAvisoPrograma] = useState(false);
  const upd = (k: keyof typeof d, v: string) =>
    set((e) => ({ ...e, docente: { ...e.docente, [k]: v } }));
  const facultades = facultadesParaSede(d.sede);
  const actualizarAdscripcion = (cambio: Partial<Expediente["docente"]>) => {
    const docente = { ...d, ...cambio };
    if (cambio.sede && cambio.sede !== d.sede && cambio.facultad === undefined) {
      const adaptada = facultadParaSede(d.facultad, cambio.sede);
      docente.facultad = facultadesParaSede(cambio.sede).some((facultad) => facultad.nombre === adaptada)
        ? adaptada
        : "";
    }
    const cambioCombinacion =
      (cambio.sede !== undefined && cambio.sede !== d.sede) ||
      (cambio.facultad !== undefined && cambio.facultad !== d.facultad);
    const programaInvalidado = Boolean(
      cambioCombinacion &&
      d.programaId &&
      programaValidoParaAdscripcion(d.programaId, docente.sede, docente.facultad) === false,
    );
    if (programaInvalidado) docente.programaId = undefined;
    if (cambioCombinacion) setAvisoPrograma(programaInvalidado);
    set((e) => ({ ...e, docente: { ...e.docente, ...docente } }));
  };

  return (
    <div className="flex flex-col gap-8">
      <section>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h3 className="text-[16px] font-semibold text-navy">Datos del docente</h3>
          <span className="text-[11px] text-text-secondary tabular-nums">Creado: {fmtFecha(exp.creado)}</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Nombre docente" required error={errores.nombre}>
            <Input value={d.nombre} error={!!errores.nombre} onChange={(e) => upd("nombre", e.target.value)} />
          </Field>
          <Field label="Identificación" required error={errores.identificacion}>
            <Input value={d.identificacion} error={!!errores.identificacion} onChange={(e) => upd("identificacion", e.target.value)} />
          </Field>
          <Field label="Sede" required error={errores.sede}>
            <Select
              value={d.sede}
              error={!!errores.sede}
              onChange={(e) => actualizarAdscripcion({ sede: e.target.value as Sede | "" })}
            >
              <option value="">Seleccionar sede…</option>
              {SEDES.map((s) => <option key={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Facultad" required error={errores.facultad}>
            <Select value={d.facultad} error={!!errores.facultad} onChange={(e) => actualizarAdscripcion({ facultad: e.target.value })}>
              <option value="">Seleccionar facultad…</option>
              {d.facultad && !facultades.some((facultad) => facultad.nombre === d.facultad) && (
                <option value={d.facultad}>{d.facultad} (registro anterior)</option>
              )}
              {facultades.map((facultad) => (
                <option key={facultad.id} value={facultad.nombre}>{facultad.nombre}</option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <ProgramaAdscripcionSelect
              sede={d.sede}
              facultad={d.facultad}
              value={d.programaId}
              onChange={(programaId) => actualizarAdscripcion({ programaId })}
            />
            {avisoPrograma && (
              <InlineAlert tone="warning">
                El programa anterior ya no corresponde a esta sede y facultad. Se limpió la selección; elige un programa nuevo.
              </InlineAlert>
            )}
          </div>
        </div>
      </section>

      <section className="border-t border-border-soft pt-6">
        <h3 className="mb-1 text-[16px] font-semibold text-navy">Tipo de vinculación</h3>
        <p className="mb-4 text-[13px] text-text-secondary">
          Los docentes se vinculan exclusivamente como <strong>docentes de planta</strong>.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Tipo de vinculación">
            <div className="flex h-[40px] items-center rounded-[8px] border border-border-soft bg-disabled px-3 text-[14px] text-text-secondary select-none">
              Docente de planta
            </div>
          </Field>
          <Field label="Dedicación" required error={errores.dedicacion}>
            <Select
              value={d.dedicacion === "Horas semanales" ? "" : d.dedicacion}
              error={!!errores.dedicacion}
              onChange={(e) =>
                set((x) => ({
                  ...x,
                  docente: {
                    ...x.docente,
                    dedicacion: e.target.value as Expediente["docente"]["dedicacion"],
                    horasDedicacion: undefined,
                  },
                }))
              }
            >
              <option value="">Seleccionar dedicación…</option>
              {DEDICACIONES.map((f) => <option key={f}>{f}</option>)}
            </Select>
          </Field>
        </div>
      </section>


    </div>
  );
}

// =====================================================================
// PASO 2 — Formación académica
// =====================================================================

const NIVELES_FORM = [
  "Pregrado",
  "Especialización",
  "Maestría",
  "Doctorado",
] as const;

// Fecha máxima permitida para "Fecha de finalización": ayer (estrictamente < hoy).
function ayerISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function hoyISO(): string {
  return hoyLocalISO();
}

const PREGRADO_TIPOS = [
  "Pregrado general",
  "Pregrado en Ingeniería",
  "Medicina Humana",
  "Composición Musical",
] as const;

function FormFormacion({
  onAdd,
  editing,
  onCancel,
  tieneMaestria,
  onPendingChange,
  esCorreccion,
}: {
  onAdd: (f: Formacion) => void;
  editing: Formacion | null;
  esCorreccion?: boolean;
  onCancel: () => void;
  tieneMaestria: boolean;
  onPendingChange: (pending: boolean) => void;
}) {
  const initialForm = editing ?? {
      id: rid(),
      nivel: "",
      institucion: "",
      titulo: "",
      tipo: "",
      aniosDuracion: 0,
      fechaGrado: "",
      tipoPregrado: undefined,
      lugar: "Colombia",
    };
  const [f, setF] = useState<Formacion>(initialForm);
  const [err, setErr] = useState<Record<string, string>>({});
  const esPregrado = f.nivel === "Pregrado";
  const esEspecializacion = f.nivel === "Especialización";
  const esClinica = esEspecializacion && f.esEspecializacionClinica === true;
  const esDoctorado = f.nivel === "Doctorado";
  const esExterior = f.lugar === "Exterior";
  const exigeMatricula = requiereMatricula(f);
  const potencial = potencialFormacionItem(f, tieneMaestria);
  const pendiente = pendienteConvalidacion(f);

  usePendiente(f, onPendingChange);

  const guardar = () => {
    const e: Record<string, string> = {};
    if (!f.nivel) e.nivel = "Seleccione el nivel de formación.";
    if (!f.institucion.trim()) e.institucion = "Requerido.";
    if (!f.titulo.trim()) e.titulo = "Requerido.";
    if (!f.fechaGrado) e.fechaGrado = "Requerido.";
    else if (f.fechaGrado >= hoyISO())
      e.fechaGrado = "La fecha de finalización debe ser anterior a la fecha actual.";
    if (esPregrado && !f.tipoPregrado) e.tipoPregrado = "Requerido.";
    if (esEspecializacion) {
      if (f.esEspecializacionClinica == null)
        e.esEspecializacionClinica = "Indica si corresponde a una especialización clínica.";
      if (esClinica && !f.areaClinica)
        e.areaClinica = "Selecciona el área de la especialización clínica.";
      if (esClinica && !(f.aniosDuracion > 0))
        e.aniosDuracion = "Indica la duración de la especialización clínica.";
    }
    if (!f.lugar) e.lugar = "Requerido.";
    if (esExterior && !f.pais) e.pais = "Selecciona el país donde fue obtenido el título.";
    if (esExterior && !f.convalidado) e.convalidado = "Indica si el título está convalidado.";
    if (exigeMatricula) {
      const m = f.fechaMatriculaProfesional;
      if (!m) e.fechaMatriculaProfesional = "Registra la fecha de expedición de la tarjeta/matrícula profesional.";
      else if (m > hoyISO()) e.fechaMatriculaProfesional = "La fecha de matrícula profesional no puede ser posterior a la fecha actual.";
      else if (f.fechaGrado && m < f.fechaGrado)
        e.fechaMatriculaProfesional = `La matrícula profesional no puede ser anterior a la fecha de grado (${fmtFecha(f.fechaGrado)}).`;
    }
    setErr(e);
    if (Object.keys(e).length === 0)
      onAdd({ ...f, fechaMatriculaProfesional: exigeMatricula ? f.fechaMatriculaProfesional : undefined });
  };

  return (
    <div className="flex flex-col">
      {esCorreccion && <CorreccionAviso />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Nivel de formación" required error={err.nivel}>
          <Select
            value={f.nivel}
            error={!!err.nivel}
            onChange={(e) => {
              const nivel = e.target.value as Formacion["nivel"];
              const esEsp = nivel === "Especialización";
              setF({
                ...f,
                nivel,
                tipoPregrado: nivel === "Pregrado" ? (f.tipoPregrado ?? "Pregrado general") : undefined,
                esEspecializacionClinica: esEsp ? f.esEspecializacionClinica : undefined,
                areaClinica: esEsp && f.esEspecializacionClinica ? f.areaClinica : undefined,
                conMaestria: nivel === "Doctorado" ? tieneMaestria : undefined,
              });
            }}
          >
            <option value="">Seleccione el nivel de formación…</option>
            {NIVELES_FORM.map((n) => <option key={n}>{n}</option>)}
          </Select>
        </Field>
        <Field label="Institución" required error={err.institucion}>
          <Input value={f.institucion} error={!!err.institucion} onChange={(e) => setF({ ...f, institucion: e.target.value })} />
        </Field>

        {esPregrado && (
          <Field label="Tipo de formación de pregrado" required error={err.tipoPregrado}>
            <Select
              value={f.tipoPregrado ?? ""}
              error={!!err.tipoPregrado}
              onChange={(e) => setF({ ...f, tipoPregrado: e.target.value as Formacion["tipoPregrado"] })}
            >
              <option value="">Seleccionar tipo de pregrado…</option>
              {PREGRADO_TIPOS.map((t) => <option key={t}>{t}</option>)}
            </Select>
          </Field>
        )}

        {esEspecializacion && (
          <Field label="¿Es una especialización clínica?" required error={err.esEspecializacionClinica}>
            <Select
              value={f.esEspecializacionClinica == null ? "" : f.esEspecializacionClinica ? "Sí" : "No"}
              error={!!err.esEspecializacionClinica}
              onChange={(e) => {
                const v = e.target.value;
                const clinica = v === "Sí";
                // Al dejar de ser clínica se descarta el área para no arrastrar
                // valores incompatibles ni puntajes anteriores.
                setF({
                  ...f,
                  esEspecializacionClinica: v === "" ? undefined : clinica,
                  areaClinica: clinica ? f.areaClinica : undefined,
                });
              }}
            >
              <option value="">Seleccione…</option>
              <option>Sí</option>
              <option>No</option>
            </Select>
          </Field>
        )}

        {esClinica && (
          <Field label="Área de la especialización clínica" required error={err.areaClinica}>
            <Select
              value={f.areaClinica ?? ""}
              error={!!err.areaClinica}
              onChange={(e) => setF({ ...f, areaClinica: e.target.value as Formacion["areaClinica"] })}
            >
              <option value="">Seleccione…</option>
              <option>Medicina Humana</option>
              <option>Odontología</option>
            </Select>
          </Field>
        )}

        {esDoctorado && (
          <div className="md:col-span-2">
            <InlineAlert tone="info">
              El sistema identifica automáticamente si existe una maestría reconocida en los registros añadidos: <strong>{tieneMaestria ? "Sí" : "No"}</strong>.
            </InlineAlert>
          </div>
        )}

        <Field label="Título / programa" required error={err.titulo}>
          <Input value={f.titulo} error={!!err.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} />
        </Field>
        {esClinica && (
          <Field label="Duración (años)" required error={err.aniosDuracion}>
            <Input
              type="number"
              min={1}
              step={1}
              value={f.aniosDuracion > 0 ? f.aniosDuracion : ""}
              error={!!err.aniosDuracion}
              onChange={(e) => setF({ ...f, aniosDuracion: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            />
            <p className="mt-1 text-[11px] text-text-secondary">Se reconocen 15 pts por año completo; el puntaje se limita a 75 pts.</p>
          </Field>
        )}
        <Field label="Fecha de finalización" required error={err.fechaGrado}>
          <Input type="date" max={ayerISO()} value={f.fechaGrado} error={!!err.fechaGrado} onChange={(e) => setF({ ...f, fechaGrado: e.target.value })} />
        </Field>

        {exigeMatricula && (
          <Field
            label="Fecha de expedición de la tarjeta/matrícula profesional"
            required
            error={err.fechaMatriculaProfesional}
            hint="Requerida para Pregrado en Ingeniería. La experiencia profesional anterior a esta fecha no suma puntaje."
          >
            <Input
              type="date"
              min={f.fechaGrado || undefined}
              max={hoyISO()}
              value={f.fechaMatriculaProfesional ?? ""}
              error={!!err.fechaMatriculaProfesional}
              onChange={(e) => setF({ ...f, fechaMatriculaProfesional: e.target.value })}
            />
          </Field>
        )}

        <Field label="Lugar de obtención" required error={err.lugar}>
          <Select
            value={f.lugar ?? ""}
            error={!!err.lugar}
            onChange={(e) => {
              const lugar = e.target.value as Formacion["lugar"];
              // Al volver a Colombia, se limpian país y convalidación.
              setF({
                ...f,
                lugar,
                pais: lugar === "Exterior" ? f.pais : undefined,
                convalidado: lugar === "Exterior" ? f.convalidado : undefined,
              });
            }}
          >
            <option value="">Seleccione…</option>
            <option>Colombia</option>
            <option>Exterior</option>
          </Select>
        </Field>

        {esExterior && (
          <>
            <Field label="País" required error={err.pais}>
              <Select value={f.pais ?? ""} error={!!err.pais} onChange={(e) => setF({ ...f, pais: e.target.value })}>
                <option value="">Seleccione…</option>
                {PAISES.filter((p) => p !== "Colombia").map((p) => <option key={p}>{p}</option>)}
              </Select>
            </Field>
            <Field label="¿El título está convalidado en Colombia?" required error={err.convalidado}>
              <Select value={f.convalidado ?? ""} error={!!err.convalidado} onChange={(e) => setF({ ...f, convalidado: e.target.value as Formacion["convalidado"] })}>
                <option value="">Seleccione…</option>
                <option>Sí</option>
                <option>No</option>
              </Select>
            </Field>
          </>
        )}

        <CampoObservacion value={f.observacion} onChange={(v) => setF({ ...f, observacion: v })} />
      </div>

      <div className="mt-4 rounded-[8px] border border-border-soft bg-navy/5 px-4 py-2.5">
        {pendiente ? (
          <p className="text-[13px] text-text-secondary">
            Puntaje normativo potencial:{" "}
            <span className="font-bold text-navy">{descFormacion(f, tieneMaestria).hasta ? "hasta " : ""}{potencial} pts</span>
            {" · "}
            <span className="font-semibold text-warning">Reconocido actual: 0 / Pendiente de convalidación</span>
          </p>
        ) : (
          <p className="text-[13px] text-text-secondary">
            {descFormacion(f, tieneMaestria).hasta ? "Puntaje máximo aplicable" : "Puntaje estimado de este nivel"}:{" "}
            <span className="font-bold text-navy">{descFormacion(f, tieneMaestria).hasta ? "hasta " : ""}{potencial} pts</span>
          </p>
        )}
      </div>

      {pendiente && (
        <div className="mt-3">
          <InlineAlert tone="warning">
            Este título está pendiente de convalidación en Colombia y todavía no puede incorporarse al puntaje reconocido. El registro se conserva.
          </InlineAlert>
        </div>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <Button variant="tertiary" onClick={onCancel}>Cancelar</Button>
        <Button variant="secondary" onClick={guardar}>{esCorreccion ? "Añadir registro corregido" : editing ? "Guardar cambios" : "Añadir registro"}</Button>
      </div>
    </div>
  );
}

type ListaFormacionData = ReturnType<typeof motorFormacion>;

function ListaFormacionFila({
  it,
  porId,
  segunda,
  acciones,
}: {
  it: DesgloseFormacion;
  porId: Map<string, Formacion>;
  segunda: boolean;
  acciones: (f: Formacion) => ReactNode;
}) {
  const f = porId.get(it.id);
  if (!f) return null;
  const reducido = it.reconocido < it.potencial;
  return (
    <li className="flex items-start justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <p className={`truncate text-[13px] font-medium text-text-primary ${segunda ? tonoTexto(f) : ""}`}>{f.titulo}</p>
        <p className="truncate text-[12px] text-text-secondary">
          {it.label} · {it.institucion}
          {it.fecha ? ` · ${fmtFecha(it.fecha)}` : ""}
          {f.fechaMatriculaProfesional ? ` · Matrícula: ${fmtFecha(f.fechaMatriculaProfesional)}` : ""}
        </p>
        {it.motivo && <p className="text-[11px] text-text-secondary">{MOTIVO_LABEL[it.motivo]}</p>}
        {requiereMatricula(f) && !f.fechaMatriculaProfesional && (
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-error">
            <AlertTriangle className="size-3" /> Falta la fecha de matrícula profesional (título de Ingeniería).
          </p>
        )}
        {f.observacion?.trim() && <p className="mt-0.5 text-[11px] italic text-text-secondary">Observación: {f.observacion}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          {segunda && <EnvioBadge r={f} />}
          {acciones(f)}
        </div>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        {reducido ? (
          <>
            <span className="text-[12px] text-text-secondary line-through">{it.potencial}</span>{" "}
            <span className={`text-[14px] font-bold ${it.reconocido === 0 ? "text-text-secondary" : "text-navy"}`}>{it.reconocido}</span>
          </>
        ) : (
          <span className="text-[14px] font-bold text-navy">{it.reconocido}</span>
        )}
        <span className="text-[11px] text-text-secondary"> pts</span>
      </div>
    </li>
  );
}

function ListaFormacionGrupo({
  fd,
  porId,
  segunda,
  acciones,
  titulo,
  topeTxt,
  sub,
  grupo,
}: {
  fd: ListaFormacionData;
  porId: Map<string, Formacion>;
  segunda: boolean;
  acciones: (f: Formacion) => ReactNode;
  titulo: string;
  topeTxt: string;
  sub?: SubtotalGrupo;
  grupo: DesgloseFormacion["grupo"];
}) {
  const items = fd.desglose.filter((d) => d.grupo === grupo);
  if (items.length === 0) return null;
  return (
    <div className="rounded-lg border border-border-soft">
      <div className="flex items-center justify-between gap-2 border-b border-border-soft bg-navy/5 px-3 py-2">
        <div>
          <p className="text-[12px] font-semibold text-navy">{titulo}</p>
          <p className="text-[11px] text-text-secondary">{topeTxt}</p>
        </div>
        {sub && (
          <span className="shrink-0 text-[12px] tabular-nums text-text-secondary">
            <span className="font-semibold text-navy">{sub.reconocido}</span> / {sub.tope}
          </span>
        )}
      </div>
      <ul className="divide-y divide-border-soft">
        {items.map((it) => (
          <ListaFormacionFila key={it.id} it={it} porId={porId} segunda={segunda} acciones={acciones} />
        ))}
      </ul>
    </div>
  );
}

// Lista compacta de los títulos registrados, AGRUPADA por tipo y alimentada por
// el motor central (fuente única de verdad). Muestra potencial vs. reconocido,
// la regla y el tope aplicados, sin cards grandes ni duraciones inventadas.
function ListaFormacion({
  exp,
  acciones,
}: {
  exp: Expediente;
  acciones: (f: Formacion) => ReactNode;
}) {
  const { parametrosValoracion } = useStore();
  const fd = motorFormacion(exp.formacion.filter(esVigente), parametrosValoracion);
  const porId = new Map(exp.formacion.map((f) => [f.id, f]));
  const segunda = enSegundaValoracion(exp);
  const fueraDelCalculo = exp.formacion.filter((f) => !esVigente(f));

  return (
    <div className="flex flex-col gap-3">
      <ListaFormacionGrupo fd={fd} porId={porId} segunda={segunda} acciones={acciones} titulo="Pregrado" topeTxt="Máx. reconocido: 183 pts" grupo="pregrado" />
      <ListaFormacionGrupo fd={fd} porId={porId} segunda={segunda} acciones={acciones} titulo="Especializaciones normales" topeTxt="Máx. acumulable: 30 pts" sub={fd.grupos.espNormales} grupo="espNormal" />
      <ListaFormacionGrupo fd={fd} porId={porId} segunda={segunda} acciones={acciones} titulo="Maestrías" topeTxt="Máx. acumulable: 60 pts" sub={fd.grupos.maestrias} grupo="maestria" />
      <ListaFormacionGrupo fd={fd} porId={porId} segunda={segunda} acciones={acciones} titulo="Especializaciones clínicas" topeTxt="Máx. acumulable: 75 pts" sub={fd.grupos.clinicas} grupo="clinica" />
      <ListaFormacionGrupo fd={fd} porId={porId} segunda={segunda} acciones={acciones} titulo="Doctorados" topeTxt="Hasta 140 pts según combinación" sub={fd.grupos.doctorados} grupo="doctorado" />

      {fueraDelCalculo.length > 0 && (
        <div className="rounded-lg border border-border-soft">
          <div className="border-b border-border-soft bg-bg px-3 py-2">
            <p className="text-[12px] font-semibold text-navy">Registros conservados fuera del cálculo</p>
            <p className="text-[11px] text-text-secondary">Se mantienen en el expediente y en el histórico, pero no suman puntaje.</p>
          </div>
          <ul className="divide-y divide-border-soft">
            {fueraDelCalculo.map((f) => (
              <li key={f.id} className="flex flex-col gap-1.5 px-3 py-2.5">
                <p className={`text-[13px] font-medium ${tonoTexto(f)}`}>{f.titulo}</p>
                <p className="text-[12px] text-text-secondary">{descFormacion(f).label} · {f.institucion} · {fmtFecha(f.fechaGrado)}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <EnvioBadge r={f} />
                  {acciones(f)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-border-soft bg-navy/5 px-4 py-3">
        <p className="text-[12px] text-text-secondary">
          Regla aplicada: <span className="font-semibold text-navy">{fd.reglaAplicada}</span> · Tope de la combinación:{" "}
          <span className="font-semibold text-navy">{fd.topeCombinacion} pts</span>
        </p>
        <dl className="mt-2 flex flex-col gap-1 text-[13px]">
          <div className="flex justify-between">
            <dt className="text-text-secondary">Pregrado reconocido</dt>
            <dd className="tabular-nums font-medium text-navy">{fd.pregrado.reconocido}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-secondary">Posgrados reconocidos {fd.posgradoBruto > fd.posgradoReconocido ? `(potencial ${fd.posgradoBruto})` : ""}</dt>
            <dd className="tabular-nums font-medium text-navy">{fd.posgradoReconocido}</dd>
          </div>
          <div className="mt-1 flex justify-between border-t border-border-soft pt-2">
            <dt className="font-semibold text-navy">Total Formación académica</dt>
            <dd className="tabular-nums text-[15px] font-bold text-navy">{fd.total}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function PasoFormacion({ exp, set, bit, onPendingChange }: { exp: Expediente; set: SetFn; bit: BitFn; onPendingChange: (pending: boolean) => void }) {
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<Formacion | null>(null);
  const [pendingEdit, setPendingEdit] = useState<Formacion | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Formacion | null>(null);
  // Maestría reconocida detectada automáticamente desde los registros añadidos.
  const tieneMaestria = tieneMaestriaReconocida(exp.formacion);
  const col = useColeccion<Formacion>(exp, set, bit, "formacion", "Formación", (f) => `${f.nivel}: ${f.titulo} — ${f.institucion} (${fmtFecha(f.fechaGrado)})`);

  const upsert = (f: Formacion) => {
    col.guardar(f);
    setForm(false);
    setEditing(null);
    onPendingChange(false);
  };

  const cerrarForm = () => {
    onPendingChange(false);
    setForm(false);
    setEditing(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <InlineAlert tone="info">
        Registre pregrado y posgrados. Los títulos se evalúan en orden cronológico aplicando combinaciones y topes del Decreto 1279.
      </InlineAlert>

      {exp.formacion.length > 0 && (
        <ListaFormacion
          exp={exp}
          acciones={(f) => (
            <AccionesRegistro
              r={f}
              segunda={col.segunda}
              onEdit={() => setPendingEdit(f)}
              onDelete={() => setPendingDelete(f)}
              onExcluir={() => col.marcar(f, "no_tenido_en_cuenta")}
              onIncluir={() => col.marcar(f, "vigente")}
              onReemplazar={() => { setEditing(col.prepararReemplazo(f)); setForm(true); }}
            />
          )}
        />
      )}

      <Button variant="outline" onClick={() => { setEditing(null); setForm(true); }} className="self-start">
        <Plus className="size-[18px]" /> Añadir formación
      </Button>

      <Modal
        open={form}
        wide
        onClose={cerrarForm}
        title={
          editing?.reemplazaA && !exp.formacion.some((x) => x.id === editing.id)
            ? "Corregir formación académica"
            : editing
              ? "Editar formación académica"
              : "Añadir formación académica"
        }
      >
        <FormFormacion
          key={editing?.id ?? "nuevo"}
          onAdd={upsert}
          editing={editing}
          esCorreccion={!!editing?.reemplazaA && !exp.formacion.some((x) => x.id === editing.id)}
          tieneMaestria={tieneMaestria}
          onPendingChange={onPendingChange}
          onCancel={cerrarForm}
        />
      </Modal>

      <ConfirmEditModal
        open={!!pendingEdit}
        onCancel={() => setPendingEdit(null)}
        onConfirm={() => { setEditing(pendingEdit); setForm(true); setPendingEdit(null); }}
      />
      <ConfirmDeleteModal
        open={!!pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) col.eliminar(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

// =====================================================================
// PASO 3 — Experiencia calificada
// =====================================================================

const NIVELES_EXP: Experiencia["nivel"][] = [
  "Investigación",
  "Docencia universitaria",
  "Dirección académica",
  "Profesional calificada (no docente)",
];

const DEDICACIONES_EXP = ["Tiempo completo", "Medio tiempo", "Horas semanales"] as const;

function horasPorDedicacion(e: Pick<Experiencia, "dedicacion" | "horas">): number {
  if (e.dedicacion === "Tiempo completo") return 40;
  if (e.dedicacion === "Medio tiempo") return 20;
  return horasNum(e.horas);
}

function FormExperiencia({
  onAdd,
  existentes,
  editing,
  esCorreccion,
  onCancel,
  fechaMinima,
  onPendingChange,
}: {
  onAdd: (e: Experiencia) => void;
  existentes: Experiencia[];
  editing: Experiencia | null;
  esCorreccion?: boolean;
  onCancel: () => void;
  fechaMinima: ReturnType<typeof fechaMinimaExperiencia>;
  onPendingChange: (pending: boolean) => void;
}) {
  const [e, setE] = useState<Experiencia>(
    editing ?? {
      id: rid(),
      entidad: "",
      nivel: "Docencia universitaria",
      vinculo: "Planta",
      dedicacion: "Tiempo completo",
      horas: "40",
      inicio: "",
      fin: "",
      actualmente: false,
    },
  );
  const [err, setErr] = useState<Record<string, string>>({});
  usePendiente(e, onPendingChange);
  const finCalculo = finEfectivo(e);
  const fechasOk = !!e.inicio && !!finCalculo && !fechasInconsistentes(e.inicio, finCalculo);
  const horasSemanales = horasPorDedicacion(e);
  const dur = fechasOk ? duracionCalendario(e.inicio, finCalculo) : null;

  const esPorHoras = e.dedicacion === "Horas semanales" || e.dedicacion === "Tiempo parcial";

  // Advertencia de coincidencia temporal con otras experiencias.
  const coincidencia =
    horasSemanales > 0 &&
    fechasOk &&
    excesoDedicacionSimultanea(
      [...existentes.filter((x) => x.id !== e.id && x.id !== e.reemplazaA && esVigente(x)), { ...e, fin: finCalculo }].map((x) => ({
        inicio: x.inicio,
        fin: finEfectivo(x),
        horas: x.id === e.id ? horasSemanales : horasPorDedicacion(x),
        nivel: x.nivel,
      })),
    );

  const antesDeGrado = !!(e.inicio && fechaMinima?.fechaGrado && e.inicio < fechaMinima.fechaGrado);
  const antesDeMatricula = !!(
    !antesDeGrado &&
    e.inicio &&
    fechaMinima?.motivo === "matricula" &&
    e.inicio < fechaMinima.fecha
  );

  const horasReconocidas = Math.min(horasSemanales, HORAS_MAX_SEMANALES);
  const ptsExp =
    dur && dur.decimal > 0 && horasSemanales > 0
      ? (dur.decimal * (horasReconocidas / HORAS_MAX_SEMANALES) * PUNTOS_EXPERIENCIA_ANIO[e.nivel]).toFixed(2)
      : null;

  const guardar = () => {
    const errs: Record<string, string> = {};
    const hoy = hoyISO();
    if (!e.entidad.trim()) errs.entidad = "Requerido.";
    if (!e.inicio) errs.inicio = "Requerido.";
    if (e.inicio && e.inicio > hoy) errs.inicio = "La fecha de inicio no puede ser posterior a la fecha actual.";
    if (!e.actualmente) {
      if (!e.fin) errs.fin = "Requerido.";
      else if (e.fin > hoy) errs.fin = "La fecha de finalización no puede ser posterior a la fecha actual.";
      else if (fechasInconsistentes(e.inicio, e.fin)) errs.fin = "La fecha de finalización no puede ser anterior a la fecha de inicio.";
    }
    if (esPorHoras) {
      if (!String(e.horas ?? "").trim()) errs.horas = "Requerido.";
      else if (!(horasNum(e.horas) > 0)) errs.horas = "Ingresa un número de horas semanales mayor que cero.";
    }
    setErr(errs);
    if (Object.keys(errs).length === 0) {
      const horasFinal =
        e.dedicacion === "Tiempo completo"
          ? "40"
          : e.dedicacion === "Medio tiempo"
            ? "20"
            : String(horasNum(e.horas));
      onAdd({
        ...(e.actualmente ? { ...e, fin: "" } : e),
        horas: horasFinal,
        horasTotales: undefined,
      });
    }
  };

  return (
    <div className="flex flex-col">
      {esCorreccion && <CorreccionAviso />}
      {fechaMinima && (
        <p className="mb-4 text-[12px] text-text-secondary">
          Referencia de habilitación profesional:{" "}
          <span className="font-semibold text-navy">{fmtFecha(fechaMinima.fecha)}</span> (
          {fechaMinima.motivo === "matricula" ? "matrícula profesional de Ingeniería" : "grado del pregrado"}). Puedes registrar cualquier fecha; el sistema valida el puntaje en la tabla.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Entidad" required error={err.entidad}>
          <Input value={e.entidad} error={!!err.entidad} onChange={(ev) => setE({ ...e, entidad: ev.target.value })} />
        </Field>
        <Field label="Tipo de actividad" required hint="Determina los puntos por año según el Decreto 1279.">
          <Select
            value={e.nivel}
            onChange={(ev) => setE({
              ...e,
              nivel: ev.target.value as Experiencia["nivel"],
              educacionSuperior: undefined,
              docenteInvestigador: false,
              docenciaMilitar: false,
            })}
          >
            {NIVELES_EXP.map((n) => <option key={n}>{n}</option>)}
          </Select>
        </Field>
        <Field
          label="Tipo de dedicación"
          required
          hint={
            e.dedicacion === "Tiempo completo"
              ? "Equivale automáticamente a 40 horas/semana."
              : e.dedicacion === "Medio tiempo"
                ? "Equivale automáticamente a 20 horas/semana."
                : "Indique las horas semanales certificadas (máximo 40 h/semana reconocibles)."
          }
        >
          <Select
            value={e.dedicacion}
            onChange={(ev) => {
              const dedicacion = ev.target.value as Experiencia["dedicacion"];
              const horas =
                dedicacion === "Tiempo completo"
                  ? "40"
                  : dedicacion === "Medio tiempo"
                    ? "20"
                    : e.dedicacion === "Tiempo completo" || e.dedicacion === "Medio tiempo"
                      ? ""
                      : e.horas;
              setE({ ...e, dedicacion, horas });
            }}
          >
            {e.dedicacion === "Tiempo parcial" && <option>Tiempo parcial</option>}
            {DEDICACIONES_EXP.map((d) => <option key={d}>{d}</option>)}
          </Select>
        </Field>

        {esPorHoras && (
          <Field label="Horas semanales certificadas" required error={err.horas} hint="Máximo 40 h/semana reconocibles.">
            <Input
              type="number"
              min={1}
              step="any"
              inputMode="decimal"
              value={e.horas ?? ""}
              error={!!err.horas}
              onChange={(ev) => setE({ ...e, horas: ev.target.value })}
              placeholder="Ej. 16"
            />
          </Field>
        )}

        <Field label="Fecha de inicio" required error={err.inicio}>
          <Input type="date" max={hoyISO()} value={e.inicio} error={!!err.inicio} onChange={(ev) => setE({ ...e, inicio: ev.target.value })} />
        </Field>
        <Field
          label="Fecha de finalización"
          required={!e.actualmente}
          error={err.fin}
          hint={e.actualmente ? `Corte al día actual del sistema: ${fmtFecha(hoyISO())}.` : undefined}
        >
          <Input
            type="date"
            min={e.inicio || undefined}
            max={hoyISO()}
            value={e.actualmente ? "" : e.fin}
            disabled={e.actualmente}
            error={!!err.fin}
            onChange={(ev) => setE({ ...e, fin: ev.target.value })}
          />
          <label className="mt-2 flex items-center gap-2 text-[13px] text-text-secondary">
            <input
              type="checkbox"
              className="size-4 rounded border-border-soft accent-navy"
              checked={!!e.actualmente}
              onChange={(ev) => setE({ ...e, actualmente: ev.target.checked, fin: "" })}
            />
            Actualmente (esta experiencia continúa vigente)
          </label>
        </Field>

        <fieldset className="flex flex-col gap-2 rounded-lg border border-border-soft px-4 py-3 md:col-span-2">
          <legend className="px-1 text-[13px] font-semibold text-navy">Periodo certificado para el escalafón</legend>
          {e.nivel === "Docencia universitaria" && (
            <label className="flex items-start gap-2 text-[13px] text-text-primary">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-navy"
                checked={e.docenciaMilitar === true}
                onChange={(ev) => {
                  setE({
                    ...e,
                    docenciaMilitar: ev.target.checked,
                    educacionSuperior: e.docenteInvestigador ? true : e.educacionSuperior,
                  });
                }}
              />
              Docencia militar en un instituto de formación o centro de capacitación o educación de las Fuerzas Militares
            </label>
          )}
          <label className="flex items-start gap-2 text-[13px] text-text-primary">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-navy"
              checked={esEducacionSuperior(e)}
              onChange={(ev) => setE({
                ...e,
                educacionSuperior: ev.target.checked,
                docenteInvestigador: ev.target.checked && e.docenteInvestigador,
              })}
            />
            Experiencia en educación superior
          </label>
          <label className="flex items-start gap-2 text-[13px] text-text-primary has-disabled:text-text-secondary">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-navy"
              disabled={!esEducacionSuperior(e)}
              checked={esEducacionSuperior(e) && e.docenteInvestigador === true}
              onChange={(ev) => setE({ ...e, docenteInvestigador: ev.target.checked })}
            />
            El certificado acredita el cargo de docente investigador durante este periodo
          </label>
          <p className="text-[12px] text-text-secondary">
            {esPorHoras
              ? "Para los requisitos de tiempo completo o medio tiempo, selecciona la dedicación que acredite el certificado."
              : "Si el cargo cubre solo parte del periodo, registra los tramos por separado."}
          </p>
        </fieldset>
        {dur && dur.totalDias > 0 && (
          <div className="md:col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[8px] border border-border-soft bg-bg px-4 py-2">
            <span className="text-[12px] font-medium uppercase tracking-wide text-text-secondary">Duración calculada</span>
            <span className="text-[14px] font-bold text-navy">{fmtDuracion(dur)}</span>
            <span className="text-[12px] text-text-secondary">({dur.decimal.toFixed(2)} años calendario · {horasSemanales} h/sem)</span>
          </div>
        )}
        <CampoObservacion value={e.observacion} onChange={(v) => setE({ ...e, observacion: v })} />
      </div>

      {antesDeGrado && (
        <div className="mt-4">
          <InlineAlert tone="warning">
            Esta experiencia inicia antes de la fecha de grado del pregrado ({fmtFecha(fechaMinima?.fechaGrado)}). Se guardará marcada en naranja y el tramo previo al grado puntuará 0.00 pts.
          </InlineAlert>
        </div>
      )}
      {antesDeMatricula && (
        <div className="mt-4">
          <InlineAlert tone="error">
            Con Pregrado en Ingeniería, el tramo posterior al grado y anterior a la tarjeta/matrícula profesional ({fmtFecha(fechaMinima?.fecha)}) se marcará en rojo y puntuará 0.00 pts.
          </InlineAlert>
        </div>
      )}
      {horasSemanales > HORAS_MAX_SEMANALES && (
        <div className="mt-4">
          <InlineAlert tone="info">
            Se conservan las {horasSemanales.toFixed(2)} horas semanales registradas. Para el puntaje se reconocen como máximo {HORAS_MAX_SEMANALES} horas semanales.
          </InlineAlert>
        </div>
      )}
      {ptsExp && (
        <div className="mt-4 rounded-[8px] border border-border-soft bg-navy/5 px-4 py-2.5">
          <p className="text-[13px] text-text-secondary">
            Puntaje estimado (sin simultaneidad ni recortes de fecha): <span className="font-bold text-navy">{ptsExp} pts</span>
          </p>
        </div>
      )}
      {coincidencia && (
        <div className="mt-4">
          <InlineAlert tone="warning">
            Esta experiencia coincide temporalmente con otras. En tramos simultáneos se liquidan proporcionalmente hasta 40 h/sem (1,0 TC), priorizando la actividad de mayor puntaje anual según el Decreto 1279.
          </InlineAlert>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-3">
        <Button variant="tertiary" onClick={onCancel}>Cancelar</Button>
        <Button variant="secondary" onClick={guardar}>{esCorreccion ? "Añadir registro corregido" : editing ? "Guardar cambios" : "Añadir registro"}</Button>
      </div>
    </div>
  );
}

function RequisitoEscalafon({
  item: { criterio, cumple, detalle, acreditado },
  onVerificar,
}: {
  item: ResultadoCriterio;
  onVerificar: (id: string, checked: boolean) => void;
}) {
  if (acreditado !== undefined) {
    return (
      <li>
        <label className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 text-text-primary ${
          cumple ? "border-success bg-success-bg" : "border-border-soft bg-surface"
        }`}>
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-navy"
            checked={acreditado}
            onChange={(ev) => onVerificar(criterio.id, ev.target.checked)}
          />
          <span>
            {criterio.descripcion}
            {criterio.tipo !== "manual" && (
              <span className={`mt-0.5 block text-[11px] ${cumple ? "text-success" : "text-text-secondary"}`}>
                {detalle}
                {acreditado && !cumple && (
                  <span className="mt-1 block font-medium text-warning">
                    Requisito pendiente. Revisa la formación y los periodos marcados como docencia militar.
                  </span>
                )}
              </span>
            )}
          </span>
        </label>
      </li>
    );
  }
  return (
    <li className="flex items-start gap-2">
      {cumple ? (
        <CheckCircle2 aria-label="Cumple" className="mt-0.5 size-4 shrink-0 text-success" />
      ) : (
        <XCircle aria-label="Pendiente" className="mt-0.5 size-4 shrink-0 text-text-secondary" />
      )}
      <div>
        <p className="text-text-primary">{criterio.descripcion}</p>
        <p className="text-[11px] text-text-secondary">{detalle}</p>
      </div>
    </li>
  );
}

function ChecklistEscalafon({
  exp,
  set,
  criterios,
}: {
  exp: Expediente;
  set: SetFn;
  criterios: ConfigCategoriaEscalafon[];
}) {
  const { parametrosValoracion } = useStore();
  const r = resumenPuntaje(exp, criterios, parametrosValoracion);
  const { escalafon } = r;
  const usaArticulo26 = escalafon.categorias.some((cat) =>
    cat.items.some(({ criterio }) => criterio.tipo === "ingreso_art26"),
  );

  const toggleManual = (id: string, checked: boolean) => {
    set((prev) => ({
      ...prev,
      verificacionesEscalafon: {
        ...(prev.verificacionesEscalafon ?? {}),
        [id]: checked,
      },
    }));
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[16px] font-semibold text-navy">Lista de chequeo — Requisitos de escalafón</h3>
          <p className="text-[12px] text-text-secondary">
            CIARP calcula los años con las fechas y la dedicación de las experiencias registradas. Marca solo las acreditaciones que tengan soporte.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold ${
            escalafon.categoriaAsignada
              ? "bg-success-bg text-success"
              : "bg-warning-bg text-warning"
          }`}
        >
          Categoría: {etiquetaCategoria(escalafon.categoriaAsignada)}
        </span>
      </div>

      <div className="mb-3 rounded-lg border border-border-soft bg-bg/50 p-3 text-[12px]">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          {usaArticulo26 && (
            <label className="flex flex-1 cursor-pointer items-start gap-2 text-text-primary">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-navy"
                checked={exp.verificacionesEscalafon?.["art26-oficial"] === true}
                onChange={(ev) => toggleManual("art26-oficial", ev.target.checked)}
              />
              <span>Se acredita el grado de capitán u oficial superior de las Fuerzas Militares o de la Policía Nacional como alternativa al título profesional (art. 26.1).</span>
            </label>
          )}
          <div className="w-full md:max-w-xs">
            <Field
              label="Categoría previa en universidad oficial (MT o TC, opcional)"
              hint="Si acredita categoría vigente en otra universidad pública, se reconoce en el escalafón."
            >
              <Select
                value={exp.categoriaUniversidadOficial ?? ""}
                onChange={(ev) =>
                  set((prev) => ({
                    ...prev,
                    categoriaUniversidadOficial: ev.target.value as Categoria | "",
                  }))
                }
              >
                <option value="">Ninguna / No aplica</option>
                {CATEGORIAS.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      </div>
      {usaArticulo26 && (
        <details className="mb-4 rounded-lg border border-border-soft bg-bg/50 px-3 py-2 text-[12px] text-text-secondary">
          <summary className="cursor-pointer font-semibold text-navy">
            Acuerdo 04 de 2004 · Requisitos generales y cómputo de años
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <p>
              El digitador avala por separado las condiciones de vinculación, reputación y trayectoria del art. 26.
              CIARP verifica la formación registrada y la convalidación de títulos extranjeros. El posgrado es
              preferente para Auxiliar y obligatorio desde Asistente.
            </p>
            <p>
              TC significa tiempo completo y MT, medio tiempo. Para los arts. 43 a 45 se cuenta la duración certificada
              a TC o MT, una sola vez por requisito. Para el puntaje de experiencia se aplican equivalencias a TC.
            </p>
            <p>
              La exención por talento joven del art. 42 se limita a su numeral 2. La del art. 26 concierne a los
              numerales 2 y 5 de ese artículo y se verifica en el ingreso.
              Para acreditar años de docencia militar, selecciona «Docencia universitaria» y marca el periodo
              de las Fuerzas Militares. Si también corresponde a educación superior, indícalo en ese registro.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-navy underline">
              <a href="https://umng.edu.co/wp-content/uploads/2026/03/Reglamento-docente.pdf#page=6" target="_blank" rel="noreferrer">Reglamento docente, art. 26</a>
              <a href="https://umng.edu.co/wp-content/uploads/2026/03/Reglamento-docente.pdf#page=10" target="_blank" rel="noreferrer">Reglamento docente, arts. 42–45</a>
              <a href="https://www.cancilleria.gov.co/normograma/compilacion/docs/decreto_1070_2015.htm" target="_blank" rel="noreferrer">Decreto 1495 de 2002, compilado en el Decreto 1070 de 2015</a>
              <a href="https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=5356#page=3" target="_blank" rel="noreferrer">Decreto 1279 de 2002, arts. 8 y 9</a>
            </div>
          </div>
        </details>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {escalafon.categorias.map((cat) => {
          const esAsignada = escalafon.categoriaAsignada === cat.categoria;
          const obligatorios = cat.items.filter((i) => !i.criterio.grupoAlternativo?.trim());
          const gruposMap = new Map<string, typeof cat.items>();
          for (const it of cat.items) {
            const g = it.criterio.grupoAlternativo?.trim();
            if (!g) continue;
            const list = gruposMap.get(g) ?? [];
            list.push(it);
            gruposMap.set(g, list);
          }

          return (
            <div
              key={cat.categoria}
              className={`rounded-[10px] border p-4 ${
                esAsignada
                  ? "border-success bg-success-bg/30"
                  : cat.cumple
                    ? "border-navy/30 bg-navy/5"
                    : "border-border-soft bg-surface"
              }`}
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14px] font-bold text-navy">
                    {cat.categoria} <span className="text-[11px] font-normal text-text-secondary">· {cat.articulo}</span>
                  </p>
                  <p className="text-[11px] text-text-secondary">{cat.descripcion}</p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    cat.cumple ? "bg-success-bg text-success" : "bg-disabled text-text-secondary"
                  }`}
                >
                  {cat.cumple ? (
                    <>
                      <CheckCircle2 className="size-3.5" />{" "}
                      {cat.homologadaUniversidadOficial
                        ? esAsignada
                          ? "Asignada · Univ. oficial"
                          : "Homologada"
                        : esAsignada
                          ? "Asignada"
                          : "Cumple"}
                    </>
                  ) : (
                    <>
                      <XCircle className="size-3.5" /> No cumple
                    </>
                  )}
                </span>
              </div>

              <ul className="mt-2 flex flex-col gap-2 text-[12px]">
                {obligatorios.map((it) => (
                  <RequisitoEscalafon key={it.criterio.id} item={it} onVerificar={toggleManual} />
                ))}

                {Array.from(gruposMap.entries()).map(([gKey, items]) => {
                  const cumpleGrupo = items.some((i) => i.cumple);
                  return (
                    <li
                      key={gKey}
                      className="rounded-[8px] border border-border-soft bg-bg/70 p-2.5"
                    >
                      <p className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-navy">
                        <span>Cumplir al menos una alternativa</span>
                        <span className={cumpleGrupo ? "text-success" : "text-text-secondary"}>
                          {cumpleGrupo ? "Cumple" : "Pendiente"}
                        </span>
                      </p>
                      <ul className="flex flex-col gap-1.5">
                        {items.map((it) => (
                          <RequisitoEscalafon key={it.criterio.id} item={it} onVerificar={toggleManual} />
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function PasoExperiencia({
  exp,
  set,
  bit,
  onPendingChange,
  criterios,
}: {
  exp: Expediente;
  set: SetFn;
  bit: BitFn;
  onPendingChange: (pending: boolean) => void;
  criterios: ConfigCategoriaEscalafon[];
}) {
  const { parametrosValoracion } = useStore();
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<Experiencia | null>(null);
  const [pendingEdit, setPendingEdit] = useState<Experiencia | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Experiencia | null>(null);
  const col = useColeccion<Experiencia>(exp, set, bit, "experiencia", "Experiencia", (r) =>
    `${r.nivel} · ${r.entidad} (${fmtFecha(r.inicio)} — ${r.actualmente ? `Actualidad (${fmtFecha(hoyLocalISO())})` : fmtFecha(r.fin)}) · ${r.dedicacion}`,
  );

  const upsert = (r: Experiencia) => {
    col.guardar(r);
    setForm(false);
    setEditing(null);
    onPendingChange(false);
  };

  const cerrarForm = () => {
    onPendingChange(false);
    setForm(false);
    setEditing(null);
  };

  const res = resumenPuntaje(exp, criterios, parametrosValoracion).experiencia;
  const porId = new Map(res.detalle.map((d) => [d.id, d]));
  const fechaMinima = fechaMinimaExperiencia(exp.formacion);
  const hayAntesPregrado = res.detalle.some((d) => d.estadoFecha === "antes_pregrado");
  const hayAntesMatricula = res.detalle.some((d) => d.estadoFecha === "antes_matricula");
  const hoyTexto = fmtFecha(hoyLocalISO());

  return (
    <div className="flex flex-col gap-4">
      {hayAntesPregrado && (
        <InlineAlert tone="warning">
          Las experiencias resaltadas en naranja inician antes de la fecha de grado del pregrado y no puntúan en el tramo previo al grado.
        </InlineAlert>
      )}
      {hayAntesMatricula && (
        <InlineAlert tone="error">
          Las experiencias resaltadas en rojo corresponden a Pregrado en Ingeniería sin tarjeta/matrícula profesional vigente en ese tramo (0.00 pts hasta la fecha de matrícula).
        </InlineAlert>
      )}
      {res.detalle.some((d) => d.simultanea) && (
        <InlineAlert tone="info">
          {CRITERIO_SIMULTANEIDAD}
        </InlineAlert>
      )}

      {exp.experiencia.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-[14px]">
              <thead>
                <tr className="border-b border-border-soft bg-bg/60 text-left text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
                  <th className="px-4 py-3">Entidad / Actividad</th>
                  <th className="px-4 py-3">Periodo</th>
                  <th className="px-4 py-3">Tiempo certificado</th>
                  <th className="px-4 py-3">Tiempo reconocido</th>
                  <th className="px-4 py-3 text-right">Puntos</th>
                  <th className="px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {exp.experiencia.map((r) => {
                  const det = porId.get(r.id);
                  const vig = esVigente(r);
                  const rowCls =
                    det?.estadoFecha === "antes_matricula"
                      ? "bg-red-50/90 border-l-4 border-l-red-600"
                      : det?.estadoFecha === "antes_pregrado"
                        ? "bg-orange-50/90 border-l-4 border-l-orange-500"
                        : "";
                  const horasMostrar = horasPorDedicacion(r);
                  return (
                    <tr key={r.id} className={`border-b border-border-soft align-top last:border-0 ${rowCls}`}>
                      <td className="px-4 py-3">
                        <p className={`font-medium text-text-primary ${col.segunda ? tonoTexto(r) : ""}`}>{r.entidad}</p>
                        <p className="text-[12px] text-text-secondary">
                          {r.nivel} · {r.dedicacion} ({horasMostrar} h/sem)
                        </p>
                        {esEducacionSuperior(r) && (
                          <p className="text-[12px] font-medium text-navy">
                            Educación superior{r.docenteInvestigador === true && " · Docente investigador"}
                          </p>
                        )}
                        {r.docenciaMilitar && r.nivel === "Docencia universitaria" && (
                          <p className="text-[12px] font-medium text-navy">Docencia militar</p>
                        )}
                        {det?.estadoFecha === "antes_pregrado" && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                            <AlertTriangle className="size-3" /> Anterior al grado del pregrado (0 pts en tramo previo)
                          </span>
                        )}
                        {det?.estadoFecha === "antes_matricula" && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                            <AlertTriangle className="size-3" /> Sin tarjeta/matrícula profesional (0 pts en tramo previo)
                          </span>
                        )}
                        {det?.descartadaPorSimultaneidad && (
                          <p className="mt-1 text-[11px] font-semibold text-navy/80">
                            Recortada o descartada en simultaneidad por exceder el tope de 40 h/sem
                          </p>
                        )}
                        {r.observacion?.trim() && <p className="mt-0.5 text-[11px] italic text-text-secondary">Observación: {r.observacion}</p>}
                        {col.segunda && <div className="mt-1.5"><EnvioBadge r={r} /></div>}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-text-secondary">
                        <p>{fmtFecha(r.inicio)} → {r.actualmente ? `Actualidad (${hoyTexto})` : fmtFecha(r.fin)}</p>
                      </td>
                      <td className="px-4 py-3 text-text-primary">
                        <p className="font-medium text-navy">
                          {det ? fmtDuracion(det.duracionCertificada) : fmtDuracion(duracionCalendario(r.inicio, finEfectivo(r)))}
                        </p>
                        <p className="text-[11px] tabular-nums text-text-secondary">
                          {det ? `${det.anios.toFixed(2)} años` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-text-primary">
                        {vig && det ? (
                          <>
                            <p className="font-medium text-navy">{fmtDiasReconocidos(det.diasReconocidos)}</p>
                            <p className="text-[11px] tabular-nums text-text-secondary">
                              {det.aniosReconocidosTC.toFixed(2)} años equiv. TC
                            </p>
                          </>
                        ) : (
                          <span className="text-[12px] text-text-secondary">No puntúa</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-navy">
                        {det ? det.puntos.toFixed(2) : vig ? "0.00" : "No puntúa"}
                      </td>
                      <td className="px-4 py-3">
                        <AccionesRegistro
                          r={r}
                          segunda={col.segunda}
                          onEdit={() => setPendingEdit(r)}
                          onDelete={() => setPendingDelete(r)}
                          onExcluir={() => col.marcar(r, "no_tenido_en_cuenta")}
                          onIncluir={() => col.marcar(r, "vigente")}
                          onReemplazar={() => { setEditing(col.prepararReemplazo(r)); setForm(true); }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border-soft bg-navy/5 px-4 py-2.5 text-[13px]">
            <span className="text-text-secondary">
              Total Experiencia calificada
              {res.sinTope > res.valor && ` (tope de categoría ${res.tope} aplicado; calculado ${res.sinTope.toFixed(2)})`}
            </span>
            <span className="font-bold tabular-nums text-navy">{res.valor.toFixed(2)} pts</span>
          </div>
        </Card>
      )}

      <Button variant="outline" onClick={() => { setEditing(null); setForm(true); }} className="self-start">
        <Plus className="size-[18px]" /> Añadir experiencia
      </Button>

      <ChecklistEscalafon exp={exp} set={set} criterios={criterios} />

      <Modal
        open={form}
        wide
        onClose={cerrarForm}
        title={
          editing?.reemplazaA && !exp.experiencia.some((x) => x.id === editing.id)
            ? "Corregir experiencia calificada"
            : editing
              ? "Editar experiencia calificada"
              : "Añadir experiencia calificada"
        }
      >
        <FormExperiencia
          key={editing?.id ?? "nuevo"}
          onAdd={upsert}
          existentes={exp.experiencia}
          editing={editing}
          esCorreccion={!!editing?.reemplazaA && !exp.experiencia.some((x) => x.id === editing.id)}
          fechaMinima={fechaMinima}
          onPendingChange={onPendingChange}
          onCancel={cerrarForm}
        />
      </Modal>

      <ConfirmEditModal
        open={!!pendingEdit}
        onCancel={() => setPendingEdit(null)}
        onConfirm={() => { setEditing(pendingEdit); setForm(true); setPendingEdit(null); }}
      />
      <ConfirmDeleteModal
        open={!!pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) col.eliminar(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

// =====================================================================
// PASO 4 — Productividad académica
// =====================================================================

const TIPOS_PRODUCTO = [
  "Artículo",
  "Libro",
  "Video / producción cinematográfica / fonográfica",
  "Premio",
  "Patente",
  "Obra artística",
  "Producción técnica",
  "Software",
];
const TIPOS_LIBRO = [
  "Libro resultado de investigación",
  "Libro de texto",
  "Libro de ensayo",
  "Traducción de libro",
];
const REQUIERE_PARES = ["Libro", "Video / producción cinematográfica / fonográfica", "Obra artística"];

function FormProducto({
  onAdd,
  existentes,
  editing,
  esCorreccion,
  onCancel,
  onPendingChange,
}: {
  onAdd: (p: Producto) => void;
  existentes: Producto[];
  editing: Producto | null;
  esCorreccion?: boolean;
  onCancel: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const [p, setP] = useState<Producto>(
    editing
      ? { ...editing, doi: editing.doi ?? editing.issnSecundario }
      : { id: rid(), tipo: "Artículo", nombre: "", titulo: "", autores: 1, requierePares: false, tipoArticulo: "Artículo completo" }
  );
  // Texto del campo de autores (permite borrar y reescribir con el teclado).
  const [autoresTxt, setAutoresTxt] = useState(String(editing?.autores ?? 1));
  const [err, setErr] = useState<Record<string, string>>({});
  const [buscandoDoi, setBuscandoDoi] = useState(false);
  const [doiFeedback, setDoiFeedback] = useState<{ tone: "success" | "warning" | "error"; text: string } | null>(null);
  const doiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => doiAbortRef.current?.abort(), []);
  usePendiente(p, onPendingChange);

  const tituloActual = p.tipo === "Artículo" ? (p.titulo ?? "").trim() : p.nombre.trim();
  const doiActualNorm = normalizeDoi(p.doi ?? "").toLowerCase();
  const dup = existentes.some((x) => {
    if (x.id === p.id || x.id === p.reemplazaA || !esVigente(x)) return false;
    const doiExistente = normalizeDoi(x.doi ?? x.issnSecundario ?? "").toLowerCase();
    if (doiActualNorm && doiExistente && doiActualNorm === doiExistente) return true;
    const tituloExistente = (x.titulo?.trim() || x.nombre).trim().toLowerCase();
    return Boolean(tituloActual && tituloExistente === tituloActual.toLowerCase());
  });

  const esVideo = p.tipo === "Video / producción cinematográfica / fonográfica";
  const esObra = p.tipo === "Obra artística";
  const esPremio = p.tipo === "Premio";
  const usaAmbito = esVideo || esObra || esPremio;

  const setTipo = (tipo: string) => {
    setP((prev) => ({
      ...prev,
      tipo,
      nombre: tipo === "Artículo" ? "" : (prev.titulo?.trim() || prev.nombre),
      titulo: tipo === "Artículo" ? (prev.nombre || prev.titulo || "") : undefined,
      requierePares: REQUIERE_PARES.includes(tipo),
      conceptoPares: REQUIERE_PARES.includes(tipo) ? "Pendiente de concepto" : undefined,
      clasificacion: undefined,
      tipoArticulo: tipo === "Artículo" ? "Artículo completo" : undefined,
      subtipo: undefined,
      ambito: undefined,
      pais: undefined,
      impacto: undefined,
    }));
    setDoiFeedback(null);
    setErr({});
  };

  const buscarDoi = async () => {
    const rawDoi = p.doi?.trim() ?? "";
    if (!rawDoi) {
      setDoiFeedback({ tone: "warning", text: "Ingrese un DOI antes de realizar la búsqueda." });
      return;
    }

    doiAbortRef.current?.abort();
    const controller = new AbortController();
    doiAbortRef.current = controller;
    setBuscandoDoi(true);
    setDoiFeedback(null);

    try {
      const response = await fetch(`/api/doi?doi=${encodeURIComponent(rawDoi)}`, {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as
        | { found?: boolean; data?: DoiMetadata; reason?: string; error?: string }
        | null;

      if (controller.signal.aborted) return;

      if (response.ok && payload?.found && payload.data) {
        const meta = payload.data;
        setP((prev) => ({
          ...prev,
          doi: meta.doi,
          issnSecundario: undefined,
          titulo: meta.titulo ?? prev.titulo,
          nombre: meta.revista ?? prev.nombre,
          fecha: meta.fecha ?? prev.fecha,
          issn: meta.issn ?? prev.issn,
          autores: meta.autores && meta.autores >= 1 ? meta.autores : prev.autores,
        }));
        if (meta.autores && meta.autores >= 1) {
          setAutoresTxt(String(meta.autores));
        }
        setErr((prev) => {
          const next = { ...prev };
          if (meta.titulo) delete next.titulo;
          if (meta.revista) delete next.nombre;
          if (meta.fecha) delete next.fecha;
          if (meta.autores && meta.autores >= 1) delete next.autores;
          return next;
        });

        const completados: string[] = [];
        if (meta.titulo) completados.push("Título del producto");
        if (meta.revista) completados.push("Nombre de la revista");
        if (meta.fecha) completados.push("Fecha de publicación");
        if (meta.issn) completados.push("ISSN");
        if (meta.autores && meta.autores >= 1) completados.push("Número de autores");

        const precisionNota =
          meta.fecha && meta.fechaPrecision && meta.fechaPrecision !== "day"
            ? " El DOI no especificó el día exacto; verifique la fecha de publicación."
            : "";

        setDoiFeedback({
          tone: "success",
          text: `Información encontrada satisfactoriamente. Se autocompletaron: ${completados.join(", ")}. Verifique los datos y complete los campos faltantes.${precisionNota}`,
        });
        return;
      }

      if (response.status === 404 || payload?.reason === "not_found") {
        setDoiFeedback({
          tone: "warning",
          text:
            payload?.error ||
            "No se encontró información para este DOI. Por favor, diligencie los campos manualmente.",
        });
        return;
      }

      setDoiFeedback({
        tone: "warning",
        text:
          payload?.error ||
          "No fue posible consultar el DOI en este momento. Puede intentar nuevamente o diligenciar los campos manualmente.",
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setDoiFeedback({
        tone: "warning",
        text: "No fue posible consultar el DOI en este momento. Puede intentar nuevamente o diligenciar los campos manualmente.",
      });
    } finally {
      if (doiAbortRef.current === controller) {
        setBuscandoDoi(false);
      }
    }
  };

  // Recalcula el subtipo (clave de puntaje) según ámbito y modalidad.
  const recomponer = (next: Producto): Producto => {
    if (next.tipo === "Video / producción cinematográfica / fonográfica") {
      next.subtipo = next.ambito
        ? `Video/Cine/Fonografía — ${next.ambito === "Internacional" ? "internacional" : "nacional"}`
        : undefined;
    } else if (next.tipo === "Obra artística") {
      next.subtipo =
        next.impacto && next.ambito
          ? `Obra artística — ${next.impacto} ${next.ambito === "Internacional" ? "internacional" : "nacional"}`
          : undefined;
    } else if (next.tipo === "Premio") {
      // El puntaje normativo del premio no varía por ámbito, pero el usuario
      // debe elegir explícitamente Nacional o Internacional.
      next.subtipo = next.ambito ? "Premio nacional o internacional" : undefined;
    }
    // Al cambiar a Nacional se limpia el país.
    if (next.ambito !== "Internacional") next.pais = undefined;
    return next;
  };

  const ptsPreview = puntajeProducto(p);

  const guardar = () => {
    const e: Record<string, string> = {};
    if (p.tipo === "Artículo") {
      if (!p.titulo?.trim()) e.titulo = "Requerido.";
      if (!p.nombre.trim()) e.nombre = "Requerido.";
      if (!p.clasificacion) e.clasificacion = "Requerido.";
      if (!p.fecha) e.fecha = "La fecha de publicación es obligatoria para continuar.";
    } else {
      if (!p.nombre.trim()) e.nombre = "Requerido.";
    }
    if (p.tipo === "Libro" && !p.subtipo) e.subtipo = "Requerido.";
    if (esObra && !p.impacto) e.impacto = "Requerido.";
    if (usaAmbito && !p.ambito) e.ambito = "Requerido.";
    if (usaAmbito && p.ambito === "Internacional" && !p.pais)
      e.pais = "Selecciona el país del producto internacional.";
    if (!/^\d+$/.test(autoresTxt) || Number(autoresTxt) < 1)
      e.autores = "Ingresa un número entero de autores, mínimo 1.";
    setErr(e);
    if (Object.keys(e).length === 0) {
      onAdd({
        ...p,
        titulo: p.tipo === "Artículo" ? p.titulo?.trim() : undefined,
      });
    }
  };

  return (
    <div className="flex flex-col">
      {esCorreccion && <CorreccionAviso />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Tipo de producto académico" required>
          <Select value={p.tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS_PRODUCTO.map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        {p.tipo !== "Artículo" && (
          <Field label="Título del producto" required error={err.nombre}>
            <Input value={p.nombre} error={!!err.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} />
          </Field>
        )}

        {p.tipo === "Artículo" && (
          <>
            <div className="md:col-span-2 flex flex-col gap-2">
              <label htmlFor="producto-doi" className="text-[14px] font-semibold leading-5 text-text-primary">
                DOI (opcional)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="producto-doi"
                  value={p.doi ?? ""}
                  placeholder="Ej. 10.1000/xyz123 o https://doi.org/10.1000/xyz123"
                  onChange={(e) => {
                    setP({ ...p, doi: e.target.value, issnSecundario: undefined });
                    if (doiFeedback) setDoiFeedback(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void buscarDoi();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  loading={buscandoDoi}
                  onClick={() => void buscarDoi()}
                  className="shrink-0"
                >
                  <Search className="size-4" /> Buscar DOI
                </Button>
              </div>
              <span className="text-[12px] leading-4 text-text-secondary">
                Ingrese el DOI para autocompletar automáticamente los datos del artículo, o diligencie los campos manualmente.
              </span>
              {doiFeedback && <InlineAlert tone={doiFeedback.tone}>{doiFeedback.text}</InlineAlert>}
            </div>

            <div className="md:col-span-2">
              <Field label="Título del producto" required error={err.titulo}>
                <Input
                  value={p.titulo ?? ""}
                  error={!!err.titulo}
                  placeholder="Ej. Análisis comparativo de modelos de optimización"
                  onChange={(e) => setP({ ...p, titulo: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Nombre de la revista" required error={err.nombre}>
              <Input
                value={p.nombre}
                error={!!err.nombre}
                placeholder="Ej. Revista Ingeniería e Investigación"
                onChange={(e) => setP({ ...p, nombre: e.target.value })}
              />
            </Field>
            <Field label="Clasificación" required error={err.clasificacion}>
              <Select value={p.clasificacion ?? ""} error={!!err.clasificacion} onChange={(e) => setP({ ...p, clasificacion: e.target.value as Producto["clasificacion"] })}>
                <option value="">Seleccione…</option>
                {(["A1", "A2", "B", "C"] as const).map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Tipo de artículo" required hint="Factor de puntaje según el Decreto 1279 de 2002.">
              <Select
                value={p.tipoArticulo ?? "Artículo completo"}
                onChange={(e) => setP({ ...p, tipoArticulo: e.target.value as TipoArticulo })}
              >
                <option value="Artículo completo">Artículo completo (100 %)</option>
                {p.tipoArticulo === "Artículo tradicional" && (
                  <option value="Artículo tradicional">Artículo tradicional (100 %)</option>
                )}
                <option value="Comunicación corta">Comunicación corta / artículo corto (60 %)</option>
                <option value="Reporte de caso">Reporte de caso (30 %)</option>
                <option value="Revisión de tema">Revisión de tema (30 %)</option>
                <option value="Carta al editor">Carta al editor (30 %)</option>
                <option value="Editorial">Editorial (30 %)</option>
              </Select>
            </Field>
            <Field label="Fecha de publicación" required error={err.fecha}>
              <Input type="date" value={p.fecha ?? ""} error={!!err.fecha} onChange={(e) => setP({ ...p, fecha: e.target.value })} />
            </Field>
            <Field label="ISSN">
              <Input value={p.issn ?? ""} placeholder="Ej. 1234-5678" onChange={(e) => setP({ ...p, issn: e.target.value })} />
            </Field>
          </>
        )}

        {p.tipo === "Libro" && (
          <Field label="Tipo de libro" required error={err.subtipo}>
            <Select value={p.subtipo ?? ""} error={!!err.subtipo} onChange={(e) => setP({ ...p, subtipo: e.target.value })}>
              <option value="">Seleccione…</option>
              {TIPOS_LIBRO.map((t) => <option key={t}>{t}</option>)}
            </Select>
          </Field>
        )}

        {esObra && (
          <Field label="Modalidad de la obra" required error={err.impacto}>
            <Select
              value={p.impacto ?? ""}
              error={!!err.impacto}
              onChange={(e) => setP(recomponer({ ...p, impacto: e.target.value }))}
            >
              <option value="">Seleccione…</option>
              <option value="creación original">Creación original</option>
              <option value="complementaria">Complementaria</option>
              <option value="interpretación">Interpretación</option>
            </Select>
          </Field>
        )}

        {usaAmbito && (
          <Field label="Origen" required error={err.ambito}>
            <Select
              value={p.ambito ?? ""}
              error={!!err.ambito}
              onChange={(e) => setP(recomponer({ ...p, ambito: e.target.value as Producto["ambito"] }))}
            >
              <option value="">Seleccione…</option>
              <option>Nacional</option>
              <option>Internacional</option>
            </Select>
          </Field>
        )}

        {usaAmbito && p.ambito === "Internacional" && (
          <Field label="País" required error={err.pais}>
            <Select value={p.pais ?? ""} error={!!err.pais} onChange={(e) => setP({ ...p, pais: e.target.value })}>
              <option value="">Seleccione…</option>
              {PAISES.filter((x) => x !== "Colombia").map((x) => <option key={x}>{x}</option>)}
            </Select>
          </Field>
        )}


        <Field label="Número de autores" required error={err.autores} hint="Número entero (mínimo 1). Afecta el puntaje según el Decreto 1279.">
          <Input
            inputMode="numeric"
            pattern="[0-9]*"
            value={autoresTxt}
            error={!!err.autores}
            onChange={(e) => {
              // Solo dígitos: sin negativos, decimales ni notación científica.
              const v = e.target.value.replace(/\D/g, "").slice(0, 3);
              setAutoresTxt(v);
              const n = parseInt(v, 10);
              if (n >= 1) setP({ ...p, autores: n });
            }}
          />
        </Field>
        <CampoObservacion value={p.observacion} onChange={(v) => setP({ ...p, observacion: v })} />
      </div>

      {ptsPreview > 0 && (
        <div className="mt-4 rounded-[8px] border border-border-soft bg-navy/5 px-4 py-2.5">
          <p className="text-[13px] text-text-secondary">
            Puntaje estimado: <span className="font-bold text-navy">{ptsPreview.toFixed(2)} pts</span>
          </p>
        </div>
      )}

      {p.requierePares && (
        <div className="mt-4 flex flex-col gap-3">
          <InlineAlert tone="warning">
            Este producto requiere concepto de pares. No se contabilizará hasta registrar el concepto y el puntaje.
          </InlineAlert>
          <label className="flex items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              checked={p.conceptoPares === "Registrado"}
              onChange={(e) => setP({ ...p, conceptoPares: e.target.checked ? "Registrado" : "Pendiente de concepto", puntajePares: e.target.checked ? p.puntajePares : undefined })}
              className="size-4 accent-[var(--color-navy)]"
            />
            Concepto de pares registrado
          </label>
          {p.conceptoPares === "Registrado" && (
            <Field label="Puntaje recibido de pares" required>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={p.puntajePares ?? ""}
                  placeholder="0.00"
                  onChange={(e) => setP({ ...p, puntajePares: e.target.value === "" ? undefined : Number(e.target.value) })}
                  className="max-w-[140px]"
                />
                <span className="text-[13px] text-text-secondary">puntos</span>
              </div>
            </Field>
          )}
        </div>
      )}

      {dup && (
        <div className="mt-4">
          <InlineAlert tone="warning">
            Ya existe un producto con el mismo nombre. Verifique que no sea un duplicado.
          </InlineAlert>
        </div>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <Button variant="tertiary" onClick={onCancel}>Cancelar</Button>
        <Button variant="secondary" onClick={guardar}>{esCorreccion ? "Añadir registro corregido" : editing ? "Guardar cambios" : "Añadir producto"}</Button>
      </div>
    </div>
  );
}

function PasoProductividad({
  exp,
  set,
  bit,
  onPendingChange,
  criterios,
}: {
  exp: Expediente;
  set: SetFn;
  bit: BitFn;
  onPendingChange: (pending: boolean) => void;
  criterios: ConfigCategoriaEscalafon[];
}) {
  const { parametrosValoracion } = useStore();
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<Producto | null>(null);
  const [pendingEdit, setPendingEdit] = useState<Producto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Producto | null>(null);
  const col = useColeccion<Producto>(exp, set, bit, "productividad", "Productividad", (p) => {
    const pts = puntajeProducto(p);
    const tituloMostrar = p.titulo?.trim() || p.nombre;
    const revistaTxt = p.tipo === "Artículo" && p.titulo?.trim() && p.nombre?.trim() ? ` (${p.nombre})` : "";
    return `${p.tipo}: "${tituloMostrar}"${revistaTxt} · ${p.autores} autor(es) · ${pts > 0 ? pts.toFixed(2) + " pts" : "Pendiente pares"}`;
  });
  const res = resumenPuntaje(exp, criterios, parametrosValoracion).productividad;

  const upsert = (p: Producto) => {
    col.guardar(p);
    setForm(false);
    setEditing(null);
    onPendingChange(false);
  };

  const cerrarForm = () => {
    onPendingChange(false);
    setForm(false);
    setEditing(null);
  };

  const grupos = exp.productividad.reduce<Record<string, Producto[]>>((acc, p) => {
    (acc[p.tipo] = acc[p.tipo] ?? []).push(p);
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-4">
      {exp.productividad.length > 0 && (
        <div className="flex flex-col gap-2">
          {Object.entries(grupos).map(([tipo, items]) => (
            <div key={tipo} className="overflow-hidden rounded-[8px] border border-border-soft bg-surface">
              <div className="flex items-center gap-2 border-b border-border-soft bg-navy/5 px-3 py-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-navy">{tipo}</span>
                <span className="ml-auto text-[11px] text-text-secondary">{items.length} {items.length === 1 ? "ítem" : "ítems"}</span>
              </div>
              <ul className="divide-y divide-border-soft">
                {items.map((p) => {
                  const pts = puntajeProducto(p);
                  const pend = p.requierePares && p.conceptoPares !== "Registrado";
                  const vig = esVigente(p);
                  const doiTxt = p.doi || p.issnSecundario;
                  const tituloMostrar = p.titulo?.trim() || p.nombre;
                  const revistaMeta = p.tipo === "Artículo" && p.titulo?.trim() && p.nombre?.trim() ? p.nombre : null;
                  return (
                    <li key={p.id} className="flex items-start gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] font-medium text-text-primary ${col.segunda ? tonoTexto(p) : ""}`}>{tituloMostrar}</span>
                        {revistaMeta && (
                          <span className="block truncate text-[12px] text-text-secondary">{revistaMeta}</span>
                        )}
                        <span className="block text-[11px] text-text-secondary">
                          {[
                            p.clasificacion,
                            p.tipo === "Artículo" && p.tipoArticulo && p.tipoArticulo !== "Artículo completo"
                              ? p.tipoArticulo
                              : null,
                            p.fecha && fmtFecha(p.fecha),
                            `${p.autores} autor${p.autores === 1 ? "" : "es"}`,
                            p.issn && `ISSN ${p.issn}`,
                            doiTxt && `DOI ${doiTxt}`,
                          ].filter(Boolean).join(" · ")}
                        </span>
                        {p.observacion?.trim() && <span className="block text-[11px] italic text-text-secondary">Observación: {p.observacion}</span>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-3">
                          {col.segunda && <EnvioBadge r={p} />}
                          <AccionesRegistro
                            r={p}
                            segunda={col.segunda}
                            onEdit={() => setPendingEdit(p)}
                            onDelete={() => setPendingDelete(p)}
                            onExcluir={() => col.marcar(p, "no_tenido_en_cuenta")}
                            onIncluir={() => col.marcar(p, "vigente")}
                            onReemplazar={() => { setEditing(col.prepararReemplazo(p)); setForm(true); }}
                          />
                        </div>
                      </div>
                      <span className={`shrink-0 text-[12px] font-bold tabular-nums ${!vig ? "text-text-secondary" : pend ? "text-warning" : "text-navy"}`}>
                        {!vig ? "No puntúa" : pend ? "Pendiente de pares" : `${pts.toFixed(2)} pts`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-2 rounded-[8px] border border-border-soft bg-navy/5 px-4 py-2.5 text-[13px]">
            <span className="text-text-secondary">
              Total Productividad académica{res.sinTope > res.valor && ` (tope ${res.tope} aplicado; calculado ${res.sinTope.toFixed(2)})`}
            </span>
            <span className="font-bold tabular-nums text-navy">{res.valor.toFixed(2)} pts</span>
          </div>
        </div>
      )}

      <Button variant="outline" onClick={() => { setEditing(null); setForm(true); }} className="self-start">
        <Plus className="size-[18px]" /> Añadir producto
      </Button>

      <ChecklistEscalafon exp={exp} set={set} criterios={criterios} />

      <Modal
        open={form}
        wide
        onClose={cerrarForm}
        title={
          editing?.reemplazaA && !exp.productividad.some((x) => x.id === editing.id)
            ? "Corregir producto académico"
            : editing
              ? "Editar producto académico"
              : "Añadir producto académico"
        }
      >
        <FormProducto
          key={editing?.id ?? "nuevo"}
          onAdd={upsert}
          existentes={exp.productividad}
          editing={editing}
          esCorreccion={!!editing?.reemplazaA && !exp.productividad.some((x) => x.id === editing.id)}
          onPendingChange={onPendingChange}
          onCancel={cerrarForm}
        />
      </Modal>

      <ConfirmEditModal
        open={!!pendingEdit}
        onCancel={() => setPendingEdit(null)}
        onConfirm={() => { setEditing(pendingEdit); setForm(true); setPendingEdit(null); }}
      />
      <ConfirmDeleteModal
        open={!!pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) col.eliminar(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

// =====================================================================
// PASO 5 — Resumen
// =====================================================================

const MOTIVO_LABEL: Record<string, string> = {
  pendiente: "Pendiente de convalidación",
  "no-mejor-pregrado": "Cubierto por pregrado anterior",
  "diferencia-pregrado": "Diferencia reconocida hasta el tope máximo de pregrado (183 pts)",
  "titulo-inferior": "Título de nivel inferior obtenido después de un posgrado superior",
  "tope-grupo": "Tope del grupo alcanzado",
  "tope-combo": "Ajuste por tope de la combinación",
  "tope-global": "Tope máximo de posgrados alcanzado",
  "limite-doctorados": "Solo puntúa el primer Doctorado",
};

const GRUPO_INFO: { key: "espNormales" | "maestrias" | "clinicas" | "doctorados"; titulo: string; topeTxt: string }[] = [
  { key: "espNormales", titulo: "Especializaciones normales", topeTxt: "Máx. acumulable: 30 pts" },
  { key: "maestrias", titulo: "Maestrías", topeTxt: "Máx. acumulable: 60 pts" },
  { key: "clinicas", titulo: "Especializaciones clínicas", topeTxt: "Máx. acumulable: 75 pts" },
  { key: "doctorados", titulo: "Doctorados", topeTxt: "Hasta 140 pts según combinación" },
];

// Lista compacta de un grupo de formación con su encabezado y subtotal.
function FilaGrupo({ titulo, topeTxt, sub, items }: { titulo: string; topeTxt: string; sub?: SubtotalGrupo; items: DesgloseFormacion[] }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-lg border border-border-soft">
      <div className="flex items-center justify-between gap-2 border-b border-border-soft bg-navy/5 px-3 py-2">
        <div>
          <p className="text-[12px] font-semibold text-navy">{titulo}</p>
          <p className="text-[11px] text-text-secondary">{topeTxt}</p>
        </div>
        {sub && (
          <span className="shrink-0 text-[12px] tabular-nums text-text-secondary">
            <span className="font-semibold text-navy">{sub.reconocido}</span> / {sub.tope}
          </span>
        )}
      </div>
      <ul className="divide-y divide-border-soft">
        {items.map((it) => {
          const reducido = it.reconocido < it.potencial;
          return (
            <li key={it.id} className="flex items-start justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-[12px] text-text-primary">{it.label}</p>
                <p className="truncate text-[11px] text-text-secondary">
                  {it.institucion}
                  {it.fecha ? ` · ${fmtFecha(it.fecha)}` : ""}
                </p>
                {it.motivo && <p className="text-[11px] text-text-secondary">{MOTIVO_LABEL[it.motivo]}</p>}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                {reducido ? (
                  <>
                    <span className="text-[11px] text-text-secondary line-through">{it.potencial}</span>{" "}
                    <span className={`text-[13px] font-semibold ${it.reconocido === 0 ? "text-text-secondary" : "text-navy"}`}>{it.reconocido}</span>
                  </>
                ) : (
                  <span className="text-[13px] font-semibold text-navy">{it.reconocido}</span>
                )}
                <span className="ml-0.5 text-[11px] text-text-secondary"> pts</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PasoResumen({
  exp,
  set,
  criterios,
}: {
  exp: Expediente;
  set: SetFn;
  criterios: ConfigCategoriaEscalafon[];
}) {
  const { parametrosValoracion } = useStore();
  const [traza, setTraza] = useState(false);
  const [calc, setCalc] = useState(false);
  const r = resumenPuntaje(exp, criterios, parametrosValoracion);
  const fd = r.formacionDetalle;
  const d = exp.docente;
  const punto = exp.estado === "Completada" ? exp : puntoVigente(parametrosValoracion.valoresPunto);
  const factorDed = d.dedicacion === "Medio tiempo" ? 0.5 : 1;
  const estimativo = r.total * punto.valorPunto * factorDed;
  const filas = [
    { k: "Formación académica", v: r.formacion },
    { k: "Categoría docente", v: r.categoria },
    { k: "Experiencia calificada", v: r.experiencia.valor, tope: r.experiencia },
    { k: "Productividad académica", v: r.productividad.valor, tope: r.productividad },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden border-navy">
        <div className="flex flex-col gap-1 bg-navy px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-yellow">Resultado de categorización</p>
            <p className="mt-1 text-[14px] text-white/70">Categoría docente calculada</p>
            <p className="mt-1 text-[24px] font-bold leading-tight">{etiquetaCategoria(r.categoriaCalculada)}</p>
            <p className="text-[13px] text-white/80">{r.categoria} puntos asociados a la categoría</p>
          </div>
          <div className="mt-3 sm:mt-0 sm:text-right">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-yellow">Puntaje total</p>
            <p className="text-[28px] font-bold tabular-nums leading-tight">{r.total.toFixed(2)}</p>
            <p className="text-[12px] text-white/70">puntos</p>
          </div>
        </div>
        <p className="px-5 py-2.5 text-[12px] text-text-secondary">
          Al finalizar, el expediente queda guardado y podrá editarse posteriormente desde «Valoraciones completadas».
        </p>
      </Card>
      {(exp.historial ?? []).length > 0 && (
        <Card className="p-5">
          <h3 className="mb-2 flex items-center gap-2 text-[16px] font-semibold text-navy"><History className="size-4" /> Histórico de valoraciones</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="border-b border-border-soft text-left text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                  <th className="py-2">Valoración</th><th className="py-2">Categoría</th><th className="py-2 text-right">Formación</th><th className="py-2 text-right">Pts. categoría</th><th className="py-2 text-right">Experiencia</th><th className="py-2 text-right">Productividad</th><th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(exp.historial ?? []).map((h) => (
                  <tr key={h.numero} className="border-b border-border-soft">
                    <td className="py-2">Valoración {h.numero}<span className="block text-[11px] text-text-secondary">{h.baseRecalculada ? "Base recalculada" : h.fecha}</span></td>
                    <td className="py-2">{h.categoria}</td>
                    <td className="py-2 text-right tabular-nums">{h.formacion.toFixed(2)}</td>
                    <td className="py-2 text-right tabular-nums">{h.puntosCategoria.toFixed(2)}</td>
                    <td className="py-2 text-right tabular-nums">{h.experiencia.toFixed(2)}</td>
                    <td className="py-2 text-right tabular-nums">{h.productividad.toFixed(2)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{h.total.toFixed(2)}</td>
                  </tr>
                ))}
                <tr className="bg-navy/5 font-semibold text-navy">
                  <td className="py-2 pl-1">Valoración {exp.numeroValoracion ?? 2} (en curso)</td>
                  <td className="py-2">{etiquetaCategoria(r.categoriaCalculada)}</td>
                  <td className="py-2 text-right tabular-nums">{r.formacion.toFixed(2)}</td>
                  <td className="py-2 text-right tabular-nums">{r.categoria.toFixed(2)}</td>
                  <td className="py-2 text-right tabular-nums">{r.experiencia.valor.toFixed(2)}</td>
                  <td className="py-2 text-right tabular-nums">{r.productividad.valor.toFixed(2)}</td>
                  <td className="py-2 text-right tabular-nums">{r.total.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Card className="p-5">
        <h3 className="mb-3 text-[16px] font-semibold text-navy">Datos del docente</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[14px] md:grid-cols-3">
          {[
            ["Nombre", d.nombre],
            ["Identificación", d.identificacion],
            ["Facultad", d.facultad],
            ["Sede", d.sede || "—"],
            ["Programa académico de adscripción", programaPorId(d.programaId)?.nombre ?? "—"],
            ["Tipo de vinculación", "Docente de planta"],
            ["Dedicación", d.dedicacion || "—"],
            ["Categoría", etiquetaCategoria(r.categoriaCalculada)],
            ["Fecha de creación", fmtFecha(exp.creado)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[12px] text-text-secondary">{k}</dt>
              <dd className="font-medium text-text-primary">{v || "—"}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-border-soft px-5 py-4">
          <h3 className="text-[16px] font-semibold text-navy">Resumen de puntaje</h3>
          <p className="text-[12px] text-text-secondary">Cálculo preliminar · Reglas {exp.reglasVersion}</p>
        </div>
        <table className="w-full text-[14px]">
          <tbody>
            {filas.map((f) => (
              <tr key={f.k} className="border-b border-border-soft">
                <td className="px-5 py-3 text-text-primary">
                  {f.k}
                  {f.tope && f.tope.sinTope > f.tope.valor && (
                    <span className="ml-2 rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning">
                      Tope aplicado ({f.tope.tope})
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-right tabular-nums font-semibold text-navy">{f.v.toFixed(2)}</td>
              </tr>
            ))}
            <tr className="bg-navy/5">
              <td className="px-5 py-3 font-bold text-navy">Puntaje total</td>
              <td className="px-5 py-3 text-right text-[18px] font-bold tabular-nums text-navy">{r.total.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card className="overflow-hidden">
        <button onClick={() => setCalc((t) => !t)} className="flex w-full items-center justify-between px-5 py-3 text-left text-[14px] font-semibold text-navy">
          Cálculo aplicado · Formación académica
          <span className="text-[12px] font-normal text-text-secondary">{calc ? "Ocultar" : "Mostrar"}</span>
        </button>
        {calc && (
          <div className="border-t border-border-soft px-5 py-4 text-[13px]">
            {fd.desglose.length === 0 ? (
              <p className="text-text-secondary">Aún no se ha registrado formación académica.</p>
            ) : (
              <>
                <p className="mb-3 text-[12px] text-text-secondary">
                  Regla aplicada: <span className="font-semibold text-navy">{fd.reglaAplicada}</span>
                </p>

                {/* Listas compactas agrupadas por tipo */}
                <div className="flex flex-col gap-3">
                  {fd.pregrado.potencial > 0 && (
                    <FilaGrupo titulo="Pregrado" topeTxt="Máx. reconocido: 183 pts" items={fd.desglose.filter((d) => d.grupo === "pregrado")} />
                  )}
                  {GRUPO_INFO.filter((g) => fd.grupos[g.key].presente).map((g) => {
                    const grupoKey = g.key === "espNormales" ? "espNormal" : g.key === "maestrias" ? "maestria" : g.key === "clinicas" ? "clinica" : "doctorado";
                    return (
                      <FilaGrupo
                        key={g.key}
                        titulo={g.titulo}
                        topeTxt={g.topeTxt}
                        sub={fd.grupos[g.key]}
                        items={fd.desglose.filter((d) => d.grupo === grupoKey)}
                      />
                    );
                  })}
                </div>

                {/* Detalle del cálculo */}
                <dl className="mt-4 flex flex-col gap-1.5 border-t border-border-soft pt-3 text-[13px]">
                  <div className="flex justify-between">
                    <dt className="text-text-secondary">Pregrado reconocido (tope {fd.pregrado.tope})</dt>
                    <dd className="tabular-nums font-medium text-navy">{fd.pregrado.reconocido}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-text-secondary">Posgrados — suma potencial</dt>
                    <dd className="tabular-nums font-medium">{fd.posgradoBruto}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-text-secondary">Tope de la combinación</dt>
                    <dd className="tabular-nums font-medium">{fd.topeCombinacion}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-text-secondary">Tope global de posgrados</dt>
                    <dd className="tabular-nums font-medium">{fd.topeGlobal}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-text-secondary">Posgrados reconocidos</dt>
                    <dd className="tabular-nums font-semibold text-navy">{fd.posgradoReconocido}</dd>
                  </div>
                  {fd.posgradoBruto > fd.posgradoReconocido && (
                    <p className="mt-1 rounded-md bg-warning-bg px-3 py-2 text-[12px] text-warning">
                      El sistema calculó {fd.posgradoBruto} puntos potenciales en posgrados, pero reconoce {fd.posgradoReconocido} por aplicación de los topes.
                    </p>
                  )}
                  <div className="mt-1 flex justify-between border-t border-border-soft pt-2">
                    <dt className="font-semibold text-navy">Total Formación académica</dt>
                    <dd className="tabular-nums text-[15px] font-bold text-navy">{fd.total}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="mb-3 text-[16px] font-semibold text-navy">Estimativo salarial</h3>
        {punto.valorPunto > 0 ? (
          <div className="flex flex-col gap-2 text-[14px]">
            <div className="flex justify-between">
              <span className="text-text-secondary">Valor del punto {punto.vigenciaPunto && `· Vigencia ${punto.vigenciaPunto}`}</span>
              <span className="tabular-nums font-medium">{COP(punto.valorPunto)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Proporcionalidad de dedicación</span>
              <span className="tabular-nums font-medium">×{factorDed}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-border-soft pt-2">
              <span className="font-semibold text-navy">Estimativo preliminar</span>
              <span className="tabular-nums text-[16px] font-bold text-navy">{COP(estimativo)}</span>
            </div>
            <p className="mt-2 text-[12px] text-text-secondary">
              Este estimativo es informativo y no constituye un acto administrativo.
            </p>
          </div>
        ) : (
          <InlineAlert tone="warning">Falta configurar el valor del punto de {punto.vigenciaPunto} en Parámetros de valoración. El puntaje se calcula con normalidad.</InlineAlert>
        )}
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <h3 className="text-[16px] font-semibold text-navy">Observaciones</h3>
        <Field label="Observación para el profesor (opcional)" hint="Se incluye en «Valoración para el profesor» y en el expediente para Talento Humano.">
          <Textarea value={exp.observacionProfesor ?? ""} onChange={(e) => set((x) => ({ ...x, observacionProfesor: e.target.value }))} placeholder="Ej. Se recomienda aportar el certificado laboral con intensidad horaria." />
        </Field>
        <Field label="Observación interna para Talento Humano (opcional)" hint="Solo se incluye en el expediente para Talento Humano; no aparece en el documento del profesor.">
          <Textarea value={exp.comentario} onChange={(e) => set((x) => ({ ...x, comentario: e.target.value }))} placeholder="Observaciones internas del expediente." />
        </Field>
      </Card>

      <Card className="overflow-hidden">
        <button onClick={() => setTraza((t) => !t)} className="flex w-full items-center justify-between px-5 py-3 text-left text-[14px] font-semibold text-navy">
          Trazabilidad
          <span className="text-[12px] font-normal text-text-secondary">{traza ? "Ocultar" : "Mostrar"}</span>
        </button>
        {traza && (
          <div className="border-t border-border-soft px-5 py-3 text-[13px] text-text-secondary">
            {exp.bitacora.length === 0 ? (
              <p>Sin movimientos registrados aún.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {exp.bitacora.map((b, i) => (
                  <li key={i} className="flex flex-wrap gap-x-2">
                    <span className="tabular-nums">{b.fecha}</span>·<span>{b.usuario}</span>·
                    <span className="text-text-primary">{b.accion}</span>·<span>{b.elemento}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

// =====================================================================
// Wizard shell
// =====================================================================

export function Wizard({ inicial, onSalir, onVerValoraciones }: { inicial: Expediente; onSalir: () => void; onVerValoraciones?: () => void }) {
  const { guardar, usuario, criteriosEscalafon, parametrosValoracion } = useStore();
  const [exp, setExp] = useState<Expediente>(inicial);
  const [paso, setPaso] = useState(() => Math.max(...(inicial.pasosCompletados ?? [0]), 0));

  const [toast, setToast] = useState<string | null>(null);
  const cerrarToast = useCallback(() => setToast(null), []);
  const segunda = enSegundaValoracion(exp);
  const guardandoRef = useRef(false);

  // Helper: append a bitácora entry with user identity (y confirma visualmente)
  const bit: BitFn = (accion, elemento, detalle) => {
    if (elemento !== "Datos básicos") setToast(`${accion}.`);
    const entry: BitacoraEntry = {
      usuario: usuario.nombre,
      rol: usuario.rol,
      fecha: nowStr(),
      accion,
      elemento,
      detalle,
    };
    setExp((prev) => ({ ...prev, bitacora: [...prev.bitacora, entry] }));
  };
  const [maxPaso, setMaxPaso] = useState(() => {
    if (enSegundaValoracion(inicial)) return PASOS.length - 1;
    if (inicial.pasosCompletados?.length) return Math.max(...inicial.pasosCompletados);
    if (inicial.productividad.length) return 4;
    if (inicial.experiencia.length) return 3;
    if (inicial.formacion.length) return 2;
    if (inicial.docente.nombre) return 1;
    return 0;
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [faltantes, setFaltantes] = useState<string[]>([]);
  const [exito, setExito] = useState<null | Expediente>(null);
  const [estadoGuardado, setEstadoGuardado] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Formulario diligenciado pero no añadido (Formación, Experiencia o Productividad).
  const [formPendiente, setFormPendiente] = useState(false);
  const [destinoPendiente, setDestinoPendiente] = useState<number | "salir" | null>(null);

  const set = (fn: (e: Expediente) => Expediente) => setExp(fn);

  const validarPaso1 = () => {
    const e: Record<string, string> = {};
    const d = exp.docente;
    if (!d.nombre.trim()) e.nombre = "Ingrese el nombre del docente.";
    if (!d.identificacion.trim()) e.identificacion = "Ingrese la identificación.";
    if (!d.facultad) e.facultad = "Seleccione la facultad.";
    if (!d.sede) e.sede = "Seleccione la sede.";
    if (!d.dedicacion || d.dedicacion === "Horas semanales") e.dedicacion = "Seleccione la dedicación.";
    setErrores(e);
    return Object.keys(e).length === 0;
  };

  // Manejo unificado de errores de guardado. En conflicto de concurrencia
  // (409), re-sincroniza el formulario con la versión del servidor para no
  // reintentar a ciegas.
  const manejarErrorGuardado = (error: unknown, fallback: string) => {
    const conflicto = error as Error & { status?: number; expediente?: Expediente };
    if (conflicto?.status === 409 && conflicto.expediente) {
      setExp(conflicto.expediente);
      setEstadoGuardado("error");
      setErrorGuardado(
        "El expediente se actualizó en otra pestaña. Se cargó la versión más reciente; revisa los cambios y vuelve a guardar.",
      );
      return;
    }
    setEstadoGuardado("error");
    setErrorGuardado(error instanceof Error ? error.message : fallback);
  };

  const guardarBorrador = async (
    expOverride?: Expediente,
    opciones?: { silencioso?: boolean; mantenerEstado?: boolean },
  ) => {
    if (guardandoRef.current) return;
    const base = expOverride ?? exp;
    if (!base.id && !base.docente.nombre.trim()) return;
    const entry: BitacoraEntry = {
      usuario: usuario.nombre,
      rol: usuario.rol,
      fecha: nowStr(),
      accion: opciones?.silencioso ? "Guardado automático de borrador" : "Guardado de borrador",
      elemento: `Paso ${paso + 1}`,
      detalle: `Paso actual: ${PASOS[paso]}`,
    };
    const next: Expediente = {
      ...base,
      ...(!opciones?.mantenerEstado ? puntoVigente(parametrosValoracion.valoresPunto) : {}),
      estado: opciones?.mantenerEstado ? base.estado : ("En proceso" as const),
      pasosCompletados: Array.from(new Set([...(base.pasosCompletados ?? []), paso])).sort(),
      bitacora: opciones?.silencioso ? base.bitacora : [...base.bitacora, entry],
    };
    setExp(next);
    guardandoRef.current = true;
    setGuardando(true);
    setEstadoGuardado("saving");
    setErrorGuardado(null);
    try {
      const saved = await guardar(next);
      setExp((prev) => ({
        ...prev,
        id: saved.id,
        version: saved.version,
        valorPunto: saved.valorPunto,
        vigenciaPunto: saved.vigenciaPunto,
        bitacora: saved.bitacora,
      }));
      setEstadoGuardado("saved");
      window.setTimeout(() => setEstadoGuardado("idle"), 2500);
    } catch (error) {
      manejarErrorGuardado(error, "No fue posible guardar el borrador.");
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  const irAPaso = (destino: number, registrarCreacion = false) => {
    let bitacora = exp.bitacora;
    if (registrarCreacion && bitacora.length === 0) {
      bitacora = [
        {
          usuario: usuario.nombre,
          rol: usuario.rol,
          fecha: nowStr(),
          accion: "Creación de expediente",
          elemento: "Datos básicos",
          detalle: `Docente: ${exp.docente.nombre} · Sede: ${exp.docente.sede} · Dedicación: ${exp.docente.dedicacion}`,
        },
      ];
    }
    const nextExp: Expediente = {
      ...exp,
      bitacora,
      pasosCompletados: Array.from(new Set([...(exp.pasosCompletados ?? []), paso, destino])).sort(),
    };
    setExp(nextExp);
    setPaso(destino);
    setMaxPaso((m) => Math.max(m, destino));
    window.scrollTo({ top: 0, behavior: "smooth" });
    void guardarBorrador(nextExp, {
      silencioso: true,
      mantenerEstado: nextExp.estado === "Completada",
    });
  };

  const siguiente = () => {
    if (paso === 0 && !validarPaso1()) return;
    if (paso >= 1 && paso <= 3 && formPendiente) {
      setDestinoPendiente(paso + 1);
      return;
    }
    const next = Math.min(paso + 1, 4);
    irAPaso(next, paso === 0);
  };

  const intentarFinalizar = () => {
    const fx: string[] = [];
    if (!exp.docente.nombre) fx.push("Complete los datos básicos del docente.");
    if (!exp.docente.sede) fx.push("Seleccione la sede del docente.");
    const vigentes = expedienteVigente(exp);
    const paresPend = vigentes.productividad.filter((p) => p.requierePares && p.conceptoPares !== "Registrado");
    if (paresPend.length) fx.push(`${paresPend.length} producto(s) pendiente(s) de concepto de pares.`);
    const convalPend = vigentes.formacion.filter(pendienteConvalidacion);
    if (convalPend.length)
      fx.push(`${convalPend.length} título(s) internacional(es) pendiente(s) de convalidación en Colombia.`);
    const prodSinPais = vigentes.productividad.filter((p) => p.ambito === "Internacional" && !p.pais);
    if (prodSinPais.length)
      fx.push(`${prodSinPais.length} producto(s) internacional(es) sin país indicado.`);
    const sinMat = pregradosSinMatricula(exp);
    if (sinMat.length)
      fx.push(`Registra la fecha de matrícula profesional del pregrado de Ingeniería: ${sinMat.map((f) => f.titulo).join(", ")}.`);
    setFaltantes(fx);
    setConfirm(true);
  };

  const finalizar = async () => {
    if (guardandoRef.current) return;
    const r2 = resumenPuntaje(exp, criteriosEscalafon, parametrosValoracion);
    const fechaCierre = nowStr();
    const fechaCorte = hoyLocalISO();
    const cierreId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `cierre-${exp.id}-${exp.numeroValoracion ?? 1}-${Date.now()}`;
    const snapshot = snapshotValoracion(
      exp,
      usuario.nombre,
      criteriosEscalafon,
      parametrosValoracion,
      cierreId,
      fechaCierre,
      fechaCorte,
    );
    const entry: BitacoraEntry = {
      usuario: usuario.nombre,
      rol: usuario.rol,
      fecha: nowStr(),
      accion: segunda ? `Finalización de la valoración ${exp.numeroValoracion}` : "Finalización de valoración",
      elemento: "Expediente",
      detalle: `Puntaje total: ${r2.total.toFixed(2)} pts · Formación: ${r2.formacion} · Categoría: ${etiquetaCategoria(r2.categoriaCalculada)} (${r2.categoria} pts) · Experiencia: ${r2.experiencia.valor} · Productividad: ${r2.productividad.valor}`,
      cierreId,
    };
    const cerrado: Expediente = {
      ...exp,
      ...puntoVigente(parametrosValoracion.valoresPunto),
      categoria: r2.categoriaCalculada,
      estado: "Completada",
      bitacora: [...exp.bitacora, entry],
      historial: [
        ...(exp.historial ?? []).filter((h) => h.numero !== snapshot.numero),
        snapshot,
      ],
      cierreId,
      fechaCierre,
      fechaCorte,
      parametrosConfigVersion: parametrosValoracion.version,
    };
    guardandoRef.current = true;
    setGuardando(true);
    setEstadoGuardado("saving");
    setErrorGuardado(null);
    try {
      const saved = await guardar(cerrado);
      setExp(saved);
      setConfirm(false);
      setEstadoGuardado("saved");
      setExito(saved);
    } catch (error) {
      manejarErrorGuardado(error, "No fue posible finalizar la valoración.");
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  if (exito) {
    return <Exito exp={exito} onInicio={onSalir} onExportar={onVerValoraciones ?? onSalir} />;
  }

  const r = resumenPuntaje(exp, criteriosEscalafon, parametrosValoracion);
  const anterior = exp.historial?.find((h) => h.numero === (exp.numeroValoracion ?? 1) - 1);
  const diferencia = anterior ? Number((r.total - anterior.total).toFixed(2)) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div data-wizard-progress className="sticky top-16 z-[25] -my-2 bg-bg py-2">
        <Card className="px-3 py-3 sm:px-5 md:px-8">
          <Stepper
            paso={paso}
            maxPaso={maxPaso}
            onGoto={(i) => {
              if (i <= maxPaso && i !== paso) {
                if (formPendiente) {
                  setDestinoPendiente(i);
                  return;
                }
                irAPaso(i);
              }
            }}
          />
        </Card>
      </div>

      <div>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-text-secondary">
          Valoración para ingreso docente · Paso {paso + 1} de 5 · {exp.id || "Nuevo expediente"}
        </p>
        <h2 className="text-[22px] font-bold text-navy">{PASOS[paso]}</h2>
      </div>

      {segunda && (
        <Card className="flex flex-col gap-2 border-blue-700/30 bg-blue-50/50 px-5 py-4">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-blue-900">
            <History className="size-4" /> {exp.numeroValoracion === 2 ? "Segunda valoración" : `Valoración ${exp.numeroValoracion}`} en curso
          </p>
          {anterior && !anterior.camposAusentes?.includes("total") && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums text-navy" aria-live="polite">
              <span>{anterior.baseRecalculada ? "Base recalculada" : `Valoración ${anterior.numero}`} <strong>{anterior.total.toFixed(2)} pts</strong></span>
              <span>Actual <strong>{r.total.toFixed(2)} pts</strong></span>
              <span>Diferencia <strong>{diferencia > 0 ? "+" : ""}{diferencia.toFixed(2)} pts</strong></span>
            </div>
          )}
          <p className="text-[13px] text-text-secondary">
            Puedes ir directamente a cualquier paso para actualizar o añadir registros. Solo los registros vigentes suman puntos. La valoración anterior se conserva en el histórico.
          </p>
          <LeyendaEnvios />
        </Card>
      )}

      {/* Panel de puntaje en tiempo real */}
      <PanelPuntaje exp={exp} criterios={criteriosEscalafon} parametros={parametrosValoracion} />

      {paso === 0 && <PasoDatos exp={exp} set={set} errores={errores} />}
      {paso === 1 && <PasoFormacion exp={exp} set={set} bit={bit} onPendingChange={setFormPendiente} />}
      {paso === 2 && <PasoExperiencia exp={exp} set={set} bit={bit} onPendingChange={setFormPendiente} criterios={criteriosEscalafon} />}
      {paso === 3 && <PasoProductividad exp={exp} set={set} bit={bit} onPendingChange={setFormPendiente} criterios={criteriosEscalafon} />}
      {paso === 4 && <PasoResumen exp={exp} set={set} criterios={criteriosEscalafon} />}

      {/* Barra de acciones */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-border-soft bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        {/* Izquierda: Inicio + Anterior */}
        <div className="flex items-center gap-2">
          <Button
            variant="tertiary"
            className="gap-1.5"
            onClick={() => formPendiente ? setDestinoPendiente("salir") : onSalir()}
            title="Regresar al inicio"
          >
            <Home className="size-4" />
            <span className="hidden sm:inline">Inicio</span>
          </Button>
          {paso > 0 && (
            <Button
              variant="tertiary"
              onClick={() => {
                const anterior = Math.max(0, paso - 1);
                if (formPendiente) {
                  setDestinoPendiente(anterior);
                  return;
                }
                irAPaso(anterior);
              }}
            >
              <ChevronLeft className="size-4" /> Anterior
            </Button>
          )}
        </div>

        {/* Derecha: borrador + avanzar */}
        <div className="flex items-center gap-3">
          {estadoGuardado === "saving" && (
            <span className="text-[13px] font-medium text-text-secondary">Guardando…</span>
          )}
          {estadoGuardado === "saved" && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-success">
              <CheckCircle2 className="size-4" /> Guardado
            </span>
          )}
          <Button variant="outline" disabled={guardando} onClick={() => void guardarBorrador()}>Guardar borrador</Button>
          {paso < 4 ? (
            <Button onClick={siguiente}>Siguiente <ChevronRight className="size-4" /></Button>
          ) : (
            <Button disabled={guardando} onClick={intentarFinalizar}>Finalizar valoración</Button>
          )}
        </div>
        {estadoGuardado === "error" && errorGuardado && (
          <InlineAlert tone="error">
            {errorGuardado} Los datos escritos siguen en el formulario; puedes reintentar el guardado.
          </InlineAlert>
        )}
      </div>

      {/* Modal de confirmación */}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Finalizar valoración"
        footer={
          faltantes.length === 0 ? (
            <>
              <Button variant="tertiary" onClick={() => setConfirm(false)}>Cancelar</Button>
              <Button disabled={guardando} onClick={finalizar}>Finalizar valoración</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setConfirm(false)}>Entendido</Button>
          )
        }
      >
        {faltantes.length === 0 ? (
          <div className="flex flex-col gap-3 text-[14px] text-text-primary">
            <p>
              Se guardará el expediente <b>{exp.id}</b> con un puntaje total de <b>{r.total.toFixed(2)} puntos</b>.
            </p>
            <p className="text-[13px] text-text-secondary">
              El expediente quedará guardado y podrá editarse posteriormente desde «Valoraciones completadas». Se conservará la versión de reglas {exp.reglasVersion} utilizada en el cálculo.
            </p>
            {r.experiencia.detalle.some((d) => d.simultanea) && (
              <InlineAlert tone="info">
                {CRITERIO_SIMULTANEIDAD}
              </InlineAlert>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <InlineAlert tone="warning">No es posible finalizar. Corrija lo siguiente antes de cerrar el expediente:</InlineAlert>
            <ul className="list-disc pl-5 text-[14px] text-text-primary">
              {faltantes.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        )}
      </Modal>
      <Modal
        open={destinoPendiente !== null}
        onClose={() => setDestinoPendiente(null)}
        title="Registro sin añadir"
        footer={
          <>
            <Button variant="tertiary" onClick={() => setDestinoPendiente(null)}>Volver al formulario</Button>
            <Button
              variant="secondary"
              onClick={() => {
                const destino = destinoPendiente;
                setFormPendiente(false);
                setDestinoPendiente(null);
                if (destino === "salir") onSalir();
                else if (typeof destino === "number") {
                  irAPaso(destino, paso === 0);
                }
              }}
            >
              Continuar sin añadir
            </Button>
          </>
        }
      >
        <InlineAlert tone="warning">
          Hay información diligenciada que aún no se ha añadido al expediente. Selecciona «Añadir registro» para conservarla o continúa sin añadirla.
        </InlineAlert>
      </Modal>
      <Toast message={toast} onClose={cerrarToast} />
    </div>
  );
}
