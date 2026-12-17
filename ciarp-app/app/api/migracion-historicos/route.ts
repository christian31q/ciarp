import { getExpedientesCollectionName, getMongoDb } from "@/lib/mongodb";
import { diagnosticarHistorico } from "@/lib/migracion-historicos";
import { getCurrentUser } from "@/lib/server-auth";
import type { StoredExpediente } from "@/lib/expedientes";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    if (user.role !== "Administrador") return Response.json({ error: "Solo el Administrador puede revisar la migración." }, { status: 403 });
    const db = await getMongoDb();
    const docs = await db.collection<StoredExpediente>(getExpedientesCollectionName()).find({}).toArray();
    const resultados = docs.flatMap(diagnosticarHistorico);
    const resumen = {
      completar: resultados.filter((r) => r.accion === "completar").length,
      corregir: resultados.filter((r) => r.accion === "corregir").length,
      revisar: resultados.filter((r) => r.accion === "revisar").length,
      sinCambios: resultados.filter((r) => r.accion === "sin-cambios").length,
    };
    return Response.json({ preview: true, resumen, resultados });
  } catch (error) {
    console.error("[migracion-historicos] Preview failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible generar la vista previa." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    if (user.role !== "Administrador") return Response.json({ error: "Solo el Administrador puede aplicar la migración." }, { status: 403 });
    if (process.env.CIARP_MIGRATION_ALLOW_TEST_WRITES !== "true") {
      return Response.json({ error: "La escritura está bloqueada. Configure una base de pruebas aislada." }, { status: 403 });
    }

    const db = await getMongoDb();
    const collectionName = getExpedientesCollectionName();
    const collection = db.collection<StoredExpediente>(collectionName);
    const docs = await collection.find({}).toArray();
    let actualizados = 0;
    for (const doc of docs) {
      const resultados = diagnosticarHistorico(doc);
      let cambio = false;
      const historial = [...(doc.historial ?? [])];
      for (const resultado of resultados) {
        if (!resultado.snapshot || resultado.accion === "sin-cambios") continue;
        if (resultado.accion === "revisar") {
          const i = historial.findIndex((h) => h.numero === resultado.numero);
          const revision = i >= 0 ? { ...historial[i], estadoMigracion: "revision" as const } : resultado.snapshot;
          if (i >= 0) historial[i] = revision;
          else historial.push(revision);
          cambio = true;
        } else {
          const i = historial.findIndex((h) => h.numero === resultado.numero);
          if (i >= 0) historial[i] = resultado.snapshot;
          else historial.push(resultado.snapshot);
          cambio = true;
        }
      }
      if (cambio) {
        await collection.updateOne(
          { id: doc.id, version: doc.version },
          { $set: { historial, version: doc.version + 1 } },
        );
        actualizados++;
      }
    }
    return Response.json({ preview: false, actualizados });
  } catch (error) {
    console.error("[migracion-historicos] Apply failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: "No fue posible aplicar la migración." }, { status: 503 });
  }
}
