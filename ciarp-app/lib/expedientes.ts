import type { BitacoraEntry, Expediente } from "@/src/lib/store";
import type { Db, ObjectId } from "mongodb";
import { DEFAULT_EXPEDIENTES_COLLECTION } from "@/lib/mongodb";
import { programaValidoParaAdscripcion } from "@/src/lib/catalogo-academico";
import { CATEGORIAS, type Categoria } from "@/src/lib/rules";

export type StoredExpediente = Expediente & {
  _id?: ObjectId;
  propietarioId: string;
  dependencia: string;
  version: number;
  actualizado: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateExpediente(value: unknown): value is Expediente {
  if (!isRecord(value)) return false;
  const docente = value.docente;
  const programaId = isRecord(docente) ? docente.programaId : undefined;
  return (
    typeof value.id === "string" &&
    value.id.length <= 100 &&
    isRecord(docente) &&
    typeof docente.nombre === "string" &&
    typeof docente.identificacion === "string" &&
    typeof docente.facultad === "string" &&
    typeof docente.dedicacion === "string" &&
    typeof docente.sede === "string" &&
    (programaId === undefined ||
      (typeof programaId === "string" &&
        programaId.length <= 200 &&
        programaValidoParaAdscripcion(programaId, docente.sede, docente.facultad))) &&
    ["En proceso", "Completada"].includes(String(value.estado)) &&
    Array.isArray(value.formacion) &&
    Array.isArray(value.experiencia) &&
    Array.isArray(value.productividad) &&
    Array.isArray(value.bitacora) &&
    typeof value.comentario === "string" &&
    typeof value.reglasVersion === "string" &&
    typeof value.valorPunto === "number" &&
    typeof value.creado === "string" &&
    (value.numeroValoracion === undefined ||
      (typeof value.numeroValoracion === "number" && Number.isSafeInteger(value.numeroValoracion) && value.numeroValoracion > 0)) &&
    (value.historial === undefined || (Array.isArray(value.historial) &&
      value.historial.every((h) => isRecord(h) && Number.isSafeInteger(h.numero)))) &&
    (value.cierreId === undefined || typeof value.cierreId === "string") &&
    (value.fechaCierre === undefined || typeof value.fechaCierre === "string") &&
    (value.fechaCorte === undefined || typeof value.fechaCorte === "string") &&
    (value.parametrosConfigVersion === undefined || typeof value.parametrosConfigVersion === "string") &&
    (value.categoriaUniversidadOficial === undefined ||
      value.categoriaUniversidadOficial === "" ||
      CATEGORIAS.includes(value.categoriaUniversidadOficial as Categoria)) &&
    (value.pasosCompletados === undefined ||
      (Array.isArray(value.pasosCompletados) &&
        value.pasosCompletados.every((step) => Number.isInteger(step) && step >= 0 && step <= 4)))
  );
}

export function esReintentoDeCierre(
  existente: Pick<Expediente, "cierreId" | "estado">,
  entrante: Pick<Expediente, "cierreId" | "estado">,
): boolean {
  return (
    existente.estado === "Completada" &&
    entrante.estado === "Completada" &&
    Boolean(entrante.cierreId) &&
    existente.cierreId === entrante.cierreId
  );
}

export function stripStoredFields(expediente: StoredExpediente): Expediente {
  const publicExpediente = { ...expediente } as Expediente & {
    _id?: ObjectId;
    propietarioId?: string;
    dependencia?: string;
    actualizado?: string;
  };
  delete publicExpediente._id;
  delete publicExpediente.propietarioId;
  delete publicExpediente.dependencia;
  delete publicExpediente.actualizado;
  return publicExpediente;
}

// Genera el id de un expediente nuevo de forma ATÓMICA (findOneAndUpdate con
// $inc). Evita colisiones entre usuarios que crean expedientes en paralelo y
// elimina la dependencia de un `max()` calculado en el cliente.
export function generarIdExpediente(secuencia: number): string {
  const anio = new Date().getFullYear();
  return `VAL-${anio}-${String(secuencia).padStart(4, "0")}`;
}

export async function siguienteSecuenciaServidor(
  db: Db,
  collectionName = DEFAULT_EXPEDIENTES_COLLECTION,
): Promise<number> {
  const counterId =
    collectionName === DEFAULT_EXPEDIENTES_COLLECTION
      ? "expediente"
      : `expediente:${collectionName}`;
  const counter = await db
    .collection<{ _id: string; seq: number }>("contadores")
    .findOneAndUpdate(
      { _id: counterId },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return counter?.seq ?? 1;
}

// ---------------------------------------------------------------------------
// Acceso por rol (Plan C): jerarquía explícita.
//   - Digitador: ve solo los expedientes que creó (propietarioId).
//   - Administrador: ve todos los expedientes de su dependencia.
// Extraído como función pura para poder testearlo sin MongoDB.
// ---------------------------------------------------------------------------

export type UsuarioAcceso = {
  id: string;
  role: string;
  dependencia: string;
};

export function filtroVisibilidad(
  user: UsuarioAcceso,
): { propietarioId: string } | { dependencia: string } {
  return user.role === "Administrador"
    ? { dependencia: user.dependencia }
    : { propietarioId: user.id };
}

export function puedeAcceder(
  user: UsuarioAcceso,
  doc: { propietarioId: string; dependencia: string },
): boolean {
  if (user.role === "Administrador") return doc.dependencia === user.dependencia;
  return doc.propietarioId === user.id;
}

// ---------------------------------------------------------------------------
// Auditoría administrativa.
//
// El Administrador edita expedientes que NO le pertenecen, así que su rastro no
// puede depender de que el cliente se acuerde de escribirlo: un cliente
// modificado podría omitir la entrada o inyectar una falsa. Por eso el servidor
// descarta la bitácora enviada en esos PUT y firma él mismo la entrada, con la
// identidad tomada de la sesión y un resumen calculado sobre los datos reales.
// ---------------------------------------------------------------------------

const CAMPOS_DOCENTE: [string, keyof Expediente["docente"]][] = [
  ["Nombre", "nombre"],
  ["Identificación", "identificacion"],
  ["Facultad", "facultad"],
  ["Sede", "sede"],
  ["Programa de adscripción", "programaId"],
  ["Dedicación", "dedicacion"],
];

function texto(valor: unknown): string {
  return typeof valor === "string" && valor.trim() ? valor : "—";
}

// Formato dd/mm/aaaa hh:mm, igual al que usa el cliente en la bitácora.
export function fechaBitacora(fecha: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

export function resumenCambios(anterior: Expediente, siguiente: Expediente): string[] {
  const cambios: string[] = [];

  for (const [etiqueta, campo] of CAMPOS_DOCENTE) {
    const antes = texto(anterior.docente[campo]);
    const despues = texto(siguiente.docente[campo]);
    if (antes !== despues) cambios.push(`${etiqueta}: "${antes}" → "${despues}"`);
  }

  const grupos: [string, "formacion" | "experiencia" | "productividad"][] = [
    ["Formación", "formacion"],
    ["Experiencia", "experiencia"],
    ["Productividad", "productividad"],
  ];
  for (const [etiqueta, campo] of grupos) {
    const antes = anterior[campo];
    const despues = siguiente[campo];
    if (antes.length !== despues.length) {
      cambios.push(`${etiqueta}: ${antes.length} → ${despues.length} registros`);
    } else if (JSON.stringify(antes) !== JSON.stringify(despues)) {
      cambios.push(`${etiqueta}: registros modificados`);
    }
  }

  if (texto(anterior.comentario) !== texto(siguiente.comentario)) {
    cambios.push("Observación interna actualizada");
  }

  return cambios;
}

export function auditoriaAdministrativa(
  actorNombre: string,
  anterior: Expediente,
  siguiente: Expediente,
  fecha: Date = new Date(),
): BitacoraEntry {
  const cambios = resumenCambios(anterior, siguiente);
  const finaliza = anterior.estado !== "Completada" && siguiente.estado === "Completada";
  const reabre = anterior.estado === "Completada" && siguiente.estado !== "Completada";

  const accion = finaliza
    ? "Finalización de la valoración (administración)"
    : reabre
      ? "Reapertura de la valoración (administración)"
      : cambios.length > 0
        ? "Corrección administrativa"
        : "Revisión administrativa";

  return {
    usuario: actorNombre,
    rol: "Administrador",
    fecha: fechaBitacora(fecha),
    accion,
    elemento: "Expediente",
    detalle:
      cambios.length > 0
        ? cambios.join(" | ")
        : "Sin cambios en los campos auditados.",
  };
}
