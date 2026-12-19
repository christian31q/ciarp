import type { Sede } from "./store";

export const CATALOGO_ACADEMICO_VERSION = "2026-12-17";
export const CATALOGO_FECHA_CONSULTA = "2026-12-17";
export const URL_OFERTA_UMNG = "https://umng.edu.co/programas/";
export const URL_FACULTADES_UMNG = "https://umng.edu.co/facultades/";

export type NivelPrograma =
  | "Tecnológico"
  | "Profesional"
  | "Especialización"
  | "Maestría"
  | "Doctorado";
export type ModalidadPrograma = "Presencial" | "Virtual" | "Híbrido" | "A distancia";
export type TipoEspecializacion = "Médico-quirúrgica" | "Oncológica";

export interface FacultadCatalogo {
  id: string;
  nombre: string;
  familia: string;
}

export interface OfertaPrograma {
  facultadId: string;
  sede: Sede;
}

export interface ProgramaAcademico {
  id: string;
  nombre: string;
  nivel: NivelPrograma;
  ofertas: OfertaPrograma[];
  modalidades: ModalidadPrograma[];
  url: string;
  tipoEspecializacion?: TipoEspecializacion;
  notaFuente?: string;
}

export const FACULTADES_CATALOGO: FacultadCatalogo[] = [
  { id: "basicas", nombre: "Facultad de Ciencias Básicas y Aplicadas", familia: "basicas" },
  { id: "economicas-calle100", nombre: "Facultad de Ciencias Económicas (Bogotá)", familia: "economicas" },
  { id: "economicas-cajica", nombre: "Facultad de Ciencias Económicas (Campus Nueva Granada)", familia: "economicas" },
  { id: "derecho-calle100", nombre: "Facultad de Derecho (Bogotá)", familia: "derecho" },
  { id: "derecho-cajica", nombre: "Facultad de Derecho (Campus Nueva Granada)", familia: "derecho" },
  { id: "educacion", nombre: "Facultad de Educación y Humanidades", familia: "educacion" },
  { id: "faedis", nombre: "Facultad de Estudios a Distancia (FAEDIS)", familia: "faedis" },
  { id: "ingenieria-calle100", nombre: "Facultad de Ingeniería (Bogotá)", familia: "ingenieria" },
  { id: "ingenieria-cajica", nombre: "Facultad de Ingeniería (Campus Nueva Granada)", familia: "ingenieria" },
  { id: "medicina", nombre: "Facultad de Medicina y Ciencias de la Salud", familia: "medicina" },
  { id: "ries-calle100", nombre: "Facultad de Relaciones Internacionales, Estrategia y Seguridad (Bogotá)", familia: "ries" },
  { id: "ries-cajica", nombre: "Facultad de Relaciones Internacionales, Estrategia y Seguridad (Campus Nueva Granada)", familia: "ries" },
];

const C100: Sede = "Sede Calle 100";
const CAJICA: Sede = "Sede Cajicá";
const MEDICINA: Sede = "Sede Medicina";
type ParOferta = readonly [facultadId: string, sede: Sede];
const O = (facultadId: string, sede: Sede): ParOferta => [facultadId, sede];

function programa(
  id: string,
  nombre: string,
  nivel: NivelPrograma,
  pares: ParOferta[],
  modalidades: ModalidadPrograma[],
  tipoEspecializacion?: TipoEspecializacion,
  notaFuente?: string,
): ProgramaAcademico {
  return {
    id,
    nombre,
    nivel,
    ofertas: pares.map(([facultadId, sede]) => ({ facultadId, sede })),
    modalidades,
    url: `https://umng.edu.co/programa/${id}/`,
    ...(tipoEspecializacion ? { tipoEspecializacion } : {}),
    ...(notaFuente ? { notaFuente } : {}),
  };
}

const pres = ["Presencial"] as ModalidadPrograma[];
const virtual = ["Virtual"] as ModalidadPrograma[];
const distancia = ["A distancia"] as ModalidadPrograma[];
const hibrida = ["Híbrido"] as ModalidadPrograma[];
const presencialVirtual = ["Presencial", "Virtual"] as ModalidadPrograma[];

