// ---------------------------------------------------------------------------
// Consulta y normalización de metadatos bibliográficos por DOI.
// Utiliza una cadena de respaldo sobre registros académicos públicos:
// Crossref REST API -> DataCite REST API -> DOI.org (CSL-JSON).
// ---------------------------------------------------------------------------

export type DoiSource = "crossref" | "datacite" | "doi.org";
export type FechaPrecision = "day" | "month" | "year";

export interface DoiMetadata {
  doi: string;
  titulo?: string;
  revista?: string;
  fecha?: string;
  fechaPrecision?: FechaPrecision;
  issn?: string;
  autores?: number;
  fuente: DoiSource;
}

export type DoiLookupResult =
  | { ok: true; data: DoiMetadata }
  | {
      ok: false;
      reason: "invalid_format" | "not_found" | "upstream_error";
      message: string;
    };

const DOI_REGEX = /^10\.\d{4,9}\/[^\s?#\\]+$/;
const FETCH_TIMEOUT_MS = 7000;

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeDoi(raw: string): string {
  let s = raw.trim();
  if (!s) return "";

  s = s.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  s = s.replace(/^(?:dx\.)?doi\.org\//i, "");
  s = s.replace(/^doi:\s*/i, "");
  s = s.trim();

  if (/%2f/i.test(s)) {
    try {
      s = decodeURIComponent(s);
    } catch {
      // Mantener la cadena original si el escape está mal formado.
    }
  }

  return s.replace(/[.,;]+$/, "").trim();
}

export function isValidDoiFormat(doi: string): boolean {
  if (!doi || doi.length > 256 || doi.includes("..")) return false;
  return DOI_REGEX.test(doi);
}

export function cleanText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  let text = value.replace(/<[^>]+>/g, " ");
  text = text.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi,
    (entity) => HTML_ENTITIES[entity.toLowerCase()] ?? entity,
  );
  text = text.replace(/\s+/g, " ").trim();
  return text || undefined;
}

export function formatIssn(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/[^0-9xX]/g, "").toUpperCase();
  if (!/^\d{7}[\dX]$/.test(cleaned)) return undefined;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}

function buildDateResult(
  year: number,
  month?: number,
  day?: number,
): { fecha: string; precision: FechaPrecision } | undefined {
  if (!Number.isInteger(year) || year < 1800 || year > 2100) return undefined;

  if (month == null) {
    return { fecha: `${year}-01-01`, precision: "year" };
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) return undefined;

  const mm = String(month).padStart(2, "0");
  if (day == null) {
    return { fecha: `${year}-${mm}-01`, precision: "month" };
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) return undefined;

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return undefined;
  }

  const dd = String(day).padStart(2, "0");
  return { fecha: `${year}-${mm}-${dd}`, precision: "day" };
}

export function parseDateParts(
  parts: unknown,
): { fecha: string; precision: FechaPrecision } | undefined {
  if (!Array.isArray(parts) || parts.length === 0) return undefined;
  const year = Number(parts[0]);
  const month = parts.length >= 2 && parts[1] != null ? Number(parts[1]) : undefined;
  const day = parts.length >= 3 && parts[2] != null ? Number(parts[2]) : undefined;
  return buildDateResult(year, month, day);
}

export function parseIsoDate(
  raw: unknown,
): { fecha: string; precision: FechaPrecision } | undefined {
  if (typeof raw !== "string") return undefined;
  const s = raw.trim();
  const full = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (full) {
    return buildDateResult(Number(full[1]), Number(full[2]), Number(full[3]));
  }
  const ym = /^(\d{4})-(\d{1,2})$/.exec(s);
  if (ym) {
    return buildDateResult(Number(ym[1]), Number(ym[2]));
  }
  const yOnly = /^(\d{4})$/.exec(s);
  if (yOnly) {
    return buildDateResult(Number(yOnly[1]));
  }
  return undefined;
}

