import { useState, type FormEvent } from "react";
import { Lock, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import {
  Button,
  Card,
  Field,
  InlineAlert,
  Input,
  PasswordInput,
  Select,
  Tabs,
  Textarea,
} from "../components/ui";
import { useStore } from "../lib/store";
import { cambiarContrasena } from "../lib/auth";
import {
  CATEGORIAS,
  COP,
  vigenciaActual,
  type Categoria,
} from "../lib/rules";
import {
  DEFAULT_CRITERIOS_ESCALAFON,
  TIPOS_CONDICION_LABELS,
  type ConfigCategoriaEscalafon,
  type CriterioEscalafonItem,
  type TipoCondicion,
} from "../lib/escalafon";

const BASE_TABS = ["Perfil", "Seguridad", "Parámetros de valoración"];
const MIN_LONGITUD = 12;

export function Configuracion({ tabInicial = "Perfil" }: { tabInicial?: string }) {
  const { usuario, criteriosEscalafon, guardarCriteriosEscalafon } = useStore();
  const esAdmin = usuario.rol === "Administrador";
  const tabs = esAdmin
    ? [...BASE_TABS, "Criterios de escalafón", "Migración de históricos"]
    : BASE_TABS;
  const [tab, setTab] = useState(
    tabs.includes(tabInicial) ? tabInicial : "Perfil",
  );

  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden">
        <div className="px-5 pt-2">
          <Tabs tabs={tabs} active={tab} onChange={setTab} />
        </div>
        <div className="p-5 md:p-6">
          {tab === "Perfil" && <Perfil usuario={usuario} />}
          {tab === "Seguridad" && <Seguridad />}
          {tab === "Parámetros de valoración" && (
            <div className="flex flex-col gap-6">
              <ValorPunto />
              <Parametros />
            </div>
          )}
          {tab === "Criterios de escalafón" && esAdmin && (
            <CriteriosEscalafonAdmin
              key={JSON.stringify(criteriosEscalafon)}
              inicial={criteriosEscalafon}
              onGuardar={guardarCriteriosEscalafon}
            />
          )}
          {tab === "Migración de históricos" && esAdmin && <MigracionHistoricos />}
        </div>
      </Card>
    </div>
  );
}

function Perfil({ usuario }: { usuario: ReturnType<typeof useStore>["usuario"] }) {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <InlineAlert tone="info">
        Los datos de la cuenta (correo, dependencia y rol) son administrados por el
        administrador del sistema y no se modifican desde esta pantalla.
      </InlineAlert>
      <Field label="Nombre">
        <Input value={usuario.nombre} readOnly disabled />
      </Field>
      <Field label="Correo institucional">
        <Input value={usuario.correo} type="email" readOnly disabled />
      </Field>
      <Field label="Dependencia">
        <Input value={usuario.dependencia} readOnly disabled />
      </Field>
      <Field label="Rol">
        <Input value={usuario.rol} readOnly disabled />
      </Field>
    </div>
  );
}

