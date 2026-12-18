import { createHash } from "node:crypto";
import { getMongoDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import {
  DEFAULT_CRITERIOS_ESCALAFON,
  actualizarCriterioMilitar,
  validateCriteriosEscalafon,
  type ConfigCategoriaEscalafon,
} from "@/src/lib/escalafon";

const COLLECTION = "criterios_escalafon";
const DOC_ID = "default";

// Huellas de las cuatro plantillas originales guardadas desde Administración.
// Solo sustituimos coincidencias exactas al leer, sin escribir sobre ajustes locales.
const plantillasAnteriores = new Set([
  "fd0a1b29a4a013a45870adac0a67cc53101516b2917042c2631804fa6c29110d",
  "ac24345d5b4d1f5b55e690a7d4e52db68ebf4d0ea6be58775c90bc1d12ec5a0e",
  "4a9682895f387ce73a462ea838aac83aa0b041d705e1b98a3f342e9f0a0e8b58",
  "c5a7b96825e3b06691b6020821c12ffd18c24c63b08a4248a35e60c5da6d796c",
]);

type StoredCriterios = {
  _id: string;
  criterios: ConfigCategoriaEscalafon[];
  actualizado: string;
  actualizadoPor: string;
};

function actualizarCriterios(cfg: ConfigCategoriaEscalafon) {
  const huella = createHash("sha256").update(JSON.stringify(cfg)).digest("hex");
  if (plantillasAnteriores.has(huella)) {
    return DEFAULT_CRITERIOS_ESCALAFON.find((c) => c.categoria === cfg.categoria) ?? cfg;
  }
  return { ...cfg, criterios: cfg.criterios.map(actualizarCriterioMilitar) };
}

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
      criterios: doc.criterios.map(actualizarCriterios),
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

    const criterios = body.criterios.map(actualizarCriterios);
    const db = await getMongoDb();
    await db.collection<StoredCriterios>(COLLECTION).updateOne(
      { _id: DOC_ID },
      {
        $set: {
          criterios,
          actualizado: new Date().toISOString(),
          actualizadoPor: user.name,
        },
      },
      { upsert: true },
    );

    return Response.json({
      criterios,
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