function pickBestDateParts(
  candidates: unknown[],
): { fecha: string; precision: FechaPrecision } | undefined {
  const parsed = candidates
    .map((node) =>
      isRecord(node) && Array.isArray(node["date-parts"])
        ? parseDateParts(node["date-parts"][0])
        : undefined,
    )
    .filter((item): item is { fecha: string; precision: FechaPrecision } => item !== undefined);

  return (
    parsed.find((item) => item.precision === "day") ??
    parsed.find((item) => item.precision === "month") ??
    parsed[0]
  );
}

function hasAnyMetadata(meta: Omit<DoiMetadata, "doi" | "fuente">): boolean {
  return Boolean(
    meta.titulo ||
      meta.revista ||
      meta.fecha ||
      meta.issn ||
      (meta.autores !== undefined && meta.autores > 0),
  );
}

function firstString(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

export function parseCrossrefWork(
  payload: unknown,
  fallbackDoi: string,
): DoiMetadata | null {
  if (!isRecord(payload) || !isRecord(payload.message)) return null;
  const msg = payload.message;

  const baseTitle = cleanText(firstString(msg.title));
  const subtitle = cleanText(firstString(msg.subtitle));
  const titulo =
    baseTitle && subtitle && !baseTitle.toLowerCase().includes(subtitle.toLowerCase())
      ? `${baseTitle}: ${subtitle}`
      : baseTitle;

  const revista =
    cleanText(firstString(msg["container-title"])) ??
    cleanText(firstString(msg["short-container-title"]));

  const dateResult =
    pickBestDateParts([
      msg["published-print"],
      msg["published-online"],
      msg.published,
      msg.issued,
    ]) ?? pickBestDateParts([msg.created]);

  let issn: string | undefined;
  if (Array.isArray(msg["issn-type"])) {
    const preferred =
      msg["issn-type"].find(
        (x) => isRecord(x) && (x.type === "electronic" || x.type === "print"),
      ) ?? msg["issn-type"][0];
    if (isRecord(preferred)) {
      issn = formatIssn(preferred.value);
    }
  }
  if (!issn && Array.isArray(msg.ISSN)) {
    issn = formatIssn(msg.ISSN[0]);
  }

  const autores =
    Array.isArray(msg.author) && msg.author.length > 0 ? msg.author.length : undefined;

  const fields = {
    titulo,
    revista,
    fecha: dateResult?.fecha,
    fechaPrecision: dateResult?.precision,
    issn,
    autores,
  };
  if (!hasAnyMetadata(fields)) return null;

  const doi =
    typeof msg.DOI === "string" && msg.DOI.trim()
      ? normalizeDoi(msg.DOI) || fallbackDoi
      : fallbackDoi;

  return { doi, ...fields, fuente: "crossref" };
}

export function parseDataciteDoi(
  payload: unknown,
  fallbackDoi: string,
): DoiMetadata | null {
  if (!isRecord(payload) || !isRecord(payload.data) || !isRecord(payload.data.attributes)) {
    return null;
  }
  const attrs = payload.data.attributes;

  const firstTitle = Array.isArray(attrs.titles) ? attrs.titles[0] : undefined;
  const titulo = isRecord(firstTitle) ? cleanText(firstTitle.title) : undefined;

  const container = isRecord(attrs.container) ? attrs.container : undefined;
  const publisherName =
    typeof attrs.publisher === "string"
      ? attrs.publisher
      : isRecord(attrs.publisher)
        ? attrs.publisher.name
        : undefined;
  const revista = cleanText(container?.title) ?? cleanText(publisherName);

  let dateResult: { fecha: string; precision: FechaPrecision } | undefined;
  if (Array.isArray(attrs.dates)) {
    const priorities = ["Issued", "Available", "Created"];
    for (const dateType of priorities) {
      const match = attrs.dates.find(
        (d) => isRecord(d) && d.dateType === dateType && typeof d.date === "string",
      );
      if (isRecord(match)) {
        dateResult = parseIsoDate(match.date);
        if (dateResult) break;
      }
    }
  }
  if (!dateResult && attrs.publicationYear != null) {
    dateResult = buildDateResult(Number(attrs.publicationYear));
  }

  const issn =
    container?.identifierType === "ISSN" ? formatIssn(container.identifier) : undefined;

  const autores =
    Array.isArray(attrs.creators) && attrs.creators.length > 0
      ? attrs.creators.length
      : undefined;

  const fields = {
    titulo,
    revista,
    fecha: dateResult?.fecha,
    fechaPrecision: dateResult?.precision,
    issn,
    autores,
  };
  if (!hasAnyMetadata(fields)) return null;

  const doi =
    typeof attrs.doi === "string" && attrs.doi.trim()
      ? normalizeDoi(attrs.doi) || fallbackDoi
      : fallbackDoi;

  return { doi, ...fields, fuente: "datacite" };
}

export function parseCslJson(
  payload: unknown,
  fallbackDoi: string,
): DoiMetadata | null {
  if (!isRecord(payload)) return null;

  const titulo = cleanText(firstString(payload.title));
  const revista =
    cleanText(firstString(payload["container-title"])) ??
    cleanText(firstString(payload["container-title-short"]));
  const dateResult = pickBestDateParts([payload.issued, payload.published]);
  const issn = formatIssn(firstString(payload.ISSN));
  const autores =
    Array.isArray(payload.author) && payload.author.length > 0
      ? payload.author.length
      : undefined;

  const fields = {
    titulo,
    revista,
    fecha: dateResult?.fecha,
    fechaPrecision: dateResult?.precision,
    issn,
    autores,
  };
  if (!hasAnyMetadata(fields)) return null;

  const doi =
    typeof payload.DOI === "string" && payload.DOI.trim()
      ? normalizeDoi(payload.DOI) || fallbackDoi
      : fallbackDoi;

  return { doi, ...fields, fuente: "doi.org" };
}

interface DoiProvider {
  url: (doi: string) => string;
  accept: string;
  parse: (payload: unknown, fallbackDoi: string) => DoiMetadata | null;
}

const PROVIDERS: DoiProvider[] = [
  {
    url: (doi) => `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
    accept: "application/json",
    parse: parseCrossrefWork,
  },
  {
    url: (doi) => `https://api.datacite.org/dois/${encodeURIComponent(doi)}`,
    accept: "application/vnd.api+json, application/json",
    parse: parseDataciteDoi,
  },
  {
    url: (doi) => `https://doi.org/${encodeURIComponent(doi)}`,
    accept: "application/vnd.citationstyles.csl+json",
    parse: parseCslJson,
  },
];

export async function lookupDoi(
  rawDoi: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DoiLookupResult> {
  const doi = normalizeDoi(rawDoi);
  if (!isValidDoiFormat(doi)) {
    return {
      ok: false,
      reason: "invalid_format",
      message: "El formato del DOI no es válido. Ejemplo: 10.1000/xyz123",
    };
  }

  const contactEmail = process.env.DOI_CONTACT_EMAIL || "ciarp@unimilitar.edu.co";
  const userAgent = `CIARP-UMNG/1.0 (mailto:${contactEmail})`;
  let hadUpstreamError = false;

  for (const provider of PROVIDERS) {
    try {
      const response = await fetchImpl(provider.url(doi), {
        headers: {
          Accept: provider.accept,
          "User-Agent": userAgent,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (response.status === 404 || response.status === 400) {
        continue;
      }
      if (!response.ok) {
        hadUpstreamError = true;
        continue;
      }

      const payload: unknown = await response.json().catch(() => null);
      const parsed = provider.parse(payload, doi);
      if (parsed) {
        return { ok: true, data: parsed };
      }
    } catch {
      hadUpstreamError = true;
    }
  }

  if (hadUpstreamError) {
    return {
      ok: false,
      reason: "upstream_error",
      message:
        "No fue posible consultar el servicio de DOI en este momento. Puede intentar nuevamente o diligenciar los campos manualmente.",
    };
  }

  return {
    ok: false,
    reason: "not_found",
    message:
      "No se encontró información para este DOI. Por favor, diligencie los campos manualmente.",
  };
}
