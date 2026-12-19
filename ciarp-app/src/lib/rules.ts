// ---------------------------------------------------------------------------
// Reglas de valoración — Decreto 1279 de 2002
// Parámetros centralizados. Los máximos normativos que dicen "hasta" se tratan
// como tope: el sistema propone el máximo posible y expone el puntaje reconocido
// como valor aplicable, sin convertir el máximo en asignación obligatoria.
// ---------------------------------------------------------------------------

export const REGLAS_VERSION = "v2026.1";

// Decreto 318 de 2026, art. 2. Cada vigencia se registra de forma independiente.
export const VALORES_PUNTO_INICIALES: Record<string, number> = { "2026": 23924 };

export function vigenciaActual(fecha = new Date()): string {
  return new Intl.DateTimeFormat("es-CO", { year: "numeric", timeZone: "America/Bogota" }).format(fecha);
}

export function puntoVigente(valores: Record<string, number>, vigencia = vigenciaActual()) {
  // El expediente exige un número. Cero indica que no hay estimativo para ese año.
  return { vigenciaPunto: vigencia, valorPunto: valores[vigencia] ?? 0 };
}

export type Categoria =
  | "Profesor Auxiliar"
  | "Profesor Asistente"
  | "Profesor Asociado"
  | "Profesor Titular";

export interface ParametrosValoracion {
  version: string;
  vigencia: string;
  valoresPunto: Record<string, number>;
  tituloPregrado: number;
  maxPosgrados: number;
  categoriaAuxiliar: number;
  categoriaAsistente: number;
  categoriaAsociado: number;
  categoriaTitular: number;
  topeProductividadTitular: number;
}

export const DEFAULT_PARAMETROS_VALORACION: ParametrosValoracion = {
  version: "parametros-v2026.1",
  vigencia: "2026",
  valoresPunto: VALORES_PUNTO_INICIALES,
  tituloPregrado: 178,
  maxPosgrados: 140,
  categoriaAuxiliar: 37,
  categoriaAsistente: 58,
  categoriaAsociado: 74,
  categoriaTitular: 96,
  topeProductividadTitular: 540,
};

export const CATEGORIAS: Categoria[] = [
  "Profesor Auxiliar",
  "Profesor Asistente",
  "Profesor Asociado",
  "Profesor Titular",
];

export function normalizarCategoria(cat: string | undefined): Categoria | "" {
  if (!cat) return "";
  if (cat === "Instructor Asistente / Profesor Auxiliar") return "Profesor Auxiliar";
  return CATEGORIAS.includes(cat as Categoria) ? (cat as Categoria) : "";
}

export function etiquetaCategoria(cat: Categoria | ""): string {
  return cat || "No asignado";
}

// Art. correspondiente — puntos de categoría (no acumulativos)
export const PUNTOS_CATEGORIA: Record<Categoria, number> = {
  "Profesor Auxiliar": 37,
  "Profesor Asistente": 58,
  "Profesor Asociado": 74,
  "Profesor Titular": 96,
};

// Topes de experiencia por categoría (ingreso/reingreso)
export const TOPE_EXPERIENCIA: Record<Categoria, number> = {
  "Profesor Auxiliar": 20,
  "Profesor Asistente": 45,
  "Profesor Asociado": 90,
  "Profesor Titular": 120,
};

// Topes de productividad académica por categoría
export const TOPE_PRODUCTIVIDAD: Record<Categoria, number> = {
  "Profesor Auxiliar": 80,
  "Profesor Asistente": 160,
  "Profesor Asociado": 320,
  "Profesor Titular": 540,
};

// --- Formación académica ---
export type TipoPregrado =
  | "Pregrado general"
  | "Pregrado en Ingeniería"
  | "Medicina Humana"
  | "Composición Musical";
export type LugarObtencion = "Colombia" | "Exterior";
export type AreaClinica = "Medicina Humana" | "Odontología";

export const PUNTOS_FORMACION = {
  pregrado: 178,
  pregradoMedicinaOMusica: 183,
  especializacionMax: 30, // 20 base + 10 por año adicional
  maestriaMax: 40,
  doctoradoMax: 80,
  doctoradoSinMaestriaMax: 120,
  maxPosgradoGeneral: 140,
  especializacionClinicaPorAnio: 15,
  especializacionClinicaMax: 75,
};

