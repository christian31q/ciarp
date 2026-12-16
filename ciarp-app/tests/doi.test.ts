import { describe, expect, it, vi } from "vitest";
import {
  cleanText,
  formatIssn,
  isValidDoiFormat,
  lookupDoi,
  normalizeDoi,
  parseCrossrefWork,
  parseCslJson,
  parseDataciteDoi,
} from "@/lib/doi";
import { generarHTMLExpediente } from "@/src/lib/pdf";
import { nuevoExpediente } from "@/src/lib/store";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("normalizeDoi & isValidDoiFormat", () => {
  it("normalizes bare DOIs, URLs, prefixes, trailing punctuation, and encoded slashes", () => {
    expect(normalizeDoi("  10.1038/s41586-020-2649-2. ")).toBe("10.1038/s41586-020-2649-2");
    expect(normalizeDoi("https://doi.org/10.1038/s41586-020-2649-2")).toBe(
      "10.1038/s41586-020-2649-2",
    );
    expect(normalizeDoi("http://dx.doi.org/10.1016/j.compedu.2023.104820;")).toBe(
      "10.1016/j.compedu.2023.104820",
    );
    expect(normalizeDoi("doi: 10.1109/ACCESS.2023.3291000,")).toBe(
      "10.1109/ACCESS.2023.3291000",
    );
    expect(normalizeDoi("10.1000%2Fxyz123")).toBe("10.1000/xyz123");
  });

  it("validates complex valid DOIs and rejects invalid formats", () => {
    expect(isValidDoiFormat("10.1038/s41586-020-2649-2")).toBe(true);
    expect(isValidDoiFormat("10.1002/(SICI)1097-4571(1992)1:1<1::AID>3.0.CO;2-Z")).toBe(true);
    expect(isValidDoiFormat("")).toBe(false);
    expect(isValidDoiFormat("not-a-doi")).toBe(false);
    expect(isValidDoiFormat("10.1000/abc..def")).toBe(false);
    expect(isValidDoiFormat("10.1000/abc?foo=bar")).toBe(false);
    expect(isValidDoiFormat("10.123/short-prefix")).toBe(false);
  });
});

describe("cleanText & formatIssn", () => {
  it("strips JATS/HTML tags and decodes HTML entities", () => {
    expect(cleanText("<i>In silico</i> analysis &amp; optimization<sub>2</sub>")).toBe(
      "In silico analysis & optimization 2",
    );
    expect(cleanText("   ")).toBeUndefined();
  });

  it("formats valid ISSNs and rejects invalid values", () => {
    expect(formatIssn("1234567x")).toBe("1234-567X");
    expect(formatIssn("0123-4567")).toBe("0123-4567");
    expect(formatIssn("12345")).toBeUndefined();
  });
});

describe("provider parsers", () => {
  it("parses a Crossref work payload with JATS tags, partial dates, ISSN, and authors", () => {
    const parsed = parseCrossrefWork(
      {
        message: {
          DOI: "10.1000/test-cr",
          title: ["<i>Machine Learning</i> in Engineering"],
          subtitle: ["A Survey"],
          "container-title": ["Journal of Applied Sciences &amp; Tech"],
          "published-print": { "date-parts": [[2023, 5]] },
          "issn-type": [{ type: "electronic", value: "20452322" }],
          author: [{ given: "Ana", family: "Gómez" }, { given: "Luis", family: "Pérez" }],
        },
      },
      "10.1000/test-cr",
    );

    expect(parsed).toEqual({
      doi: "10.1000/test-cr",
      titulo: "Machine Learning in Engineering: A Survey",
      revista: "Journal of Applied Sciences & Tech",
      fecha: "2023-05-01",
      fechaPrecision: "month",
      issn: "2045-2322",
      autores: 2,
      fuente: "crossref",
    });

    const yearOnly = parseCrossrefWork(
      {
        message: {
          title: ["Year only work"],
          issued: { "date-parts": [[2022]] },
        },
      },
      "10.1000/year-only",
    );
    expect(yearOnly?.fecha).toBe("2022-01-01");
    expect(yearOnly?.fechaPrecision).toBe("year");
  });

  it("parses DataCite payloads including publicationYear and publisher fallback", () => {
    const full = parseDataciteDoi(
      {
        data: {
          attributes: {
            doi: "10.5061/dryad.1234",
            titles: [{ title: "Dataset on Urban Mobility" }],
            container: {
              title: "Dryad Repository",
              identifierType: "ISSN",
              identifier: "12345678",
            },
            dates: [{ dateType: "Issued", date: "2024-03-15" }],
            creators: [{ name: "Investigador 1" }],
          },
        },
      },
      "10.5061/dryad.1234",
    );
    expect(full).toEqual({
      doi: "10.5061/dryad.1234",
      titulo: "Dataset on Urban Mobility",
      revista: "Dryad Repository",
      fecha: "2024-03-15",
      fechaPrecision: "day",
      issn: "1234-5678",
      autores: 1,
      fuente: "datacite",
    });

    const fallback = parseDataciteDoi(
      {
        data: {
          attributes: {
            titles: [{ title: "Preprint Study" }],
            publisher: "Zenodo",
            publicationYear: 2021,
          },
        },
      },
      "10.5281/zenodo.999",
    );
    expect(fallback).toEqual({
      doi: "10.5281/zenodo.999",
      titulo: "Preprint Study",
      revista: "Zenodo",
      fecha: "2021-01-01",
      fechaPrecision: "year",
      issn: undefined,
      autores: undefined,
      fuente: "datacite",
    });
  });

  it("parses CSL-JSON payloads from doi.org", () => {
    const parsed = parseCslJson(
      {
        DOI: "10.1000/csl-1",
        title: "CSL Article Title",
        "container-title": "Revista Colombiana",
        issued: { "date-parts": [[2025, 11, 2]] },
        ISSN: "0120-5609",
        author: [{ family: "A" }, { family: "B" }, { family: "C" }],
      },
      "10.1000/csl-1",
    );

    expect(parsed).toEqual({
      doi: "10.1000/csl-1",
      titulo: "CSL Article Title",
      revista: "Revista Colombiana",
      fecha: "2025-11-02",
      fechaPrecision: "day",
      issn: "0120-5609",
      autores: 3,
      fuente: "doi.org",
    });
  });
});

