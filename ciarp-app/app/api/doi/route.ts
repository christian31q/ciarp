import { lookupDoi } from "@/lib/doi";
import { getCurrentUser } from "@/lib/server-auth";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const doi = new URL(request.url).searchParams.get("doi") ?? "";
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return Response.json(
        { error: "No autenticado" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    if (!doi.trim()) {
      return Response.json(
        {
          found: false,
          reason: "invalid_format",
          error: "Ingrese un DOI para buscar.",
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const result = await lookupDoi(doi);
    if (result.ok) {
      return Response.json(
        { found: true, data: result.data },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    const status =
      result.reason === "invalid_format"
        ? 400
        : result.reason === "not_found"
          ? 404
          : 502;

    return Response.json(
      {
        found: false,
        reason: result.reason,
        error: result.message,
      },
      { status, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("[doi] Lookup failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      {
        found: false,
        reason: "upstream_error",
        error:
          "No fue posible consultar el servicio de DOI en este momento. Puede intentar nuevamente o diligenciar los campos manualmente.",
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
