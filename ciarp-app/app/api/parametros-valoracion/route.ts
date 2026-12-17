import { getMongoDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/server-auth";
import {
  DEFAULT_PARAMETROS_VALORACION,
  type ParametrosValoracion,
} from "@/src/lib/rules";

const COLLECTION = "parametros_valoracion";
const DOC_ID = "default";

type StoredParametros = ParametrosValoracion & {
  actualizado: string;
  actualizadoPor: string;
};

function valid(value: unknown): value is ParametrosValoracion {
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
    const doc = await db.collection<StoredParametros>(COLLECTION).findOne({ _id: DOC_ID } as never);
    if (!doc || !valid(doc)) {
      return Response.json({ parametros: DEFAULT_PARAMETROS_VALORACION, personalizado: false });
    }
    const { actualizado, actualizadoPor, ...parametros } = doc;
    void actualizado;
    void actualizadoPor;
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
    const parametros: ParametrosValoracion = {
      ...incoming,
      version: `parametros-v${Date.now()}`,
    };
    await (await getMongoDb()).collection(COLLECTION).updateOne(
      { _id: DOC_ID } as never,
      {
        $set: {
          ...parametros,
          actualizado: new Date().toISOString(),
          actualizadoPor: user.name,
        },
      },
      { upsert: true },
    );
    return Response.json({ parametros, personalizado: true });
  } catch (error) {
    console.error("[parametros-valoracion] Update failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible guardar los parámetros." }, { status: 503 });
  }
}
