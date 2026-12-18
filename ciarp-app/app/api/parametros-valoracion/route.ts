import { getMongoDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import { coleccionParametros, valoresValidos } from "@/lib/valor-punto";
import {
  DEFAULT_PARAMETROS_VALORACION,
  type ParametrosValoracion,
} from "@/src/lib/rules";

const DOC_ID = "default";

type ParametrosCompatibles = Omit<ParametrosValoracion, "valoresPunto"> & { valoresPunto?: Record<string, number> };

function valid(value: unknown): value is ParametrosCompatibles {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const keys = [
    "tituloPregrado",
    "maxPosgrados",
    "categoriaAuxiliar",
    "categoriaAsistente",
    "categoriaAsociado",
    "categoriaTitular",
    "topeProductividadTitular",
  ] as const;
  return keys.every((key) => typeof v[key] === "number" && Number.isFinite(v[key]) && (v[key] as number) >= 0)
    && typeof v.version === "string"
    && typeof v.vigencia === "string";
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    const db = await getMongoDb();
    const doc = await coleccionParametros(db).findOne(
      { _id: DOC_ID },
      { projection: { _id: 0, actualizado: 0, actualizadoPor: 0 } },
    );
    if (!doc || !valid(doc)) {
      return Response.json({ parametros: DEFAULT_PARAMETROS_VALORACION, personalizado: false });
    }
    const parametros = {
      ...doc,
      valoresPunto: { ...DEFAULT_PARAMETROS_VALORACION.valoresPunto, ...doc.valoresPunto },
    };
    return Response.json({ parametros, personalizado: true });
  } catch (error) {
    console.error("[parametros-valoracion] Read failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible consultar los parámetros." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    if (user.role !== "Administrador") {
      return Response.json({ error: "Solo el Administrador puede modificar los parámetros." }, { status: 403 });
    }
    const body = await request.json().catch(() => null) as { parametros?: unknown } | null;
    if (!body || !valid(body.parametros)) {
      return Response.json({ error: "Parámetros de valoración inválidos." }, { status: 400 });
    }
    const incoming = body.parametros;
    if (incoming.valoresPunto !== undefined && !valoresValidos(incoming.valoresPunto)) {
      return Response.json({ error: "Indica un año de cuatro cifras y un valor positivo en pesos enteros." }, { status: 400 });
    }
    const collection = coleccionParametros(await getMongoDb());
    const actual = await collection.findOne({ _id: DOC_ID });
    const conflicto = () => Response.json({ error: "Los parámetros cambiaron. Recarga la página antes de guardar." }, { status: 409 });
    if (actual && actual.version !== incoming.version) return conflicto();
    const parametros: ParametrosValoracion = {
      vigencia: incoming.vigencia,
      tituloPregrado: incoming.tituloPregrado,
      maxPosgrados: incoming.maxPosgrados,
      categoriaAuxiliar: incoming.categoriaAuxiliar,
      categoriaAsistente: incoming.categoriaAsistente,
      categoriaAsociado: incoming.categoriaAsociado,
      categoriaTitular: incoming.categoriaTitular,
      topeProductividadTitular: incoming.topeProductividadTitular,
      valoresPunto: {
        ...DEFAULT_PARAMETROS_VALORACION.valoresPunto,
        ...actual?.valoresPunto,
        ...incoming.valoresPunto,
      },
      version: `parametros-v${Date.now()}`,
    };
    const resultado = await collection.updateOne(
      { _id: DOC_ID, version: actual?.version ?? { $exists: false } },
      {
        $set: {
          ...parametros,
          actualizado: new Date().toISOString(),
          actualizadoPor: user.name,
        },
      },
      { upsert: !actual },
    );
    if (!resultado.matchedCount && !resultado.upsertedCount) return conflicto();
    return Response.json({ parametros, personalizado: true });
  } catch (error) {
    console.error("[parametros-valoracion] Update failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible guardar los parámetros." }, { status: 503 });
  }
}
