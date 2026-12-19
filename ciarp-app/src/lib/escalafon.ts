import { CATEGORIAS, type Categoria } from "./rules";

export type TipoCondicion =
  | "titulo_pregrado"
  | "titulo_especializacion"
  | "titulo_posgrado"
  | "ingreso_art26"
  | "docencia_auxiliar"
  | "profesional_certificada"
  | "investigacion_tc"
  | "docencia_superior"
  | "investigacion_tc_mt"
  | "experiencia_titular"
  | "docencia_militar_tc"
  | "docencia_militar"
  | "titulo_maestria"
  | "titulo_doctorado"
  | "exp_docencia_direccion"
  | "exp_profesional"
  | "exp_investigacion"
  | "exp_total"
  | "productividad_min"
  | "manual";

export const TIPOS_CONDICION_LABELS: Record<TipoCondicion, string> = {
  titulo_pregrado: "Título de pregrado reconocido",
  titulo_posgrado: "Posgrado reconocido",
  ingreso_art26: "Título profesional o grado de oficial (art. 26)",
  docencia_auxiliar: "Docencia o dirección en educación superior (art. 42)",
  profesional_certificada: "Experiencia profesional calificada certificada (art. 42)",
  investigacion_tc: "Investigación a tiempo completo (art. 42)",
  docencia_superior: "Docencia en educación superior a TC o MT",
  investigacion_tc_mt: "Investigación a TC o MT",
  experiencia_titular: "Educación superior y docencia investigadora (art. 45)",
  docencia_militar_tc: "Categoría militar y años de docencia militar a TC",
  docencia_militar: "Categoría militar y años acumulados de docencia militar",
  titulo_especializacion: "Título de especialización reconocido",
  titulo_maestria: "Título de maestría o doctorado reconocido",
  titulo_doctorado: "Título de doctorado reconocido",
  exp_docencia_direccion: "Años TC en docencia o dirección académica",
  exp_profesional: "Años TC en experiencia profesional calificada",
  exp_investigacion: "Años TC en investigación",
  exp_total: "Años TC de experiencia calificada total",
  productividad_min: "Cantidad mínima de productos académicos",
  manual: "Verificación manual / soporte adicional",
};

export interface CriterioEscalafonItem {
  id: string;
  descripcion: string;
  tipo: TipoCondicion;
  minimo?: number;
  grupoAlternativo?: string;
  activo: boolean;
}

export interface ConfigCategoriaEscalafon {
  categoria: Categoria;
  articulo: string;
  descripcion: string;
  criterios: CriterioEscalafonItem[];
}

export interface ResultadoCriterio {
  criterio: CriterioEscalafonItem;
  cumple: boolean;
  detalle: string;
  acreditado?: boolean;
}

export interface ResultadoCategoriaEscalafon {
  categoria: Categoria;
  articulo: string;
  descripcion: string;
  cumple: boolean;
  homologadaUniversidadOficial?: boolean;
  items: ResultadoCriterio[];
}

export interface ResultadoEscalafon {
  categoriaAsignada: Categoria | "";
  categorias: ResultadoCategoriaEscalafon[];
}

export interface DatosEvaluacionEscalafon {
  formacionValida: { nivel: string; titulo?: string; esEspecializacionClinica?: boolean }[];
  categoriaUniversidadOficial?: Categoria | "";
  aniosTC: {
    docenciaDireccion: number;
    profesional: number;
    investigacion: number;
    total: number;
  };
  periodos?: {
    docenciaAuxiliar: number;
    profesional: number;
    investigacionTC: number;
    docenciaSuperior: number;
    investigacion: number;
    educacionSuperior: number;
    docenteInvestigador: number;
    docenciaMilitarTC: number;
    docenciaMilitar: number;
  };
  productosVigentesCount: number;
  verificacionesManuales: Record<string, boolean>;
}

function ingresoArt26(id: string): CriterioEscalafonItem {
  return {
    id,
    descripcion: "Título profesional reconocido o grado habilitante de oficial (art. 26).",
    tipo: "ingreso_art26",
    activo: true,
  };
}