// ---------------------------------------------------------------------------
// Configuración central del MOTOR DE COMBINACIONES de Formación académica.
// Fuente única de verdad para topes, combos y valores contextuales de los
// posgrados. Varias reglas son PROVISIONALES (pueden ajustarse
// institucionalmente) y por eso quedan centralizadas aquí: no deben repetirse
// ni "corregirse" en los componentes.
// ---------------------------------------------------------------------------
export const FORMATION_RULES = {
  // Bloques independientes
  PREGRADO_MAX: 183,
  POSTGRADO_GLOBAL_MAX: 140,

  // Topes internos por grupo de posgrado
  ESP_NORMAL_GRUPO_MAX: 30, // suma de todas las especializaciones normales
  MAESTRIA_GRUPO_MAX: 60, // suma de todas las maestrías
  CLINICA_GRUPO_MAX: 75, // suma de todas las especializaciones clínicas

  // Especialización normal (individual)
  ESPECIALIZACION_NORMAL_BASE: 20, // 1–2 años
  ESPECIALIZACION_NORMAL_POR_ANIO_ADICIONAL: 10, // por cada año > 2
  ESPECIALIZACION_NORMAL_MAX: 30, // individual, sola

  // Maestrías (distribución)
  MAESTRIA_MAX: 40, // primera maestría
  SEGUNDA_MAESTRIA: 20, // maestría adicional

  // Especialización clínica: 15 pts por AÑO ENTERO completo, máx. 75
  CLINICA_POR_ANIO: 15,

  // Doctorados (solo el primer doctorado puntúa; el segundo y siguientes reciben 0 pts)
  DOCTORADO_CON_MAESTRIA: 80,
  DOCTORADO_SIN_MAESTRIA: 120,
  SEGUNDO_DOCTORADO: 0,
  MAX_DOCTORADOS_RECONOCIDOS: 1,
  MAESTRIA_MAS_UN_DOCTORADO_MAX: 120, // regla específica (provisional)

  // Topes por jerarquía de grupo superior presente (sin regla más específica)
  COMBO_ESP_MAESTRIA_MAX: 60, // Especialización(es) + Maestría(s), sin Doctorado
  COMBO_CON_CLINICA_MAX: 75, // cualquier combo cuyo grupo superior sea Clínica
};

export type NivelExp =
  | "Investigación"
  | "Docencia universitaria"
  | "Dirección académica"
  | "Profesional calificada (no docente)";

export const PUNTOS_EXPERIENCIA_ANIO: Record<NivelExp, number> = {
  "Investigación": 6,
  "Docencia universitaria": 4,
  "Dirección académica": 4,
  "Profesional calificada (no docente)": 3,
};

// --- Artículos ---
export type ClasArticulo = "A1" | "A2" | "B" | "C";
export const PUNTOS_ARTICULO: Record<ClasArticulo, number> = {
  A1: 15,
  A2: 12,
  B: 8,
  C: 3,
};
export type TipoArticulo =
  | "Artículo completo"
  | "Artículo tradicional"
  | "Comunicación corta"
  | "Reporte de caso"
  | "Revisión de tema"
  | "Carta al editor"
  | "Editorial";
export const FACTOR_TIPO_ARTICULO: Record<TipoArticulo, number> = {
  "Artículo completo": 1,
  "Artículo tradicional": 1,
  "Comunicación corta": 0.6,
  "Reporte de caso": 0.3,
  "Revisión de tema": 0.3,
  "Carta al editor": 0.3,
  "Editorial": 0.3,
};

