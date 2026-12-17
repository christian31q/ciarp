import { getExpedientesCollectionName, getMongoDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import {
  auditoriaAdministrativa,
  esReintentoDeCierre,
  puedeAcceder,
  stripStoredFields,
  validateExpediente,
  type StoredExpediente,
} from "@/lib/expedientes";

type Params = { params: Promise<{ id: string }> };

async function owned(request: Request, id: string) {
  const user = await getCurrentUser(request);
  if (!user) return { response: Response.json({ error: "No autenticado" }, { status: 401 }) };
  const collectionName = getExpedientesCollectionName();
  const doc = await (await getMongoDb())
    .collection<StoredExpediente>(collectionName)
    .findOne({ id });
  if (!doc || !puedeAcceder(user, doc)) {
    return { response: Response.json({ error: "Expediente no encontrado." }, { status: 404 }) };
  }
  return { user, doc, collectionName };
}

export async function GET(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const result = await owned(request, id);
    if ("response" in result) return result.response;
    return Response.json(stripStoredFields(result.doc));
  } catch (error) {
    console.error("[expedientes] Read failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible consultar el expediente." }, { status: 503 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const result = await owned(request, id);
    if ("response" in result) return result.response;
    const body = await request.json().catch(() => null);
    if (!validateExpediente(body) || body.id !== id || !Number.isInteger(body.version)) {
      return Response.json({ error: "Datos de expediente inválidos." }, { status: 400 });
    }
    if (esReintentoDeCierre(result.doc, body)) {
      return Response.json(stripStoredFields(result.doc), { status: 200 });
    }
    if (body.version !== result.doc.version) {
      return Response.json({ error: "El expediente cambió en otra pestaña.", expediente: stripStoredFields(result.doc) }, { status: 409 });
    }

    // Cuando quien escribe no es el dueño (Administrador corrigiendo el
    // expediente de un Digitador), la bitácora la firma el servidor: se descarta
    // la enviada por el cliente y se agrega una entrada con la identidad de la
    // sesión. Así una corrección administrativa no puede quedar sin rastro ni
    // inyectar movimientos falsos. El dueño conserva su bitácora tal cual.
    const esAjeno = result.doc.propietarioId !== result.user.id;
    const bitacora = esAjeno
      ? [
          ...result.doc.bitacora,
          auditoriaAdministrativa(result.user.name, result.doc, body),
        ]
      : body.bitacora;

    const next: StoredExpediente = {
      ...body,
      bitacora,
      propietarioId: result.doc.propietarioId,
      dependencia: result.doc.dependencia,
      version: result.doc.version + 1,
      actualizado: new Date().toISOString(),
    };
    const updated = await (await getMongoDb())
      .collection<StoredExpediente>(result.collectionName)
      .updateOne(
        { id, propietarioId: result.doc.propietarioId, version: result.doc.version },
        { $set: next },
      );
    if (updated.modifiedCount !== 1) {
      return Response.json({ error: "El expediente cambió en otra pestaña." }, { status: 409 });
    }
    return Response.json(stripStoredFields(next));
  } catch (error) {
    console.error("[expedientes] Update failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible actualizar el expediente." }, { status: 503 });
  }
}