describe("lookupDoi", () => {
  it("rejects invalid DOI without calling fetch", async () => {
    const fetchMock = vi.fn();
    const res = await lookupDoi("invalid-doi", fetchMock as unknown as typeof fetch);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid_format");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns Crossref data directly when found", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        message: {
          DOI: "10.1000/xyz",
          title: ["Artículo de prueba"],
          "container-title": ["Revista Prueba"],
          "published-print": { "date-parts": [[2024, 2, 10]] },
          ISSN: ["1234-5678"],
          author: [{ family: "Uno" }],
        },
      }),
    );

    const res = await lookupDoi("https://doi.org/10.1000/xyz", fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      ok: true,
      data: {
        doi: "10.1000/xyz",
        titulo: "Artículo de prueba",
        revista: "Revista Prueba",
        fecha: "2024-02-10",
        fechaPrecision: "day",
        issn: "1234-5678",
        autores: 1,
        fuente: "crossref",
      },
    });
  });

  it("falls back from Crossref 404 to DataCite", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            attributes: {
              doi: "10.5281/zenodo.1",
              titles: [{ title: "Software Paper" }],
              publisher: "Zenodo",
              publicationYear: 2023,
            },
          },
        }),
      );

    const res = await lookupDoi("10.5281/zenodo.1", fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.fuente).toBe("datacite");
      expect(res.data.titulo).toBe("Software Paper");
    }
  });

  it("falls back from Crossref and DataCite 404 to doi.org CSL-JSON", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(
        jsonResponse({
          DOI: "10.9999/other",
          title: "Fallback CSL",
          "container-title": "Journal X",
        }),
      );

    const res = await lookupDoi("10.9999/other", fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.fuente).toBe("doi.org");
      expect(res.data.titulo).toBe("Fallback CSL");
    }
  });

  it("returns not_found when all providers return 404", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({}, 404));

    const res = await lookupDoi("10.1000/missing", fetchMock as unknown as typeof fetch);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_found");
  });

  it("returns upstream_error when providers fail with network or 5xx errors", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({}, 500));

    const res = await lookupDoi("10.1000/error", fetchMock as unknown as typeof fetch);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("upstream_error");
  });
});

describe("generarHTMLExpediente productivity title rendering", () => {
  it("renders Título del producto prominently and Revista in metadata, while supporting legacy records", () => {
    const exp = nuevoExpediente();
    exp.productividad = [
      {
        id: "p1",
        tipo: "Artículo",
        titulo: "Optimización heurística en redes logísticas",
        nombre: "Revista Ingeniería e Investigación",
        clasificacion: "A1",
        tipoArticulo: "Artículo completo",
        fecha: "2024-06-01",
        issn: "0120-5609",
        doi: "10.15446/ing.investig.v44n1.10000",
        autores: 2,
        observacion: "Indexada en Publindex",
        requierePares: false,
      },
      {
        id: "p2",
        tipo: "Artículo",
        nombre: "Revista Legacy Sin Título",
        clasificacion: "B",
        tipoArticulo: "Artículo completo",
        fecha: "2020-01-15",
        autores: 1,
        requierePares: false,
      },
    ];

    const html = generarHTMLExpediente(exp, "th");
    expect(html).toContain(
      '<strong>Optimización heurística en redes logísticas</strong><br/><span>Revista Ingeniería e Investigación</span><br/><span class="muted">Artículo · A1',
    );
    expect(html).toContain("<strong>Optimización heurística en redes logísticas:</strong>");
    expect(html).toContain("<strong>Revista Legacy Sin Título</strong>");
  });
});