// --- Otros productos (máximos "hasta") ---
export const PUNTOS_PRODUCTO_MAX: Record<string, number> = {
  "Libro resultado de investigación": 20,
  "Libro de texto": 15,
  "Libro de ensayo": 15,
  "Traducción de libro": 15,
  "Video/Cine/Fonografía — internacional": 12,
  "Video/Cine/Fonografía — nacional": 7,
  "Premio nacional o internacional": 15,
  "Patente": 25,
  "Innovación tecnológica": 15,
  "Adaptación tecnológica": 8,
  "Producción de software": 15,
  "Obra artística — creación original internacional": 20,
  "Obra artística — creación original nacional": 14,
  "Obra artística — complementaria internacional": 12,
  "Obra artística — complementaria nacional": 8,
  "Obra artística — interpretación internacional": 14,
  "Obra artística — interpretación nacional": 8,
};

// Restricción por número de autores
export function factorAutores(n: number): number {
  if (n <= 0) return 1;
  if (n <= 3) return 1;
  if (n <= 5) return 0.5;
  return 1 / (n / 2); // 6+ autores: puntaje / (n/2)
}

// Redondeo a 2 decimales
export const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// FECHAS Y DURACIONES
// Las fechas ISO (AAAA-MM-DD) se interpretan como días calendario en UTC para
// evitar desfases por zona horaria u horario de verano. Los periodos son
// INCLUSIVOS: un certificado del 01/01/2020 al 31/12/2020 equivale a 1 año.
// ---------------------------------------------------------------------------

const MS_DIA = 24 * 3600 * 1000;

