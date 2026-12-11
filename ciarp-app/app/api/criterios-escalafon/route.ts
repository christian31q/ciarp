import { getMongoDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import {
  DEFAULT_CRITERIOS_ESCALAFON,
  validateCriteriosEscalafon,
  type ConfigCategoriaEscalafon,
} from "@/src/lib/escalafon";

const COLLECTION = "criterios_escalafon";
const DOC_ID = "default";

type StoredCriterios = {
  _id: string;
  criterios: ConfigCategoriaEscalafon[];
  actualizado: string;
  actualizadoPor: string;
};

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });

    const db = await getMongoDb();
    const doc = await db.collection<StoredCriterios>(COLLECTION).findOne({ _id: DOC_ID });
    if (!doc || !validateCriteriosEscalafon(doc.criterios)) {
      return Response.json({
        criterios: DEFAULT_CRITERIOS_ESCALAFON,
        personalizado: false,
      });
    }
    return Response.json({
      criterios: doc.criterios,
      personalizado: true,
    });
  } catch (error) {
    console.error("[criterios-escalafon] Read failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: "No fue posible consultar los criterios de escalafón." },
      { status: 503 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    if (user.role !== "Administrador") {
      return Response.json(
        { error: "Solo el Administrador puede modificar los criterios de escalafón." },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => null)) as { criterios?: unknown } | null;
    if (!body || !validateCriteriosEscalafon(body.criterios)) {
      return Response.json(
        { error: "Estructura de criterios de escalafón inválida." },
        { status: 400 },
      );
    }

    const db = await getMongoDb();
    await db.collection<StoredCriterios>(COLLECTION).updateOne(
      { _id: DOC_ID },
      {
        $set: {
          criterios: body.criterios,
          actualizado: new Date().toISOString(),
          actualizadoPor: user.name,
        },
      },
      { upsert: true },
    );

    return Response.json({
      criterios: body.criterios,
      personalizado: true,
    });
  } catch (error) {
    console.error("[criterios-escalafon] Update failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: "No fue posible guardar los criterios de escalafón." },
      { status: 503 },
    );
  }
}
