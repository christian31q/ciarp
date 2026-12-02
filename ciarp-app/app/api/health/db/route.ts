import { getMongoDb } from "@/lib/mongodb";

// Comprobación usada para verificar que la base de datos está disponible en el
// despliegue. Falla rápido (serverSelectionTimeoutMS en lib/mongodb.ts) para no
// consumir el tiempo completo de la función serverless.
export async function GET() {
  const inicio = Date.now();

  try {
    await (await getMongoDb()).command({ ping: 1 });

    return Response.json(
      { ok: true, latencyMs: Date.now() - inicio },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[db health] MongoDB ping failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });

    return Response.json(
      { ok: false, error: "Database unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