function partesISO(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

// Día calendario en ms UTC (NaN si la fecha es inválida).
export function diaUTC(iso: string): number {
  const p = partesISO(iso);
  return p ? Date.UTC(p[0], p[1] - 1, p[2]) : NaN;
}

function diasEnMes(y: number, m0: number): number {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

// Fecha de hoy (AAAA-MM-DD) según el calendario local del usuario.
export function hoyLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Días calendario del periodo, incluyendo el día inicial y el final.
export function diasPeriodo(inicioISO: string, finISO: string): number {
  const a = diaUTC(inicioISO);
  const b = diaUTC(finISO);
  if (isNaN(a) || isNaN(b) || b < a) return 0;
  return Math.round((b - a) / MS_DIA) + 1;
}

export interface Duracion {
  anios: number;
  meses: number;
  dias: number;
  totalDias: number;
  decimal: number; // años con fracción (para puntaje)
}

// Duración calendario exacta (años, meses y días completos) de un periodo
// inclusivo. Maneja años bisiestos, fin de mes y cambios de año.
export function duracionCalendario(inicioISO: string, finISO: string): Duracion {
  const vacio: Duracion = { anios: 0, meses: 0, dias: 0, totalDias: 0, decimal: 0 };
  const pi = partesISO(inicioISO);
  const pf = partesISO(finISO);
  if (!pi || !pf) return vacio;
  const totalDias = diasPeriodo(inicioISO, finISO);
  if (totalDias <= 0) return vacio;
  // Fin exclusivo = día siguiente a la fecha final.
  const finEx = new Date(Date.UTC(pf[0], pf[1] - 1, pf[2] + 1));
  let y = finEx.getUTCFullYear() - pi[0];
  let m = finEx.getUTCMonth() - (pi[1] - 1);
  let d = finEx.getUTCDate() - pi[2];
  if (d < 0) {
    m -= 1;
    // Días del mes anterior al fin exclusivo.
    const prevM = finEx.getUTCMonth() - 1;
    const prevY = prevM < 0 ? finEx.getUTCFullYear() - 1 : finEx.getUTCFullYear();
    d += diasEnMes(prevY, (prevM + 12) % 12);
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  const decimal = y + m / 12 + d / 365.25;
  return { anios: y, meses: m, dias: d, totalDias, decimal };
}

// Etiqueta legible: "3 años 5 meses", "4 meses 12 días", "1 día".
export function fmtDuracion(dur: Duracion): string {
  if (dur.totalDias <= 0) return "—";
  const pl = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  const partes: string[] = [];
  if (dur.anios > 0) partes.push(pl(dur.anios, "año", "años"));
  if (dur.meses > 0) partes.push(pl(dur.meses, "mes", "meses"));
  if (dur.anios === 0 && dur.dias > 0) partes.push(pl(dur.dias, "día", "días"));
  return partes.join(" ") || pl(dur.dias, "día", "días");
}

// Años con fracción (calendario) entre dos fechas ISO, periodo inclusivo.
export function aniosEntre(inicioISO: string, finISO: string): number {
  return r2(duracionCalendario(inicioISO, finISO).decimal);
}

// Semanas del periodo inclusivo (días / 7).
export function semanasEntre(inicioISO: string, finISO: string): number {
  return diasPeriodo(inicioISO, finISO) / 7;
}

// Promedio de horas por semana a partir del total certificado en el periodo.
// Conserva el valor REAL (puede superar 40 h): el tope es asunto del motor.
export function promedioHorasSemanales(horasTotales: number, inicioISO: string, finISO: string): number {
  const sem = semanasEntre(inicioISO, finISO);
  if (!(horasTotales > 0) || sem <= 0) return 0;
  return horasTotales / sem;
}

export function fechasInconsistentes(inicioISO: string, finISO: string): boolean {
  if (!inicioISO || !finISO) return false;
  return diaUTC(finISO) < diaUTC(inicioISO);
}

// ---------------------------------------------------------------------------
// Regla especial: valoraciones cuyo PREGRADO corresponde a una Ingeniería.
// Se detecta por el título profesional registrado (NO por la facultad).
// ---------------------------------------------------------------------------
export function esTituloIngenieria(titulo: string | undefined): boolean {
  if (!titulo) return false;
  const t = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Sin límite de palabra inicial: detecta la raíz también en compuestos
  // como «Bioingeniería» o «Agroingeniería».
  return /ingenier(i|o|a)/.test(t) || /(^|\s)ing\.\s/.test(t);
}

export function periodosTraslapados(
  regs: { inicio: string; fin: string }[]
): boolean {
  const ord = [...regs]
    .filter((r) => r.inicio && r.fin)
    .sort((a, b) => +new Date(a.inicio) - +new Date(b.inicio));
  for (let i = 1; i < ord.length; i++) {
    if (+new Date(ord[i].inicio) < +new Date(ord[i - 1].fin)) return true;
  }
  return false;
}

// --- Dedicación semanal ---
export const HORAS_MAX_SEMANALES = 40;

export function horasNum(h: string | number | undefined | null): number {
  if (h == null) return 0;
  const n = typeof h === "number" ? h : parseFloat(String(h).replace(",", "."));
  return isNaN(n) ? 0 : n;
}

// Etiqueta legible a partir de un total de días reconocidos.
export function fmtDiasReconocidos(totalDias: number): string {
  const dias = Math.max(0, Math.round(totalDias));
  if (dias <= 0) return "0 días";
  const anios = Math.floor(dias / 365);
  const restoAnio = dias % 365;
  const meses = Math.floor(restoAnio / 30);
  const diasRest = restoAnio % 30;
  const pl = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  const partes: string[] = [];
  if (anios > 0) partes.push(pl(anios, "año", "años"));
  if (meses > 0) partes.push(pl(meses, "mes", "meses"));
  if (anios === 0 && diasRest > 0) partes.push(pl(diasRest, "día", "días"));
  return partes.join(" ") || pl(dias, "día", "días");
}

// ---------------------------------------------------------------------------
// MOTOR DE EXPERIENCIA CALIFICADA (por intervalos temporales y precedencia)
// - Segmenta el tiempo en tramos delimitados por las fechas inicio/fin.
// - Aplica límites de fecha (no anteriores al grado ni a matrícula de Ingeniería)
//   sin bloquear el registro en el formulario.
// - Simultaneidad por precedencia: en cada tramo traslapado se reconoce el 100 %
//   a la actividad de mayor puntaje anual según el Decreto 1279; las demás
//   no puntúan en el tramo simultáneo.
// ---------------------------------------------------------------------------
export const CRITERIO_SIMULTANEIDAD =
  "Cuando existen experiencias simultáneas en un mismo periodo, se liquidan proporcionalmente en orden de mayor puntaje anual según el Decreto 1279 (art. 9, parágrafo IV) hasta un máximo de 40 horas semanales (1,0 equivalente a tiempo completo); el excedente sobre 40 h/sem no suma.";

export interface ExpIntervalo {
  id?: string;
  inicio: string;
  fin: string;
  horas: number;
  nivel: NivelExp;
}

export interface LimiteFechaExp {
  fechaGrado?: string; // Fecha de grado del pregrado más temprano habilitante
  fechaHabilitante?: string; // MAX(fechaGrado, fechaMatricula) si es Ingeniería; igual a fechaGrado si no
  esIngenieria?: boolean;
}

export type EstadoFechaExperiencia = "valida" | "antes_pregrado" | "antes_matricula";

export interface DetalleExperiencia {
  id: string;
  anios: number; // años calendario del periodo certificado
  duracionCertificada: Duracion;
  diasCertificados: number;
  diasReconocidos: number;
  duracionReconocida: Duracion;
  aniosReconocidosTC: number; // años equivalentes a tiempo completo (40 h/sem)
  horasRegistradas: number; // promedio semanal o dedicación registrada
  horasReconocidas: number; // horas semanales reconocidas ponderadas
  puntos: number; // puntos reconocidos (antes del tope por categoría)
  simultanea: boolean; // coincide con otra experiencia en algún tramo
  descartadaPorSimultaneidad: boolean;
  estadoFecha: EstadoFechaExperiencia;
  notaValidacion?: string;
}

export interface PeriodoSimultaneo {
  inicio: string;
  fin: string; // inclusivo
  ids: string[];
  horasRegistradas: number; // suma registrada
  horasReconocidas: number; // suma reconocida (<= 40)
  reconocidasPorId: Record<string, number>;
}

const isoDeMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// Para el escalafón, dos certificados del mismo periodo acreditan un solo lapso.
// Unir también periodos contiguos evita redondeos en los cambios de contrato.
export function aniosCertificados(periodos: { inicio: string; fin: string }[]): number {
  const ordenados = periodos
    .filter(({ inicio, fin }) => diasPeriodo(inicio, fin) > 0)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  let actual = ordenados[0];
  if (!actual) return 0;
  const segmentos: { inicio: string; fin: string }[] = [];
  for (const siguiente of ordenados.slice(1)) {
    if (diaUTC(siguiente.inicio) <= diaUTC(actual.fin) + MS_DIA) {
      if (siguiente.fin > actual.fin) actual = { ...actual, fin: siguiente.fin };
    } else {
      segmentos.push(actual);
      actual = siguiente;
    }
  }
  segmentos.push(actual);
  let anios = 0;
  let meses = 0;
  let dias = 0;
  for (const seg of segmentos) {
    const dur = duracionCalendario(seg.inicio, seg.fin);
    anios += dur.anios;
    meses += dur.meses;
    dias += dur.dias;
  }
  anios += Math.floor(meses / 12);
  meses %= 12;
  return anios + meses / 12 + dias / 365.25;
}

function duracionDesdeDias(dias: number, aniosDecimal: number): Duracion {
  if (dias <= 0) return { anios: 0, meses: 0, dias: 0, totalDias: 0, decimal: 0 };
  const y = Math.floor(dias / 365);
  const rem = dias % 365;
  const m = Math.floor(rem / 30);
  const d = rem % 30;
  return { anios: y, meses: m, dias: d, totalDias: dias, decimal: aniosDecimal };
}

export function motorExperiencia(regs: ExpIntervalo[], tope: number, limite?: LimiteFechaExp) {
  const gradoMs = limite?.fechaGrado ? diaUTC(limite.fechaGrado) : NaN;
  const habMs = limite?.fechaHabilitante ? diaUTC(limite.fechaHabilitante) : gradoMs;

  const baseItems = regs
    .map((r, idx) => {
      const a = diaUTC(r.inicio);
      const b = diaUTC(r.fin) + MS_DIA; // fin exclusivo
      const durCert = duracionCalendario(r.inicio, r.fin);
      const validaFechas = !isNaN(a) && !isNaN(b) && b > a && r.horas > 0;

      let estadoFecha: EstadoFechaExperiencia = "valida";
      let notaValidacion: string | undefined;
      let effA = a;

      if (validaFechas && !isNaN(gradoMs) && a < gradoMs) {
        estadoFecha = "antes_pregrado";
        notaValidacion = "Inicia antes de la fecha de grado del pregrado (no contabilizable en el tramo previo).";
      }
      if (
        validaFechas &&
        limite?.esIngenieria &&
        !isNaN(habMs) &&
        !isNaN(gradoMs) &&
        habMs > gradoMs &&
        a < habMs &&
        b > gradoMs
      ) {
        // Si todo o parte cae entre grado y matrícula profesional en Ingeniería,
        // marcamos rojo cuando no inicia antes del grado (o predomina tramo sin matrícula).
        if (a >= gradoMs) {
          estadoFecha = "antes_matricula";
          notaValidacion = "Anterior a la expedición de la tarjeta/matrícula profesional de Ingeniería (0 pts hasta contar con matrícula).";
        }
      }

      if (validaFechas && !isNaN(habMs)) {
        effA = Math.max(a, habMs);
      }

      return {
        ...r,
        id: r.id ?? `exp-${idx}`,
        idx,
        a,
        b,
        effA,
        validaFechas,
        durCert,
        aniosCal: durCert.decimal,
        estadoFecha,
        notaValidacion,
      };
    });

  const efectivos = baseItems.filter((r) => r.validaFechas && r.effA < r.b);
  const bounds = Array.from(new Set(efectivos.flatMap((r) => [r.effA, r.b]))).sort((x, y) => x - y);

  const acc: Record<
    string,
    {
      puntos: number;
      horasPond: number;
      diasRec: number;
      aniosDecRec: number;
      aniosTC: number;
      simultanea: boolean;
      descartada: boolean;
    }
  > = {};
  for (const r of baseItems) {
    acc[r.id] = {
      puntos: 0,
      horasPond: 0,
      diasRec: 0,
      aniosDecRec: 0,
      aniosTC: 0,
      simultanea: false,
      descartada: false,
    };
  }

  const simultaneos: PeriodoSimultaneo[] = [];
  let hayExceso = false;

  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];
    if (b <= a) continue;
    const activos = efectivos.filter((r) => r.effA <= a && r.b >= b);
    if (activos.length === 0) continue;

    // Precedencia: mayor puntaje/año del Decreto 1279; en empate, Docencia antes que Dirección
    // (mismo orden que el formato oficial); luego más horas reconocibles y orden de registro.
    const ordenActividad = (nivel: NivelExp) =>
      nivel === "Investigación" ? 1 : nivel === "Docencia universitaria" ? 2 : nivel === "Dirección académica" ? 3 : 4;
    const ordenados = [...activos].sort((x, y) => {
      const diffPts = PUNTOS_EXPERIENCIA_ANIO[y.nivel] - PUNTOS_EXPERIENCIA_ANIO[x.nivel];
      if (diffPts !== 0) return diffPts;
      const diffAct = ordenActividad(x.nivel) - ordenActividad(y.nivel);
      if (diffAct !== 0) return diffAct;
      const diffHoras = Math.min(y.horas, HORAS_MAX_SEMANALES) - Math.min(x.horas, HORAS_MAX_SEMANALES);
      if (diffHoras !== 0) return diffHoras;
      return x.idx - y.idx;
    });

    const diasTramo = Math.round((b - a) / MS_DIA);
    let cupoRestante = HORAS_MAX_SEMANALES;
    const reconocidasPorId: Record<string, number> = {};

    for (const reg of ordenados) {
      const solicitadas = Math.min(reg.horas, HORAS_MAX_SEMANALES);
      const asignadas = Math.min(solicitadas, cupoRestante);
      cupoRestante = Math.max(0, cupoRestante - asignadas);
      reconocidasPorId[reg.id] = r2(asignadas);

      if (asignadas > 0) {
        const aniosTramo =
          a === reg.a && b === reg.b
            ? reg.aniosCal
            : duracionCalendario(isoDeMs(a), isoDeMs(b - MS_DIA)).decimal;
        const fraccionCert = reg.b > reg.a ? (b - a) / (reg.b - reg.a) : 0;
        const factorDed = asignadas / HORAS_MAX_SEMANALES;

        acc[reg.id].puntos += aniosTramo * factorDed * PUNTOS_EXPERIENCIA_ANIO[reg.nivel];
        acc[reg.id].horasPond += asignadas * fraccionCert;
        acc[reg.id].diasRec += diasTramo;
        acc[reg.id].aniosDecRec += aniosTramo;
        acc[reg.id].aniosTC += aniosTramo * factorDed;
      }

      if (activos.length > 1) {
        acc[reg.id].simultanea = true;
        if (asignadas < solicitadas) {
          acc[reg.id].descartada = true;
        }
      }
    }

    if (activos.length > 1) {
      const sumaHoras = activos.reduce((s, r) => s + r.horas, 0);
      if (sumaHoras > HORAS_MAX_SEMANALES) hayExceso = true;
      const horasReconocidasTramo = HORAS_MAX_SEMANALES - cupoRestante;

      const ids = activos.map((r) => r.id).sort();
      const ult = simultaneos[simultaneos.length - 1];
      if (ult && ult.ids.join() === ids.join() && diaUTC(ult.fin) + MS_DIA === a && ult.horasRegistradas === r2(sumaHoras)) {
        ult.fin = isoDeMs(b - MS_DIA);
      } else {
        simultaneos.push({
          inicio: isoDeMs(a),
          fin: isoDeMs(b - MS_DIA),
          ids,
          horasRegistradas: r2(sumaHoras),
          horasReconocidas: r2(horasReconocidasTramo),
          reconocidasPorId,
        });
      }
    }
  }

  const detalle: DetalleExperiencia[] = baseItems
    .filter((r) => r.validaFechas)
    .map((r) => {
      const a = acc[r.id];
      const durRec =
        a.diasRec === r.durCert.totalDias
          ? r.durCert
          : duracionDesdeDias(a.diasRec, a.aniosDecRec);
      return {
        id: r.id,
        anios: r2(r.aniosCal),
        duracionCertificada: r.durCert,
        diasCertificados: r.durCert.totalDias,
        diasReconocidos: a.diasRec,
        duracionReconocida: durRec,
        aniosReconocidosTC: r2(a.aniosTC),
        horasRegistradas: r2(r.horas),
        horasReconocidas: r2(a.horasPond),
        puntos: r2(a.puntos),
        simultanea: a.simultanea,
        descartadaPorSimultaneidad: a.descartada,
        estadoFecha: r.estadoFecha,
        notaValidacion: r.notaValidacion,
      };
    });

  let total = detalle.reduce((s, d) => s + acc[d.id].puntos, 0);
  total = r2(total);
  return { valor: Math.min(total, tope), sinTope: total, tope, hayExceso, detalle, simultaneos };
}

export function puntajeExperienciaIntervalos(regs: ExpIntervalo[], tope: number, limite?: LimiteFechaExp) {
  return motorExperiencia(regs, tope, limite);
}

// Detecta si un conjunto de experiencias coincide temporalmente en algún tramo.
export function excesoDedicacionSimultanea(regs: ExpIntervalo[]): boolean {
  return motorExperiencia(regs, Infinity).simultaneos.length > 0;
}

// Lista de países (dropdown). Colombia primero; resto alfabético.
export const PAISES = [
  "Colombia",
  "Alemania",
  "Argentina",
  "Australia",
  "Austria",
  "Bélgica",
  "Bolivia",
  "Brasil",
  "Canadá",
  "Chile",
  "China",
  "Corea del Sur",
  "Costa Rica",
  "Cuba",
  "Dinamarca",
  "Ecuador",
  "Egipto",
  "El Salvador",
  "España",
  "Estados Unidos",
  "Finlandia",
  "Francia",
  "Grecia",
  "Guatemala",
  "Honduras",
  "India",
  "Irlanda",
  "Israel",
  "Italia",
  "Japón",
  "México",
  "Nicaragua",
  "Noruega",
  "Nueva Zelanda",
  "Países Bajos",
  "Panamá",
  "Paraguay",
  "Perú",
  "Polonia",
  "Portugal",
  "Reino Unido",
  "República Checa",
  "República Dominicana",
  "Rusia",
  "Sudáfrica",
  "Suecia",
  "Suiza",
  "Uruguay",
  "Venezuela",
  "Otro",
];

export const COP = (n: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n);
