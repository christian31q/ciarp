import {
  getExpedientesCollectionName,
  getMongoDb,
  isExpedientesDemoEnabled,
} from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import type { Expediente } from "@/src/lib/store";
import { aplicarPuntoVigente } from "@/lib/valor-punto";
import {
  filtroVisibilidad,
  generarIdExpediente,
  siguienteSecuenciaServidor,
  stripStoredFields,
  validateExpediente,
  type StoredExpediente,
} from "@/lib/expedientes";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    const db = await getMongoDb();
    const docs = await db.collection<StoredExpediente>(getExpedientesCollectionName())
      .find(filtroVisibilidad(user))
      .sort({ actualizado: -1 })
      .toArray();
    return Response.json(docs.map(stripStoredFields), {
      headers: {
        "X-CIARP-Show-Demo-Expedientes": String(isExpedientesDemoEnabled()),
      },
    });
  } catch (error) {
    console.error("[expedientes] List failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible consultar los expedientes." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    // Solo el Digitador crea expedientes. El Administrador audita y corrige los
    // de su dependencia, pero no origina valoraciones (defensa en profundidad:
    // la UI ya oculta la entrada).
    if (user.role !== "Digitador") {
      return Response.json({ error: "No autorizado para crear expedientes." }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    if (!validateExpediente(body)) return Response.json({ error: "Datos de expediente inválidos." }, { status: 400 });

    const db = await getMongoDb();
    const collectionName = getExpedientesCollectionName();
    const collection = db.collection<StoredExpediente>(collectionName);
    await collection.createIndex({ propietarioId: 1, id: 1 }, { unique: true });

    // El id lo asigna el servidor de forma atómica: el `id` que envíe el
    // cliente (borrador o demo clonado) se descarta.
    const secuencia = await siguienteSecuenciaServidor(db, collectionName);
    const id = generarIdExpediente(secuencia);

    // Elimina campos que NO debe controlar el cliente: `_id` (inyección de
    // documento), `esDemo` (un demo clonado pasa a ser real) y `version`.
    const copia = { ...body } as Record<string, unknown>;
    delete copia._id;
    delete copia.esDemo;
    delete copia.version;
    const limpio = copia as unknown as Expediente;
    await aplicarPuntoVigente(db, limpio);

    const now = new Date().toISOString();
    const stored: StoredExpediente = {
      ...limpio,
      id,
      propietarioId: user.id,
      dependencia: user.dependencia,
      version: 1,
      actualizado: now,
    };

    try {
      await collection.insertOne(stored);
    } catch (error) {
      // Colisión teóricamente imposible (el contador es atómico), pero se
      // reintenta una vez por seguridad.
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        const retrySec = await siguienteSecuenciaServidor(db, collectionName);
        const retryId = generarIdExpediente(retrySec);
        await collection.insertOne({ ...stored, id: retryId });
        return Response.json(stripStoredFields({ ...stored, id: retryId }), { status: 201 });
      }
      throw error;
    }

    return Response.json(stripStoredFields(stored), { status: 201 });
  } catch (error) {
    console.error("[expedientes] Create failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible crear el expediente." }, { status: 503 });
  }
}