export const PROGRAMAS_ACADEMICOS: ProgramaAcademico[] = [
  programa("tecnologia-en-atencion-prehospitalaria-aph", "Tecnología en Atención Prehospitalaria (APH)", "Tecnológico", [O("medicina", CAJICA)], pres),
  programa("tecnologia-en-contabilidad-y-tributaria", "Tecnología en Contabilidad y Tributaria", "Tecnológico", [O("economicas-cajica", CAJICA)], pres),
  programa("tecnologia-en-electronica-y-comunicaciones", "Tecnología en Electrónica y Comunicaciones", "Tecnológico", [O("ingenieria-calle100", C100)], pres),
  programa("tecnologia-en-gestion-y-produccion-horticola", "Tecnología en Gestión y Producción Hortícola", "Tecnológico", [O("basicas", CAJICA)], pres),
  programa("tecnologia-en-investigacion-judicial-y-criminalistica", "Tecnología en Investigación Judicial y Criminalística", "Tecnológico", [O("derecho-cajica", CAJICA)], pres),
  programa("administracion-de-empresas", "Administración de Empresas", "Profesional", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], pres),
  programa("administracion-de-empresas-a-distancia", "Administración de Empresas a Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("administracion-de-riesgos-seguridad-y-salud", "Administración de Riesgos, Seguridad y Salud en el Trabajo", "Profesional", [O("ries-calle100", C100), O("ries-cajica", CAJICA)], pres),
  programa("adm-riesgos-seguridad-salud-trabajo-distancia", "Administración de Riesgos, Seguridad y Salud en el trabajo a Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("biologia-aplicada", "Biología Aplicada", "Profesional", [O("basicas", CAJICA)], pres),
  programa("contaduria-publica", "Contaduría Pública", "Profesional", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], pres),
  programa("contaduria-publica-a-distancia", "Contaduría Pública a Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("derecho-calle-100", "Derecho (Calle 100)", "Profesional", [O("derecho-calle100", C100)], pres),
  programa("derecho-campus", "Derecho (Campus)", "Profesional", [O("derecho-cajica", CAJICA)], pres),
  programa("economia", "Economía", "Profesional", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], pres),
  programa("ingenieria-ambiental", "Ingeniería Ambiental", "Profesional", [O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-biomedica", "Ingeniería Biomédica", "Profesional", [O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-civil", "Ingeniería Civil", "Profesional", [O("ingenieria-calle100", C100), O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-civil-distancia", "Ingeniería Civil Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("ingenieria-en-multimedia", "Ingeniería en Multimedia", "Profesional", [O("ingenieria-calle100", C100), O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-en-telecomunicaciones", "Ingeniería en Telecomunicaciones", "Profesional", [O("ingenieria-calle100", C100)], pres),
  programa("ingenieria-industrial", "Ingeniería Industrial", "Profesional", [O("ingenieria-calle100", C100), O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-industrial-distancia", "Ingeniería Industrial Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("ingenieria-informatica-a-distancia", "Ingeniería Informática a Distancia", "Profesional", [O("faedis", CAJICA)], distancia),
  programa("ingenieria-mecatronica", "Ingeniería Mecatrónica", "Profesional", [O("ingenieria-calle100", C100), O("ingenieria-cajica", CAJICA)], pres),
  programa("ingenieria-quimica", "Ingeniería Química", "Profesional", [O("ingenieria-cajica", CAJICA)], pres),
  programa("licenciatura-en-humanidades-y-educacion-para-la-paz", "Licenciatura en Humanidades y Educación para la Paz", "Profesional", [O("educacion", C100), O("educacion", CAJICA)], pres),
  programa("matematicas-aplicadas-y-computacionales", "Matemáticas Aplicadas y Computacionales", "Profesional", [O("basicas", CAJICA)], pres),
  programa("medicina", "Medicina", "Profesional", [O("medicina", MEDICINA)], pres),
  programa("relaciones-internacionales-y-estudios-politicos", "Relaciones Internacionales y Estudios Políticos", "Profesional", [O("ries-calle100", C100), O("ries-cajica", CAJICA)], pres),
  programa("relaciones-internacionales-y-estudios-politicos-a-distancia", "Relaciones Internacionales y estudios políticos Virtual", "Profesional", [O("faedis", CAJICA)], virtual),

  programa("maestria-en-derecho-empresarial", "Maestría en Derecho Empresarial", "Maestría", [O("derecho-calle100", C100), O("derecho-cajica", CAJICA)], pres, undefined, "La ficha oficial publica sedes Bogotá y Campus Nueva Granada."),
  programa("maestria-en-inteligencia-artificial-aplicada", "Maestría en Inteligencia Artificial Aplicada", "Maestría", [O("ingenieria-calle100", C100)], pres),
  programa("especializaciones-medicas", "Especializaciones Médicas", "Especialización", [O("medicina", MEDICINA)], pres, undefined, "Ficha paraguas clasificada como especialización en la oferta institucional; sus fichas médico-quirúrgicas y oncológicas se registran individualmente."),
  programa("especializacion-en-administracion-de-la-seguridad", "Especialización en Administración de la Seguridad", "Especialización", [O("ries-calle100", C100)], pres),
  programa("especializacion-en-alta-gerencia", "Especialización en Alta Gerencia", "Especialización", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], hibrida),
  programa("especializacion-en-alta-gerencia-a-distancia", "Especialización en Alta Gerencia a Distancia", "Especialización", [O("faedis", CAJICA)], distancia),
  programa("especializacion-en-alta-gerencia-de-seguridad-y-defensa", "Especialización en Alta Gerencia de Seguridad y Defensa", "Especialización", [O("ries-calle100", C100)], pres),
  programa("especializaciones-medicas/anestesiologia", "Especialización en Anestesiología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-asuntos-migratorios-y-geopolitica", "Especialización en Asuntos Migratorios y Geopolítica", "Especialización", [O("ries-calle100", C100)], pres),
  programa("especializaciones-medicas/cardiologia", "Especialización en Cardiología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/cirugia-de-cabeza-y-cuello", "Especialización en Cirugía de Cabeza y Cuello", "Especialización", [O("medicina", MEDICINA)], pres, "Oncológica"),
  programa("especializaciones-medicas/cirugia-de-columna", "Especialización en Cirugía de Columna", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/cirugia-de-la-mano-y-miembro-superior", "Especialización en Cirugía de la Mano y Miembro Superior", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/cirugia-general", "Especialización en Cirugía General", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/cirugia-pediatrica", "Especialización en Cirugía Pediátrica", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/cirugia-plastica-reconstructiva-y-estetica", "Especialización en Cirugía Plástica Reconstructiva y Estética", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-control-interno", "Especialización en Control Interno", "Especialización", [O("economicas-calle100", C100)], hibrida),
  programa("especializacion-en-derecho-administrativo", "Especialización en Derecho Administrativo", "Especialización", [O("derecho-calle100", C100), O("derecho-cajica", CAJICA)], pres),
  programa("especializacion-en-derecho-sancionatorio", "Especialización en Derecho Sancionatorio", "Especialización", [O("derecho-calle100", C100), O("derecho-cajica", CAJICA)], pres),
  programa("especializacion-en-derechos-humanos-y-sistemas-de-proteccion", "Especialización en Derechos Humanos y Sistemas de Protección", "Especialización", [O("derecho-calle100", C100), O("derecho-cajica", CAJICA)], pres),
  programa("especializaciones-medicas/dermatologia-oncologica", "Especialización en Dermatología Oncológica", "Especialización", [O("medicina", MEDICINA)], pres, "Oncológica"),
  programa("especializacion-en-docencia-universitaria", "Especialización en Docencia Universitaria", "Especialización", [O("educacion", C100)], presencialVirtual),
  programa("especializaciones-medicas/endocrinologia", "Especialización en Endocrinología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-finanzas-y-administracion-publica", "Especialización en Finanzas y Administración Pública", "Especialización", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], hibrida),
  programa("especializaciones-medicas/gastroenterologia", "Especialización en Gastroenterología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-geomatica", "Especialización en Geomática", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializacion-en-gerencia-de-comercio-internacional", "Especialización en Gerencia de comercio internacional", "Especialización", [O("economicas-calle100", C100)], hibrida),
  programa("especializacion-en-gerencia-en-logistica-integral", "Especialización en Gerencia en Logística Integral", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializacion-en-gerencia-estrategica-de-la-calidad", "Especialización en Gerencia Estratégica de la Calidad", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializacion-gestion-integral-ambiental", "Especialización en Gerencia Integral Ambiental", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializacion-gerencia-integral-de-proyectos", "Especialización en Gerencia Integral de Proyectos", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializacion-en-ingenieria-de-pavimentos", "Especialización en Ingeniería de Pavimentos", "Especialización", [O("ingenieria-calle100", C100)], pres),
  programa("especializaciones-medicas/laringologia-y-via-aerea-superior", "Especialización en Laringología y Vía Aérea Superior", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/medicina-critica-y-cuidado-intensivo", "Especialización en Medicina Crítica y Cuidado Intensivo", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/medicina-del-dolor-y-cuidados-paliativos", "Especialización en Medicina del Dolor y Cuidados Paliativos", "Especialización", [O("medicina", MEDICINA)], pres, "Oncológica"),
  programa("especializaciones-medicas/medicina-interna", "Especialización en Medicina Interna", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-mercadeo-de-servicios", "Especialización en Mercadeo de Servicios", "Especialización", [O("economicas-calle100", C100)], hibrida),
  programa("especializaciones-medicas/neurologia-pediatrica", "Especialización en Neurología Pediátrica", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/oftalmologia", "Especialización en Oftalmología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/otologia", "Especialización en Otología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/otorrinolaringologia", "Especialización en Otorrinolaringología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/pediatria", "Especialización en Pediatría", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-procedimiento-penal-constitucional-y-justicia-militar", "Especialización en Procedimiento Penal Constitucional y Justicia Militar", "Especialización", [O("derecho-calle100", C100), O("derecho-cajica", CAJICA)], pres),
  programa("especializaciones-medicas/psiquiatria", "Especialización en Psiquiatría", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/radiologia-e-imagenes-diagnosticas", "Especialización en Radiología e Imágenes Diagnósticas", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/reumatologia", "Especialización en Reumatología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializacion-en-revisoria-fiscal-y-auditoria-internacional", "Especialización en Revisoría Fiscal y Auditoría Internacional", "Especialización", [O("economicas-calle100", C100)], hibrida),
  programa("especializaciones-medicas/urologia", "Especialización en Urología", "Especialización", [O("medicina", MEDICINA)], pres, "Médico-quirúrgica"),
  programa("especializaciones-medicas/urologia-oncologica", "Especialización en Urología Oncológica", "Especialización", [O("medicina", MEDICINA)], pres, "Oncológica"),

  programa("maestria-en-biologia-aplicada", "Maestría en Biología Aplicada", "Maestría", [O("basicas", CAJICA)], pres),
  programa("maestria-en-derecho-administrativo", "Maestría en Derecho Administrativo", "Maestría", [O("derecho-calle100", C100)], pres, undefined, "La ficha indica sede de posgrados en Calle 94A; la oferta oficial la clasifica en el filtro Calle 100 (Bogotá)."),
  programa("maestria-derecho-procesal-penal", "Maestría en Derecho Procesal Penal", "Maestría", [O("derecho-calle100", C100)], pres, undefined, "La ficha indica sede de posgrados en Calle 94A; la oferta oficial la clasifica en el filtro Calle 100 (Bogotá)."),
  programa("maestria-en-educacion-e-innovacion-pedagogica", "Maestría en Educación e Innovación Pedagógica", "Maestría", [O("educacion", C100), O("educacion", CAJICA)], pres),
  programa("maestria-en-gerencia-estrategica-de-las-tic-en-las-organizaciones", "Maestría en Gerencia estratégica de las TIC en las Organizaciones", "Maestría", [O("faedis", CAJICA)], virtual),
  programa("maestria-en-gerencia-integral-de-proyectos", "Maestría en Gerencia Integral de Proyectos", "Maestría", [O("ingenieria-calle100", C100), O("ingenieria-cajica", CAJICA)], pres),
  programa("maestria-en-gerencia-logistica-integral", "Maestría en Gerencia Logística Integral", "Maestría", [O("ingenieria-calle100", C100)], pres),
  programa("maestria-en-gestion-de-organizaciones", "Maestría en Gestión de Organizaciones", "Maestría", [O("economicas-calle100", C100), O("economicas-cajica", CAJICA)], hibrida),
  programa("maestria-en-ingenieria-civil", "Maestría en Ingeniería Civil", "Maestría", [O("ingenieria-calle100", C100)], pres),
  programa("maestria-en-ingenieria-mecatronica", "Maestría en Ingeniería Mecatrónica", "Maestría", [O("ingenieria-calle100", C100)], pres),
  programa("maestria-en-inteligencia-de-negocios", "Maestría en Inteligencia de Negocios", "Maestría", [O("faedis", CAJICA)], virtual),
  programa("maestria-en-relaciones-y-negocios-internacionales", "Maestría en Relaciones y Negocios Internacionales", "Maestría", [O("ries-calle100", C100)], pres),
  programa("maestria-en-seguridad-y-gestion-del-riesgo", "Maestría en Seguridad y Gestión del Riesgo", "Maestría", [O("ries-calle100", C100)], pres),
  programa("doctorado-en-bioetica", "Doctorado en Bioética", "Doctorado", [O("educacion", C100), O("educacion", CAJICA)], pres, undefined, "La ficha cita Calle 100 (Bogotá); el filtro de oferta incluye también Campus Nueva Granada."),
  programa("doctorado-en-ciencias-aplicadas", "Doctorado en Ciencias Aplicadas", "Doctorado", [O("basicas", CAJICA)], pres),
  programa("doctorado-en-ingenieria", "Doctorado en Ingeniería", "Doctorado", [O("ingenieria-calle100", C100)], pres),
  programa("doctorado-en-innovacion-desarrollo-y-organizaciones", "Doctorado en Innovación, Desarrollo y Organizaciones", "Doctorado", [O("economicas-calle100", C100)], pres),
];

const FACULTAD_POR_NOMBRE = new Map(
  FACULTADES_CATALOGO.map((facultad) => [normalizarTexto(facultad.nombre), facultad.id]),
);

function normalizarTexto(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("es");
}

export function normalizarBusquedaCatalogo(texto: string): string {
  return normalizarTexto(texto).replace(/\s+/g, " ");
}

const ALIAS_FACULTAD: Record<string, string[]> = {
  "facultad de ciencias basicas": ["basicas"],
  "facultad de ciencias economicas": ["economicas-calle100", "economicas-cajica"],
  "facultad de derecho": ["derecho-calle100", "derecho-cajica"],
  "facultad de educacion": ["educacion"],
  "facultad de estudios a distancia": ["faedis"],
  "facultad de ingenieria": ["ingenieria-calle100", "ingenieria-cajica"],
  "facultad de medicina": ["medicina"],
  "facultad de relaciones internacionales": ["ries-calle100", "ries-cajica"],
  "facultad de relaciones internacionales estrategia y seguridad": ["ries-calle100", "ries-cajica"],
};

function idsFacultad(nombre: string, sede?: string): string[] {
  const normalizado = normalizarTexto(nombre);
  const exacta = FACULTAD_POR_NOMBRE.get(normalizado);
  if (exacta) return [exacta];
  const alias = ALIAS_FACULTAD[normalizado];
  if (!alias) return [];
  if (!sede) return alias;
  const porSede = alias.filter((id) =>
    PROGRAMAS_ACADEMICOS.some((programa) =>
      programa.ofertas.some((oferta) => oferta.facultadId === id && oferta.sede === sede),
    ),
  );
  return porSede.length ? porSede : alias;
}

export function facultadCoincide(
  nombreExpediente: string,
  filtro: string,
  sede?: string,
): boolean {
  if (normalizarTexto(nombreExpediente) === normalizarTexto(filtro)) return true;
  const idsFiltro = idsFacultad(filtro, sede);
  if (idsFiltro.length === 0) return false;
  return idsFacultad(nombreExpediente, sede).some((id) => idsFiltro.includes(id));
}

export function facultadesParaSede(sede: string): FacultadCatalogo[] {
  if (!sede) return FACULTADES_CATALOGO;
  const disponibles = new Set(
    PROGRAMAS_ACADEMICOS.flatMap((programa) =>
      programa.ofertas.filter((oferta) => oferta.sede === sede).map((oferta) => oferta.facultadId),
    ),
  );
  return FACULTADES_CATALOGO.filter((facultad) => disponibles.has(facultad.id));
}

export function facultadParaSede(nombre: string, sede: string): string {
  const ids = idsFacultad(nombre);
  const familias = new Set(
    ids.map((id) => FACULTADES_CATALOGO.find((facultad) => facultad.id === id)?.familia)
      .filter((familia): familia is string => Boolean(familia)),
  );
  const opciones = facultadesParaSede(sede).filter((facultad) => familias.has(facultad.familia));
  return opciones.length === 1 ? opciones[0].nombre : nombre;
}

export function programasParaAdscripcion(
  sede: string,
  facultad: string,
): ProgramaAcademico[] {
  if (!sede || !facultad.trim()) return [];
  const ids = idsFacultad(facultad, sede);
  return PROGRAMAS_ACADEMICOS
    .filter((programa) => programa.ofertas.some((oferta) =>
      oferta.sede === sede && ids.includes(oferta.facultadId),
    ))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function programaValidoParaAdscripcion(
  programaId: string | undefined,
  sede: string,
  facultad: string,
): boolean {
  return Boolean(programaId && programasParaAdscripcion(sede, facultad).some(({ id }) => id === programaId));
}

export function programaPorId(programaId: string | undefined): ProgramaAcademico | undefined {
  return PROGRAMAS_ACADEMICOS.find((programa) => programa.id === programaId);
}

export const CONTEOS_OFERTA_PORTAL = {
  pregrados: 31,
  tecnologicos: 5,
  profesionales: 26,
  posgrados: 66,
  especializaciones: 47,
  maestrias: 15,
  doctorados: 4,
} as const;
