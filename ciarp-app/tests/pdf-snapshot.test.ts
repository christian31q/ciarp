import { describe, expect, it, vi } from "vitest";
import { generarHTMLExpediente } from "@/src/lib/pdf";
import { DEFAULT_PARAMETROS_VALORACION } from "@/src/lib/rules";
import {
  nuevoExpediente,
  snapshotValoracion,
  type Expediente,
} from "@/src/lib/store";

function expedienteConCierre(): Expediente {
  const exp = nuevoExpediente();
  const snapshot = {
    numero: 1,
    fecha: "31/10/2026 10:00",
    usuario: "Digitador ficticio",
    categoria: "No asignado",
    puntosCategoria: 0,
    formacion: 178,
    experiencia: 3,
    productividad: 7,
    total: 188,
    registros: { formacion: 1, experiencia: 1, productividad: 1 },
    fechaCierre: "31/10/2026 10:00",
    fechaCorte: "2026-10-31",
    parametrosVersion: "parametros-v37",
    cierreId: "cierre-1",
    estadoMigracion: "completo" as const,
    desglose: {
      formacion: [{
        id: "p1",
        nivel: "Pregrado" as const,
        grupo: "pregrado" as const,
        label: "Pregrado general",
        institucion: "UMNG",
        fecha: "2010-01-01",
        potencial: 178,
        reconocido: 178,
        motivo: null,
      }],
      experiencia: [{
        id: "e1",
        anios: 1,
        duracionCertificada: {
          anios: 1,
          meses: 0,
          dias: 0,
          totalDias: 365,
          decimal: 1,
        },
        diasCertificados: 365,
        diasReconocidos: 365,
        duracionReconocida: {
          anios: 1,
          meses: 0,
          dias: 0,
          totalDias: 365,
          decimal: 1,
        },
        aniosReconocidosTC: 1,
        horasRegistradas: 40,
        horasReconocidas: 40,
        puntos: 3,
        simultanea: false,
        descartadaPorSimultaneidad: false,
        estadoFecha: "valida" as const,
      }],
      productividad: [{ id: "a1", puntos: 7 }],
    },
    registrosDetalle: {
      formacion: [{
        id: "p1",
        nivel: "Pregrado" as const,
        institucion: "UMNG",
        titulo: "Pregrado ficticio",
        tipo: "Universitario",
        tipoPregrado: "Pregrado general" as const,
        aniosDuracion: 5,
        fechaGrado: "2010-01-01",
      }],
      experiencia: [{
        id: "e1",
        entidad: "Entidad ficticia",
        nivel: "Profesional calificada (no docente)" as const,
        vinculo: "Planta",
        dedicacion: "Tiempo completo" as const,
        horas: "40",
        inicio: "2025-11-01",
        fin: "",
        actualmente: true,
      }],
      productividad: [{
        id: "a1",
        tipo: "Libro",
        nombre: "Publicación ficticia",
        autores: 1,
        requierePares: false,
        reconocido: 7,
      }],
    },
    resumenFormacion: {
      reglaAplicada: "Sin posgrados",
      topeCombinacion: 140,
      pregradoReconocido: 178,
      posgradoBruto: 0,
      posgradoReconocido: 0,
      topeGlobal: 140,
    },
  };
  const secondSnapshot = {
    ...snapshot,
    numero: 2,
    fecha: "17/12/2026 10:00",
    formacion: 180,
    total: 190,
    fechaCorte: "2026-12-17",
    parametrosVersion: "parametros-v180",
    desglose: {
      ...snapshot.desglose,
      formacion: snapshot.desglose.formacion.map((item) => ({
        ...item,
        reconocido: 180,
        potencial: 180,
      })),
    },
    resumenFormacion: {
      ...snapshot.resumenFormacion,
      pregradoReconocido: 180,
    },
  };

  return {
    ...exp,
    id: "VAL-TEST-PDF-0001",
    estado: "Completada",
    numeroValoracion: 2,
    fechaCorte: "2026-10-31",
    formacion: [{
      id: "p1",
      nivel: "Pregrado" as const,
      institucion: "UMNG",
      titulo: "Pregrado ficticio",
      tipo: "Universitario",
      tipoPregrado: "Pregrado general" as const,
      aniosDuracion: 5,
      fechaGrado: "2010-01-01",
    }],
    experiencia: [{
      id: "e1",
      entidad: "Entidad ficticia",
      nivel: "Profesional calificada (no docente)" as const,
      vinculo: "Planta",
      dedicacion: "Tiempo completo" as const,
      horas: "40",
      inicio: "2025-11-01",
      fin: "",
      actualmente: true,
    }],
    productividad: [{
      id: "a1",
      tipo: "Libro",
      nombre: "Publicación ficticia",
      autores: 1,
      requierePares: false,
      reconocido: 7,
    }],
    historial: [snapshot, secondSnapshot],
  };
}

