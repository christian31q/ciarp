import { CATEGORIAS, type Categoria } from "./rules";

export type TipoCondicion =
  | "titulo_pregrado"
  | "titulo_especializacion"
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
}

export interface ResultadoCategoriaEscalafon {
  categoria: Categoria;
  articulo: string;
  descripcion: string;
  cumple: boolean;
  items: ResultadoCriterio[];
}

export interface ResultadoEscalafon {
  categoriaAsignada: Categoria | "";
  categorias: ResultadoCategoriaEscalafon[];
}

export interface DatosEvaluacionEscalafon {
  formacionValida: { nivel: string }[];
  aniosTC: {
    docenciaDireccion: number;
    profesional: number;
    investigacion: number;
    total: number;
  };
  productosVigentesCount: number;
  verificacionesManuales: Record<string, boolean>;
}

export const DEFAULT_CRITERIOS_ESCALAFON: ConfigCategoriaEscalafon[] = [
  {
    categoria: "Profesor Auxiliar",
    articulo: "Artículo 42",
    descripcion: "Requisitos mínimos para ingresar como Profesor Auxiliar.",
    criterios: [
      {
        id: "aux-art26",
        descripcion:
          "Cumplir los requisitos del Artículo 26 (poseer título profesional universitario vigente y convalidado).",
        tipo: "titulo_pregrado",
        activo: true,
      },
      {
        id: "aux-docencia",
        descripcion:
          "Acreditar 1 año de experiencia certificada de tiempo completo (o 2 años de medio tiempo) en docencia o dirección académico-administrativa en educación superior.",
        tipo: "exp_docencia_direccion",
        minimo: 1,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-profesional",
        descripcion: "Acreditar 2 años de experiencia profesional calificada.",
        tipo: "exp_profesional",
        minimo: 2,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-investigacion",
        descripcion: "Certificar 1 año de tiempo completo en actividades de investigación.",
        tipo: "exp_investigacion",
        minimo: 1,
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
      {
        id: "aux-militar",
        descripcion:
          "Pertenecer al escalafón de profesor militar de cuarta categoría (Decreto 1495 de 2002: título profesional y 1 año de experiencia docente TC en instituto militar).",
        tipo: "manual",
        grupoAlternativo: "experiencia_auxiliar",
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Asistente",
    articulo: "Decreto 1279",
    descripcion: "Criterios base para categoría Profesor Asistente (editables en Administración).",
    criterios: [
      {
        id: "asis-pregrado",
        descripcion: "Poseer título profesional universitario vigente y convalidado.",
        tipo: "titulo_pregrado",
        activo: true,
      },
      {
        id: "asis-maestria",
        descripcion: "Poseer título de Maestría o Doctorado vigente y convalidado.",
        tipo: "titulo_maestria",
        activo: true,
      },
      {
        id: "asis-exp-docencia",
        descripcion: "Acreditar al menos 2 años equivalentes TC en docencia universitaria o dirección académica.",
        tipo: "exp_docencia_direccion",
        minimo: 2,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
      {
        id: "asis-exp-inv",
        descripcion: "Acreditar al menos 2 años equivalentes TC en investigación.",
        tipo: "exp_investigacion",
        minimo: 2,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
      {
        id: "asis-exp-total",
        descripcion: "Acreditar al menos 3 años equivalentes TC de experiencia calificada.",
        tipo: "exp_total",
        minimo: 3,
        grupoAlternativo: "experiencia_asistente",
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Asociado",
    articulo: "Decreto 1279",
    descripcion: "Criterios base para categoría Profesor Asociado (editables en Administración).",
    criterios: [
      {
        id: "asoc-maestria",
        descripcion: "Poseer título de Maestría o Doctorado vigente y convalidado.",
        tipo: "titulo_maestria",
        activo: true,
      },
      {
        id: "asoc-exp-docencia",
        descripcion: "Acreditar al menos 4 años equivalentes TC en docencia universitaria o dirección académica.",
        tipo: "exp_docencia_direccion",
        minimo: 4,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
      {
        id: "asoc-exp-inv",
        descripcion: "Acreditar al menos 4 años equivalentes TC en investigación.",
        tipo: "exp_investigacion",
        minimo: 4,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
      {
        id: "asoc-exp-total",
        descripcion: "Acreditar al menos 5 años equivalentes TC de experiencia calificada.",
        tipo: "exp_total",
        minimo: 5,
        grupoAlternativo: "experiencia_asociado",
        activo: true,
      },
      {
        id: "asoc-prod",
        descripcion: "Acreditar al menos 1 producto académico vigente registrado.",
        tipo: "productividad_min",
        minimo: 1,
        activo: true,
      },
    ],
  },
  {
    categoria: "Profesor Titular",
    articulo: "Decreto 1279",
    descripcion: "Criterios base para categoría Profesor Titular (editables en Administración).",
    criterios: [
      {
        id: "tit-doctorado",
        descripcion: "Poseer título de Doctorado vigente y convalidado.",
        tipo: "titulo_doctorado",
        activo: true,
      },
      {
        id: "tit-exp-total",
        descripcion: "Acreditar al menos 8 años equivalentes TC de experiencia calificada.",
        tipo: "exp_total",
        minimo: 8,
        activo: true,
      },
      {
        id: "tit-prod",
        descripcion: "Acreditar al menos 2 productos académicos vigentes registrados.",
        tipo: "productividad_min",
        minimo: 2,
        activo: true,
      },
    ],
  },
];

function evaluarCriterio(
  c: CriterioEscalafonItem,
  datos: DatosEvaluacionEscalafon,
): { cumple: boolean; detalle: string } {
  const niveles = datos.formacionValida.map((f) => f.nivel);
  const req = c.minimo ?? 1;

  switch (c.tipo) {
    case "titulo_pregrado": {
      const ok = niveles.includes("Pregrado");
      return { cumple: ok, detalle: ok ? "Pregrado reconocido" : "Sin pregrado reconocido" };
    }
    case "titulo_especializacion": {
      const ok = niveles.includes("Especialización");
      return { cumple: ok, detalle: ok ? "Especialización reconocida" : "Sin especialización" };
    }
    case "titulo_maestria": {
      const ok = niveles.includes("Maestría") || niveles.includes("Doctorado");
      return { cumple: ok, detalle: ok ? "Maestría o Doctorado reconocido" : "Sin maestría/doctorado" };
    }
    case "titulo_doctorado": {
      const ok = niveles.includes("Doctorado");
      return { cumple: ok, detalle: ok ? "Doctorado reconocido" : "Sin doctorado" };
    }
    case "exp_docencia_direccion": {
      const val = datos.aniosTC.docenciaDireccion;
      return {
        cumple: val >= req,
        detalle: `${val.toFixed(2)} / ${req} año(s) TC`,
      };
    }
    case "exp_profesional": {
      const val = datos.aniosTC.profesional;
      return {
        cumple: val >= req,
        detalle: `${val.toFixed(2)} / ${req} año(s) TC`,
      };
    }
    case "exp_investigacion": {
      const val = datos.aniosTC.investigacion;
      return {
        cumple: val >= req,
        detalle: `${val.toFixed(2)} / ${req} año(s) TC`,
      };
    }
    case "exp_total": {
      const val = datos.aniosTC.total;
      return {
        cumple: val >= req,
        detalle: `${val.toFixed(2)} / ${req} año(s) TC`,
      };
    }
    case "productividad_min": {
      const val = datos.productosVigentesCount;
      return {
        cumple: val >= req,
        detalle: `${val} / ${req} producto(s)`,
      };
    }
    case "manual": {
      const ok = !!datos.verificacionesManuales[c.id];
      return {
        cumple: ok,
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
    const items: ResultadoCriterio[] = activos.map((c) => {
      const res = evaluarCriterio(c, datos);
      return { criterio: c, cumple: res.cumple, detalle: res.detalle };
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
    const cumple = activos.length > 0 && cumpleOblig && cumpleGrupos;

    categorias.push({
      categoria: cat,
      articulo: cfg.articulo,
      descripcion: cfg.descripcion,
      cumple,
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
