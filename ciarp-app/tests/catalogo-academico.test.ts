import { describe, expect, it } from "vitest";
import {
  CATALOGO_ACADEMICO_VERSION,
  CONTEOS_OFERTA_PORTAL,
  FACULTADES_CATALOGO,
  PROGRAMAS_ACADEMICOS,
  facultadCoincide,
  normalizarBusquedaCatalogo,
  programaPorId,
  programaValidoParaAdscripcion,
  programasParaAdscripcion,
} from "@/src/lib/catalogo-academico";
import { resumenPuntaje, type Expediente } from "@/src/lib/store";

describe("catálogo académico UMNG", () => {
  it("incluye las facultades multicampus y programas formales de las fichas", () => {
    expect(CATALOGO_ACADEMICO_VERSION).toBe("2026-12-17");
    expect(FACULTADES_CATALOGO).toHaveLength(12);
    expect(PROGRAMAS_ACADEMICOS.filter(({ nivel }) =>
      nivel === "Tecnológico" || nivel === "Profesional",
    )).toHaveLength(CONTEOS_OFERTA_PORTAL.pregrados);
    expect(PROGRAMAS_ACADEMICOS.filter(({ nivel }) =>
      nivel === "Especialización" || nivel === "Maestría" || nivel === "Doctorado",
    )).toHaveLength(CONTEOS_OFERTA_PORTAL.posgrados);
    expect(PROGRAMAS_ACADEMICOS.filter(({ nivel }) => nivel === "Especialización"))
      .toHaveLength(CONTEOS_OFERTA_PORTAL.especializaciones);
    expect(PROGRAMAS_ACADEMICOS.filter(({ nivel }) => nivel === "Maestría"))
      .toHaveLength(CONTEOS_OFERTA_PORTAL.maestrias);
    expect(PROGRAMAS_ACADEMICOS.filter(({ nivel }) => nivel === "Doctorado"))
      .toHaveLength(CONTEOS_OFERTA_PORTAL.doctorados);
    expect(PROGRAMAS_ACADEMICOS.filter(({ tipoEspecializacion }) =>
      tipoEspecializacion === "Médico-quirúrgica",
    )).toHaveLength(21);
    expect(PROGRAMAS_ACADEMICOS.filter(({ tipoEspecializacion }) =>
      tipoEspecializacion === "Oncológica",
    )).toHaveLength(4);
  });

  it("filtra Ingeniería en Multimedia por ambas sedes y excluye programas de otra sede", () => {
    expect(programasParaAdscripcion("Sede Calle 100", "Facultad de Ingeniería (Bogotá)")
      .some(({ id }) => id === "ingenieria-en-multimedia")).toBe(true);
    expect(programasParaAdscripcion("Sede Cajicá", "Facultad de Ingeniería (Campus Nueva Granada)")
      .some(({ id }) => id === "ingenieria-en-multimedia")).toBe(true);
    expect(programasParaAdscripcion("Sede Cajicá", "Facultad de Ingeniería (Campus Nueva Granada)")
      .some(({ id }) => id === "ingenieria-en-telecomunicaciones")).toBe(false);
    expect(programasParaAdscripcion("Sede Cajicá", "Facultad de Ciencias Básicas y Aplicadas")
      .some(({ id }) => id === "biologia-aplicada")).toBe(true);
    expect(programasParaAdscripcion("Sede Calle 100", "Facultad de Ciencias Básicas y Aplicadas")
      .some(({ id }) => id === "biologia-aplicada")).toBe(false);
  });

  it("permite elegir FAEDIS y especializaciones médicas desde sus ofertas", () => {
    expect(programasParaAdscripcion("Sede Cajicá", "Facultad de Estudios a Distancia (FAEDIS)")
      .some(({ id }) => id === "administracion-de-empresas-a-distancia")).toBe(true);
    expect(programasParaAdscripcion("Sede Medicina", "Facultad de Medicina y Ciencias de la Salud")
      .some(({ id }) => id === "especializaciones-medicas/anestesiologia")).toBe(true);
  });

  it("resuelve tildes y nombres históricos de facultad sin reescribirlos", () => {
    expect(normalizarBusquedaCatalogo("Biología Aplicada"))
      .toBe(normalizarBusquedaCatalogo("biologia aplicada"));
    expect(facultadCoincide(
      "Facultad de Medicina",
      "Facultad de Medicina y Ciencias de la Salud",
      "Sede Medicina",
    )).toBe(true);
    expect(facultadCoincide(
      "Facultad de Educación",
      "Facultad de Educación y Humanidades",
    )).toBe(true);
    expect(facultadCoincide(
      "Facultad de Ingeniería",
      "Facultad de Ingeniería (Campus Nueva Granada)",
      "Sede Cajicá",
    )).toBe(true);
    expect(facultadCoincide(
      "Facultad de Ciencias Básicas",
      "Facultad de Ciencias Básicas y Aplicadas",
    )).toBe(true);
    expect(facultadCoincide(
      "Facultad de Relaciones Internacionales",
      "Facultad de Relaciones Internacionales, Estrategia y Seguridad (Bogotá)",
      "Sede Calle 100",
    )).toBe(true);
  });

  it("no altera el puntaje al cambiar únicamente la adscripción", () => {
    const expediente = {
      id: "VAL-TEST",
      docente: {
        nombre: "Docente",
        identificacion: "1",
        facultad: "Facultad de Ingeniería (Bogotá)",
        dedicacion: "Tiempo completo",
        sede: "Sede Calle 100",
        programaId: "ingenieria-en-multimedia",
      },
      categoria: "",
      formacion: [],
      experiencia: [],
      productividad: [],
      comentario: "",
      estado: "En proceso",
      reglasVersion: "v2026.1",
      valorPunto: 20873,
      creado: "2026-01-01",
      bitacora: [],
    } satisfies Expediente;
    const antes = resumenPuntaje(expediente);
    const despues = resumenPuntaje({
      ...expediente,
      docente: {
        ...expediente.docente,
        facultad: "Facultad de Ingeniería (Campus Nueva Granada)",
        sede: "Sede Cajicá",
        programaId: "ingenieria-en-multimedia",
      },
    });

    expect(despues.total).toBe(antes.total);
    expect(despues.formacion).toBe(antes.formacion);
    expect(programaPorId("ingenieria-en-multimedia")?.nivel).toBe("Profesional");
    expect(programaValidoParaAdscripcion(
      "ingenieria-en-multimedia",
      "Sede Cajicá",
      "Facultad de Ingeniería (Campus Nueva Granada)",
    )).toBe(true);
  });
});