export const DEFAULT_CRITERIOS_ESCALAFON: ConfigCategoriaEscalafon[] = [
  {
    categoria: "Profesor Auxiliar",
    articulo: "Artículo 42",
    descripcion: "La experiencia certificada debe ser posterior al título universitario.",
    criterios: [
      ingresoArt26("aux-art26"),
      {
        id: "aux-docencia",
        descripcion: "Docencia o dirección académico-administrativa en educación superior durante 1 año de tiempo completo o 2 de medio tiempo.",
        tipo: "docencia_auxiliar",
        minimo: 1,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-profesional",
        descripcion: "2 años de experiencia profesional calificada.",
        tipo: "profesional_certificada",
        minimo: 2,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-investigacion",
        descripcion: "1 año de investigación a tiempo completo.",
        tipo: "investigacion_tc",
        minimo: 1,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-militar",
        descripcion: "Profesor militar de cuarta categoría acreditado.",
        tipo: "docencia_militar_tc",
        minimo: 1,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-talento-joven",
        descripcion: "Se concedió la exención de experiencia por talento joven con alta capacidad docente o investigativa (art. 42, parágrafo, numeral 2).",
        tipo: "manual",
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Asistente",
    articulo: "Artículo 43",
    descripcion: "Se admite especialización, maestría o doctorado.",
    criterios: [
      ingresoArt26("asis-pregrado"),
      {
        id: "asis-posgrado",
        descripcion: "Título de posgrado reconocido.",
        tipo: "titulo_posgrado",
        activo: true,
      },
      {
        id: "asis-exp-docencia",
        descripcion: "3 años de docencia en educación superior a tiempo completo o medio tiempo.",
        tipo: "docencia_superior",
        minimo: 3,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
      {
        id: "asis-exp-inv",
        descripcion: "3 años de investigación certificada a tiempo completo o medio tiempo.",
        tipo: "investigacion_tc_mt",
        minimo: 3,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
      {
        id: "asis-militar",
        descripcion: "Profesor militar de tercera categoría con especialización en docencia acreditada.",
        tipo: "docencia_militar_tc",
        minimo: 3,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Asociado",
    articulo: "Artículo 44",
    descripcion: "Se evalúan por separado los periodos de docencia y de investigación.",
    criterios: [
      ingresoArt26("asoc-art26"),
      {
        id: "asoc-maestria",
        descripcion: "Título de maestría o doctorado reconocido.",
        tipo: "titulo_maestria",
        activo: true,
      },
      {
        id: "asoc-exp-docencia",
        descripcion: "8 años de docencia certificada en educación superior a tiempo completo o medio tiempo.",
        tipo: "docencia_superior",
        minimo: 8,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
      {
        id: "asoc-exp-inv",
        descripcion: "6 años de investigación certificada a tiempo completo o medio tiempo.",
        tipo: "investigacion_tc_mt",
        minimo: 6,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
      {
        id: "asoc-militar",
        descripcion: "Profesor militar de segunda categoría acreditado.",
        tipo: "docencia_militar",
        minimo: 8,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Titular",
    articulo: "Artículo 45",
    descripcion: "Los años como docente investigador forman parte del total en educación superior.",
    criterios: [
      ingresoArt26("tit-art26"),
      {
        id: "tit-doctorado",
        descripcion: "Título de doctorado reconocido.",
        tipo: "titulo_doctorado",
        activo: true,
      },
      {
        id: "tit-exp-superior",
        descripcion: "10 años en educación superior, incluidos al menos 5 como docente investigador, a tiempo completo o medio tiempo.",
        tipo: "experiencia_titular",
        grupoAlternativo: "experiencia_titular",
        activo: true,
      },
      {
        id: "tit-militar",
        descripcion: "Profesor militar de primera categoría acreditado.",
        tipo: "docencia_militar",
        minimo: 10,
        grupoAlternativo: "experiencia_titular",
        activo: true,
      },
    ],
  },
];

// Las configuraciones anteriores incluían la duración en la casilla manual.
// Conservamos las verificaciones del expediente y volvemos a comprobar los años.
export function actualizarCriterioMilitar(criterio: CriterioEscalafonItem): CriterioEscalafonItem {
  if (criterio.tipo !== "manual") return criterio;
  const regla = criteriosMilitares.get(criterio.id);
  if (!regla) return criterio;
  return {
    ...criterio,
    tipo: regla.tipo,
    minimo: regla.minimo,
    descripcion: regla.descripcion,
  };
}

const criteriosMilitares = new Map(
  DEFAULT_CRITERIOS_ESCALAFON.flatMap((cfg) => cfg.criterios)
    .filter((c) => c.tipo === "docencia_militar_tc" || c.tipo === "docencia_militar")
    .map((c) => [c.id, c]),
);

function evaluarCriterio(
  c: CriterioEscalafonItem,
  datos: DatosEvaluacionEscalafon,
): Omit<ResultadoCriterio, "criterio"> {
  const niveles = datos.formacionValida.map((f) => f.nivel);
  const req = c.minimo ?? 1;
  const periodos = datos.periodos;
  const EPS_ANIOS = 1e-9;
  function evaluarAnios(valor: number, unidad = "TC") {
    const ajustado = valor + EPS_ANIOS;
    return {
      cumple: ajustado >= req,
      detalle: `${Math.floor(ajustado)} de ${req} ${req === 1 ? "año" : "años"} ${unidad}`,
    };
  }

  switch (c.tipo) {
    case "ingreso_art26": {
      if (niveles.includes("Pregrado")) return { cumple: true, detalle: "Pregrado reconocido" };
      const oficial = datos.verificacionesManuales["art26-oficial"] === true;
      return { cumple: oficial, detalle: oficial ? "Grado de oficial acreditado" : "Pendiente de acreditación" };
    }
    case "titulo_posgrado": {
      const ok = niveles.some((nivel) => ["Especialización", "Maestría", "Doctorado"].includes(nivel));
      return { cumple: ok, detalle: ok ? "Posgrado reconocido" : "Sin posgrado reconocido" };
    }
    case "titulo_pregrado": {
      const ok = niveles.includes("Pregrado");
      return { cumple: ok, detalle: ok ? "Pregrado reconocido" : "Sin pregrado reconocido" };
    }
    case "titulo_especializacion": {
      const ok = niveles.includes("Especialización");
      return { cumple: ok, detalle: ok ? "Especialización reconocida" : "Sin especialización" };
    }
    case "titulo_maestria": {
      const ok =
        niveles.includes("Maestría") ||
        niveles.includes("Doctorado") ||
        datos.formacionValida.some(
          (f) => f.nivel === "Especialización" && f.esEspecializacionClinica === true,
        );
      return {
        cumple: ok,
        detalle: ok
          ? "Maestría, Doctorado o Especialización clínica reconocida"
          : "Sin maestría, doctorado ni especialización clínica",
      };
    }
    case "titulo_doctorado": {
      const ok = niveles.includes("Doctorado");
      return { cumple: ok, detalle: ok ? "Doctorado reconocido" : "Sin doctorado" };
    }
    case "docencia_auxiliar":
      return evaluarAnios(periodos?.docenciaAuxiliar ?? datos.aniosTC.docenciaDireccion);
    case "profesional_certificada":
      return periodos ? evaluarAnios(periodos.profesional, "certificados") : evaluarAnios(datos.aniosTC.profesional);
    case "investigacion_tc":
      return evaluarAnios(periodos?.investigacionTC ?? datos.aniosTC.investigacion);
    case "docencia_superior":
      return evaluarAnios(periodos?.docenciaSuperior ?? 0, "TC o MT");
    case "investigacion_tc_mt":
      return evaluarAnios(periodos?.investigacion ?? datos.aniosTC.investigacion, "TC o MT");
    case "experiencia_titular": {
      const superior = periodos?.educacionSuperior ?? 0;
      const investigador = periodos?.docenteInvestigador ?? 0;
      const superiorAjustado = superior + EPS_ANIOS;
      const investigadorAjustado = investigador + EPS_ANIOS;
      return {
        cumple: superiorAjustado >= 10 && investigadorAjustado >= 5,
        detalle: `${Math.floor(superiorAjustado)} de 10 años en educación superior · ${Math.floor(investigadorAjustado)} de 5 como docente investigador`,
      };
    }
    case "docencia_militar_tc":
    case "docencia_militar": {
      const acreditado = datos.verificacionesManuales[c.id] === true;
      const tc = c.tipo === "docencia_militar_tc";
      const anios = tc ? periodos?.docenciaMilitarTC : periodos?.docenciaMilitar;
      const tiempo = evaluarAnios(anios ?? 0, tc ? "de docencia militar a TC" : "de docencia militar acumulada");
      const faltantes: string[] = [];
      if (!niveles.includes("Pregrado")) faltantes.push("título profesional");
      if (c.id === "asis-militar" && !niveles.includes("Especialización")) faltantes.push("especialización en docencia");
      if (c.id === "asoc-militar" && !niveles.includes("Maestría")) faltantes.push("maestría");
      if (c.id === "tit-militar" && !niveles.includes("Doctorado")) faltantes.push("doctorado");
      let notaEspecializacion = "";
      if (c.id === "asis-militar" && niveles.includes("Especialización")) {
        const especializaciones = datos.formacionValida
          .filter((f) => f.nivel === "Especialización")
          .map((f) => (f.titulo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase())
          .filter((titulo) => titulo && titulo !== "especializacion");
        const tieneDocencia = especializaciones.some((titulo) => /docenc|pedagog|educaci/i.test(titulo));
        if (especializaciones.length > 0 && !tieneDocencia) {
          notaEspecializacion = " · Verificar que la especialización sea en docencia";
        }
      }
      return {
        acreditado,
        cumple: acreditado && tiempo.cumple && faltantes.length === 0,
        detalle: `${faltantes.length ? `${tiempo.detalle} · Falta acreditar ${faltantes.join(" y ")}` : tiempo.detalle}${notaEspecializacion}`,
      };
    }
    case "exp_docencia_direccion":
      return evaluarAnios(datos.aniosTC.docenciaDireccion);
    case "exp_profesional":
      return evaluarAnios(datos.aniosTC.profesional);
    case "exp_investigacion":
      return evaluarAnios(datos.aniosTC.investigacion);
    case "exp_total":
      return evaluarAnios(datos.aniosTC.total);
    case "productividad_min": {
      const val = datos.productosVigentesCount;
      return {
        cumple: val >= req,
        detalle: `${val} / ${req} producto(s)`,
      };
    }
    case "manual": {
      const ok = datos.verificacionesManuales[c.id] === true;
      return {
        cumple: ok,
        acreditado: ok,
        detalle: ok ? "Acreditado manualmente" : "No marcado",
      };
    }
  }
}

export function evaluarEscalafon(
  datos: DatosEvaluacionEscalafon,
  configs: ConfigCategoriaEscalafon[] = DEFAULT_CRITERIOS_ESCALAFON,
): ResultadoEscalafon {
  const mapaConfig = new Map(configs.map((cfg) => [cfg.categoria, cfg]));
  const categorias: ResultadoCategoriaEscalafon[] = [];

  for (const cat of CATEGORIAS) {
    const cfg = mapaConfig.get(cat);
    if (!cfg) continue;

    const activos = cfg.criterios.filter((c) => c.activo !== false);
    const items: ResultadoCriterio[] = activos.map((item) => {
      const criterio = actualizarCriterioMilitar(item);
      return { criterio, ...evaluarCriterio(criterio, datos) };
    });

    const obligatorios = items.filter((it) => !it.criterio.grupoAlternativo?.trim());
    const grupos = new Map<string, ResultadoCriterio[]>();
    for (const it of items) {
      const g = it.criterio.grupoAlternativo?.trim();
      if (!g) continue;
      const arr = grupos.get(g) ?? [];
      arr.push(it);
      grupos.set(g, arr);
    }

    const cumpleOblig = obligatorios.every((it) => it.cumple);
    const cumpleGrupos = Array.from(grupos.values()).every((arr) => arr.some((it) => it.cumple));
    const homologada = Boolean(
      datos.categoriaUniversidadOficial && datos.categoriaUniversidadOficial === cat,
    );
    const cumple = (activos.length > 0 && cumpleOblig && cumpleGrupos) || homologada;

    categorias.push({
      categoria: cat,
      articulo: cfg.articulo,
      descripcion: cfg.descripcion,
      cumple,
      homologadaUniversidadOficial: homologada,
      items,
    });
  }

  let categoriaAsignada: Categoria | "" = "";
  for (const res of categorias) {
    if (res.cumple) categoriaAsignada = res.categoria;
  }

  return { categoriaAsignada, categorias };
}

const TIPOS_VALIDOS = new Set<string>(Object.keys(TIPOS_CONDICION_LABELS));

export function validateCriteriosEscalafon(
  value: unknown,
): value is ConfigCategoriaEscalafon[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every((item) => {
    if (typeof item !== "object" || item === null) return false;
    const cfg = item as Record<string, unknown>;
    if (!CATEGORIAS.includes(cfg.categoria as Categoria)) return false;
    if (typeof cfg.articulo !== "string" || !cfg.articulo.trim()) return false;
    if (typeof cfg.descripcion !== "string") return false;
    if (!Array.isArray(cfg.criterios)) return false;
    return cfg.criterios.every((crit) => {
      if (typeof crit !== "object" || crit === null) return false;
      const c = crit as Record<string, unknown>;
      if (typeof c.id !== "string" || !c.id.trim()) return false;
      if (typeof c.descripcion !== "string" || !c.descripcion.trim()) return false;
      if (typeof c.tipo !== "string" || !TIPOS_VALIDOS.has(c.tipo)) return false;
      if (c.minimo !== undefined && (typeof c.minimo !== "number" || Number.isNaN(c.minimo) || c.minimo < 0)) {
        return false;
      }
      if (c.grupoAlternativo !== undefined && typeof c.grupoAlternativo !== "string") return false;
      if (typeof c.activo !== "boolean") return false;
      return true;
    });
  });
}