describe("exportación desde el snapshot de cierre", () => {
  it("calcula la experiencia vigente usando exactamente la fecha del cierre", () => {
    const exp = expedienteConCierre();
    const snapshot = snapshotValoracion(
      { ...exp, historial: [], estado: "En proceso", fechaCorte: undefined },
      "Digitador ficticio",
      undefined,
      DEFAULT_PARAMETROS_VALORACION,
      "cierre-fecha",
      "31/10/2026 10:00",
      "2026-10-31",
    );
    expect(snapshot.fechaCorte).toBe("2026-10-31");
    expect(snapshot.desglose?.experiencia[0].diasCertificados).toBe(365);
    expect(snapshot.desglose?.experiencia[0].puntos).toBe(3);
  });

  it("mantiene los puntos de las filas y subtotales aunque cambien los parámetros actuales", () => {
    const exp = expedienteConCierre();
    const parametrosActuales = {
      ...DEFAULT_PARAMETROS_VALORACION,
      version: "parametros-v180",
      tituloPregrado: 180,
    };

    for (const variante of ["th", "profesor"] as const) {
      const html = generarHTMLExpediente(exp, variante, undefined, parametrosActuales, 1);
      const filaFormacion = html.match(/<strong>Pregrado ficticio<\/strong>[\s\S]*?<\/tr>/)?.[0];
      expect(filaFormacion).toContain("<strong>178</strong>");
      expect(html).toContain("<td>Formación académica</td><td class=\"num\">178.00</td>");
      if (variante === "th") expect(html).toContain("Pregrado reconocido: 178");
      expect(html).toContain("<td class=\"num\"><strong>3.00</strong></td>");
      expect(html).toContain("<td class=\"num\"><strong>7.00</strong></td>");

      const htmlSecond = generarHTMLExpediente(exp, variante, undefined, parametrosActuales, 2);
      const secondRow = htmlSecond.match(/<strong>Pregrado ficticio<\/strong>[\s\S]*?<\/tr>/)?.[0];
      expect(secondRow).toContain("<strong>180</strong>");
      expect(htmlSecond).toContain("<td>Formación académica</td><td class=\"num\">180.00</td>");
      if (variante === "th") expect(htmlSecond).toContain("Pregrado reconocido: 180");
    }
  });

  it("conserva la etiqueta Actualidad, los puntos y el corte aunque el reloj avance", () => {
    const exp = expedienteConCierre();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-15T12:00:00"));
    try {
      for (const variante of ["th", "profesor"] as const) {
        const html = generarHTMLExpediente(exp, variante, undefined, undefined, 1);
        expect(html).toContain("Actualidad (31/10/2026)");
        expect(html).toContain("1 año");
        expect(html).toContain("<td class=\"num\"><strong>3.00</strong></td>");
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("identifica cuando un histórico antiguo no conservó el detalle", () => {
    const exp = expedienteConCierre();
    const [snapshot] = exp.historial ?? [];
    if (!snapshot) throw new Error("Se requiere el snapshot ficticio.");
    const historicoSinDetalle = { ...snapshot, registrosDetalle: undefined };
    const html = generarHTMLExpediente(
      { ...exp, historial: [historicoSinDetalle] },
      "th",
      undefined,
      undefined,
      1,
    );
    expect(html).toContain("El histórico conserva los totales del cierre");
    expect(html).toContain("Detalle de títulos no disponible en el cierre histórico.");
    expect(html).not.toContain("<strong>Pregrado ficticio</strong>");
  });

  it("incluye programa académico, columna de puntos de categoría y estimativo salarial preliminar", () => {
    const exp = expedienteConCierre();
    exp.docente.programaId = "ingenieria-en-multimedia";
    exp.docente.facultad = "Facultad de Ingeniería (Bogotá)";
    exp.docente.sede = "Sede Calle 100";
    exp.valorPunto = 23924;
    exp.vigenciaPunto = "2026";
    const html = generarHTMLExpediente(exp, "th", undefined, undefined, 2);
    expect(html).toContain("<label>Programa académico</label><span>Ingeniería en Multimedia</span>");
    expect(html).toContain('<th class="num">Pts. categoría</th>');
    expect(html).toContain("Estimativo salarial preliminar");
    expect(html).toContain("Vigencia 2026");
    expect(html).toContain("23.924");
  });

  it("renderiza categoría de universidad oficial y tipo de artículo distinto de completo", () => {
    const exp = expedienteConCierre();
    exp.categoriaUniversidadOficial = "Profesor Asociado";
    exp.productividad = [{
      id: "art-corto",
      tipo: "Artículo",
      tipoArticulo: "Comunicación corta",
      clasificacion: "A1",
      nombre: "Revista Científica",
      titulo: "Hallazgo breve",
      autores: 1,
      requierePares: false,
    }];
    const html = generarHTMLExpediente(
      { ...exp, historial: [] },
      "th",
      undefined,
      DEFAULT_PARAMETROS_VALORACION,
      1,
    );
    expect(html).toContain("<label>Categoría univ. oficial</label><span>Profesor Asociado</span>");
    expect(html).toContain("Artículo · Comunicación corta · A1");
  });
});