function Seguridad() {
  const [f, setF] = useState({ actual: "", nueva: "", confirmar: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.actual) errs.actual = "Ingrese la contraseña actual.";
    if (!f.nueva) errs.nueva = "Ingrese la nueva contraseña.";
    else if (f.nueva.length < MIN_LONGITUD)
      errs.nueva = `La contraseña debe tener al menos ${MIN_LONGITUD} caracteres.`;
    if (!f.confirmar) errs.confirmar = "Confirme la nueva contraseña.";
    else if (f.confirmar !== f.nueva) errs.confirmar = "Las contraseñas no coinciden.";
    setErr(errs);
    setErrorGeneral("");
    if (Object.keys(errs).length > 0) return;

    setCargando(true);
    try {
      await cambiarContrasena(f.actual, f.nueva);
      setOk(true);
      setF({ actual: "", nueva: "", confirmar: "" });
      setTimeout(() => setOk(false), 3000);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "No fue posible cambiar la contraseña.";
      // El mensaje genérico de Better Auth ante contraseña actual incorrecta.
      setErrorGeneral(
        /contraseña|password|invalid|incorrect/i.test(msg)
          ? "La contraseña actual no es correcta."
          : msg,
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <form className="flex max-w-xl flex-col gap-4" onSubmit={submit}>
      <Field label="Contraseña actual" required error={err.actual}>
        <PasswordInput
          value={f.actual}
          error={!!err.actual}
          autoComplete="current-password"
          onChange={(e) => setF({ ...f, actual: e.target.value })}
        />
      </Field>
      <Field
        label="Nueva contraseña"
        required
        error={err.nueva}
        hint={`Mínimo ${MIN_LONGITUD} caracteres.`}
      >
        <PasswordInput
          value={f.nueva}
          error={!!err.nueva}
          autoComplete="new-password"
          onChange={(e) => setF({ ...f, nueva: e.target.value })}
        />
      </Field>
      <Field label="Confirmar nueva contraseña" required error={err.confirmar}>
        <PasswordInput
          value={f.confirmar}
          error={!!err.confirmar}
          autoComplete="new-password"
          onChange={(e) => setF({ ...f, confirmar: e.target.value })}
        />
      </Field>
      {errorGeneral && <InlineAlert tone="error">{errorGeneral}</InlineAlert>}
      {ok && (
        <InlineAlert tone="success">
          Contraseña actualizada. Las demás sesiones fueron cerradas por seguridad.
        </InlineAlert>
      )}
      <div>
        <Button type="submit" variant="secondary" loading={cargando}>
          {cargando ? "Cambiando..." : "Cambiar contraseña"}
        </Button>
      </div>
    </form>
  );
}

function ValorPunto() {
  const { usuario, parametrosValoracion, guardarParametrosValoracion } = useStore();
  const esAdmin = usuario.rol === "Administrador";
  const actual = vigenciaActual();
  const valores = parametrosValoracion.valoresPunto;
  const [anio, setAnio] = useState(actual);
  const [edicion, setEdicion] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const valor = edicion ?? String(valores[anio] ?? "");

  const cambiarAnio = (nuevo: string) => {
    setAnio(nuevo);
    setEdicion(null);
    setMensaje("");
    setError("");
  };
  const guardar = async (event: FormEvent) => {
    event.preventDefault();
    if (!esAdmin || guardando) return;
    setGuardando(true);
    setMensaje("");
    setError("");
    try {
      await guardarParametrosValoracion({
        ...parametrosValoracion,
        valoresPunto: { ...valores, [anio]: Number(valor) },
      });
      setEdicion(null);
      setMensaje(`Valor del punto para ${anio} guardado en ${COP(Number(valor))}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible guardar el valor del punto.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border-soft p-4" aria-labelledby="titulo-punto">
      <h3 id="titulo-punto" className="text-[16px] font-semibold text-navy">Valor del punto salarial</h3>
      <p className="text-[13px] text-text-secondary">
        Las valoraciones en curso usan el valor de {actual}. Cada cierre conserva el valor aplicado en su momento.
      </p>
      {!valores[actual] && <InlineAlert tone="warning">Falta configurar el valor de {actual} para calcular el estimativo salarial.</InlineAlert>}
      <div className="flex flex-wrap gap-2">
        {Object.keys(valores).sort().reverse().map((year) => {
          const texto = <>{year} · <strong>{COP(valores[year])}</strong>{year === actual && " · Vigente"}</>;
          return esAdmin ? (
            <Button key={year} type="button" size="sm" variant={year === anio ? "secondary" : "outline"}
              disabled={guardando} aria-pressed={year === anio} onClick={() => cambiarAnio(year)}>
              {texto}
            </Button>
          ) : <span key={year} className="rounded-md bg-bg px-3 py-2 text-sm text-navy">{texto}</span>;
        })}
      </div>
      {esAdmin && (
        <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
          <div className="w-32">
            <Field label="Vigencia">
              <Input type="number" min={1000} max={9999} required value={anio} disabled={guardando}
                onChange={(e) => cambiarAnio(e.target.value)} />
            </Field>
          </div>
          <Field label="Valor del punto (COP)">
            <Input type="text" inputMode="numeric" pattern="[1-9][0-9]*" title="Pesos enteros mayores que cero"
              required value={valor} disabled={guardando} placeholder="Pesos colombianos"
              onChange={(e) => {
                const texto = e.target.value.trim();
                setEdicion(/^\d{1,3}(\.\d{3})+$/.test(texto) ? texto.replaceAll(".", "") : texto);
                setMensaje("");
                setError("");
              }} />
          </Field>
          <Button type="submit" variant="secondary" loading={guardando} disabled={Number(valor) === valores[anio]}>
            <Save className="size-4" /> Guardar valor del punto
          </Button>
        </form>
      )}
      {esAdmin && <p className="text-xs text-text-secondary">Para registrar otra vigencia, escribe el año y su valor en pesos enteros.</p>}
      {mensaje && <InlineAlert tone="success">{mensaje}</InlineAlert>}
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
    </section>
  );
}

function Parametros() {
  const { usuario, parametrosValoracion, guardarParametrosValoracion } = useStore();
  const esAdmin = usuario.rol === "Administrador";
  const [cambios, setCambios] = useState<Record<string, number>>({});
  const valores = { ...parametrosValoracion, ...cambios };
  const [guardando, setGuardando] = useState(false);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState("");

  const filas = [
    { key: "tituloPregrado" as const, a: "Título de pregrado", v: valores.tituloPregrado },
    { key: "maxPosgrados" as const, a: "Máximo posgrados", v: valores.maxPosgrados },
    { key: "categoriaAuxiliar" as const, a: "Categoría · Profesor Auxiliar", v: valores.categoriaAuxiliar },
    { key: "categoriaAsistente" as const, a: "Categoría · Profesor Asistente", v: valores.categoriaAsistente },
    { key: "categoriaAsociado" as const, a: "Categoría · Profesor Asociado", v: valores.categoriaAsociado },
    { key: "categoriaTitular" as const, a: "Categoría · Profesor Titular", v: valores.categoriaTitular },
    { key: "topeProductividadTitular" as const, a: "Tope productividad · Titular", v: valores.topeProductividadTitular },
  ];

  const guardar = async (event: FormEvent) => {
    event.preventDefault();
    if (!esAdmin) return;
    setGuardando(true);
    setError("");
    setOk(false);
    try {
      await guardarParametrosValoracion(valores);
      setCambios({});
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible guardar los parámetros.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={guardar}>
      <InlineAlert tone="info">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="size-3.5" /> {esAdmin
            ? "Los cambios aplican a nuevas valoraciones. Los cierres ya guardados no se recalculan."
            : "Los parámetros de valoración son de consulta."}
        </span>
      </InlineAlert>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {ok && <InlineAlert tone="success">Parámetros guardados. La configuración actual aplica a nuevas valoraciones.</InlineAlert>}
      <div className="overflow-x-auto rounded-[8px] border border-border-soft">
        <table className="w-full min-w-[520px] text-[14px]">
          <thead>
            <tr className="border-b border-border-soft bg-bg/60 text-left text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
              <th className="px-4 py-3">Apartado / parámetro</th>
              <th className="px-4 py-3 text-right">Valor en puntos</th>
              <th className="px-4 py-3">Vigencia</th>
              <th className="px-4 py-3">Versión</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.a} className="border-b border-border-soft last:border-0">
                <td className="px-4 py-3 text-text-primary">{f.a}</td>
                <td className="px-4 py-3 text-right tabular-nums font-semibold text-navy">
                  {esAdmin ? (
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={f.v}
                      onChange={(event) => setCambios((prev) => ({
                        ...prev,
                        [f.key]: Number(event.target.value),
                      }))}
                    />
                  ) : f.v}
                </td>
                <td className="px-4 py-3 text-text-secondary">{valores.vigencia}</td>
                <td className="px-4 py-3 tabular-nums text-text-secondary">{valores.version}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {esAdmin && (
        <div>
          <Button type="submit" variant="secondary" loading={guardando}>
            <Save className="size-4" /> Guardar parámetros
          </Button>
        </div>
      )}
    </form>
  );
}

const TIPOS_NUMERICOS = new Set<TipoCondicion>([
  "docencia_auxiliar",
  "profesional_certificada",
  "investigacion_tc",
  "docencia_superior",
  "investigacion_tc_mt",
  "docencia_militar_tc",
  "docencia_militar",
  "exp_docencia_direccion",
  "exp_profesional",
  "exp_investigacion",
  "exp_total",
  "productividad_min",
]);

function MigracionHistoricos() {
  const [cargando, setCargando] = useState(false);
  const [datos, setDatos] = useState<{
    resumen: { completar: number; corregir: number; revisar: number; sinCambios: number };
    resultados: { expedienteId: string; numero: number; accion: string; motivo: string }[];
  } | null>(null);
  const [error, setError] = useState("");

  const cargar = async () => {
    setCargando(true);
    setError("");
    try {
      const response = await fetch("/api/migracion-historicos", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No fue posible generar la vista previa.");
      setDatos(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible generar la vista previa.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <InlineAlert tone="info">
        La vista previa solo lee fuentes disponibles. No reconstruye puntajes ni escribe en la base institucional.
      </InlineAlert>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      <div>
        <Button type="button" variant="secondary" loading={cargando} onClick={() => void cargar()}>
          Revisar históricos
        </Button>
      </div>
      {datos && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["Completar", datos.resumen.completar],
              ["Corregir", datos.resumen.corregir],
              ["Revisar", datos.resumen.revisar],
              ["Sin cambios", datos.resumen.sinCambios],
            ].map(([label, value]) => (
              <Card key={String(label)} className="p-4">
                <div className="text-[12px] text-text-secondary">{label}</div>
                <div className="text-[22px] font-bold text-navy">{value}</div>
              </Card>
            ))}
          </div>
          <div className="overflow-x-auto rounded-[8px] border border-border-soft">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border-soft bg-bg/60 text-left">
                  <th className="px-3 py-2">Expediente</th>
                  <th className="px-3 py-2">Valoración</th>
                  <th className="px-3 py-2">Acción</th>
                  <th className="px-3 py-2">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {datos.resultados.map((r) => (
                  <tr key={`${r.expedienteId}-${r.numero}`} className="border-b border-border-soft last:border-0">
                    <td className="px-3 py-2 tabular-nums">{r.expedienteId}</td>
                    <td className="px-3 py-2">{r.numero}</td>
                    <td className="px-3 py-2">{r.accion}</td>
                    <td className="px-3 py-2 text-text-secondary">{r.motivo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function CriteriosEscalafonAdmin({
  inicial,
  onGuardar,
}: {
  inicial: ConfigCategoriaEscalafon[];
  onGuardar: (criterios: ConfigCategoriaEscalafon[]) => Promise<ConfigCategoriaEscalafon[]>;
}) {
  const [configs, setConfigs] = useState<ConfigCategoriaEscalafon[]>(() =>
    structuredClone(inicial),
  );
  const [catActiva, setCatActiva] = useState<Categoria>("Profesor Auxiliar");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  const actual = configs.find((c) => c.categoria === catActiva) ?? configs[0];

  const mutarActual = (fn: (cfg: ConfigCategoriaEscalafon) => ConfigCategoriaEscalafon) => {
    setConfigs((prev) =>
      prev.map((c) => (c.categoria === actual.categoria ? fn(c) : c)),
    );
    setOk(false);
    setError("");
  };

  const actualizarCriterio = (id: string, patch: Partial<CriterioEscalafonItem>) => {
    mutarActual((cfg) => ({
      ...cfg,
      criterios: cfg.criterios.map((cr) => (cr.id === id ? { ...cr, ...patch } : cr)),
    }));
  };

  const eliminarCriterio = (id: string) => {
    mutarActual((cfg) => ({
      ...cfg,
      criterios: cfg.criterios.filter((cr) => cr.id !== id),
    }));
  };

  const agregarCriterio = () => {
    const id = `crit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nuevo: CriterioEscalafonItem = {
      id,
      descripcion: "Nuevo criterio de evaluación",
      tipo: "exp_total",
      minimo: 1,
      activo: true,
    };
    mutarActual((cfg) => ({ ...cfg, criterios: [...cfg.criterios, nuevo] }));
  };

  const guardar = async () => {
    setGuardando(true);
    setError("");
    setOk(false);
    try {
      const saved = await onGuardar(configs);
      setConfigs(structuredClone(saved));
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible guardar los criterios.");
    } finally {
      setGuardando(false);
    }
  };

  const restablecer = () => {
    setConfigs(structuredClone(DEFAULT_CRITERIOS_ESCALAFON));
    setOk(false);
    setError("");
  };

  return (
    <div className="flex flex-col gap-5">
      <InlineAlert tone="info">
        Configura los criterios evaluados automáticamente en la lista de chequeo del Paso 3 (Experiencia calificada). Los cambios aplican en tiempo real a todas las valoraciones.
      </InlineAlert>

      <div className="flex flex-wrap gap-2">
        {CATEGORIAS.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatActiva(cat)}
            className={`rounded-[8px] border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
              actual.categoria === cat
                ? "border-navy bg-navy text-white"
                : "border-border-soft bg-surface text-navy hover:bg-navy/5"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {actual && (
        <div className="flex flex-col gap-4 rounded-[10px] border border-border-soft p-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Artículo / referencia normativa" required>
              <Input
                value={actual.articulo}
                onChange={(e) => mutarActual((c) => ({ ...c, articulo: e.target.value }))}
              />
            </Field>
            <Field label="Descripción de la categoría">
              <Input
                value={actual.descripcion}
                onChange={(e) => mutarActual((c) => ({ ...c, descripcion: e.target.value }))}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between border-t border-border-soft pt-3">
            <h3 className="text-[14px] font-semibold text-navy">
              Criterios de {actual.categoria} ({actual.criterios.length})
            </h3>
            <Button type="button" variant="outline" onClick={agregarCriterio}>
              <Plus className="size-4" /> Añadir criterio
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            {actual.criterios.map((cr) => {
              const esNum = TIPOS_NUMERICOS.has(cr.tipo);
              return (
                <div
                  key={cr.id}
                  className="flex flex-col gap-3 rounded-[8px] border border-border-soft bg-bg/50 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[13px] font-medium text-navy">
                      <input
                        type="checkbox"
                        className="size-4 accent-navy"
                        checked={cr.activo}
                        onChange={(e) => actualizarCriterio(cr.id, { activo: e.target.checked })}
                      />
                      Criterio activo
                    </label>
                    <button
                      type="button"
                      onClick={() => eliminarCriterio(cr.id)}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-error hover:underline"
                    >
                      <Trash2 className="size-3.5" /> Eliminar
                    </button>
                  </div>

                  <Field label="Descripción del requisito" required>
                    <Textarea
                      value={cr.descripcion}
                      onChange={(e) =>
                        actualizarCriterio(cr.id, { descripcion: e.target.value })
                      }
                      className="min-h-16"
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <Field label="Regla de evaluación">
                      <Select
                        value={cr.tipo}
                        onChange={(e) => {
                          const tipo = e.target.value as TipoCondicion;
                          actualizarCriterio(cr.id, {
                            tipo,
                            minimo: TIPOS_NUMERICOS.has(tipo) ? (cr.minimo ?? 1) : undefined,
                          });
                        }}
                      >
                        {Object.entries(TIPOS_CONDICION_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    {esNum && (
                      <Field label="Mínimo requerido">
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          value={cr.minimo ?? 1}
                          onChange={(e) =>
                            actualizarCriterio(cr.id, {
                              minimo: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </Field>
                    )}

                    <Field
                      label="Grupo alternativo (opcional)"
                      hint="Ítems con igual nombre operan con lógica O (basta cumplir 1)."
                    >
                      <Input
                        value={cr.grupoAlternativo ?? ""}
                        placeholder="Ej. experiencia_auxiliar"
                        onChange={(e) =>
                          actualizarCriterio(cr.id, {
                            grupoAlternativo: e.target.value || undefined,
                          })
                        }
                      />
                    </Field>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {ok && (
        <InlineAlert tone="success">
          Criterios de escalafón guardados correctamente en la base de datos.
        </InlineAlert>
      )}

      <div className="flex flex-wrap justify-between gap-3">
        <Button type="button" variant="outline" onClick={restablecer}>
          <RotateCcw className="size-4" /> Restablecer valores por defecto
        </Button>
        <Button type="button" variant="secondary" loading={guardando} onClick={guardar}>
          <Save className="size-4" /> {guardando ? "Guardando..." : "Guardar criterios"}
        </Button>
      </div>
    </div>
  );
}
