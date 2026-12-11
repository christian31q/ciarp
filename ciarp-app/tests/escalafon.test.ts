import { describe, expect, it } from "vitest";
import { DEFAULT_CRITERIOS_ESCALAFON, evaluarEscalafon } from "@/src/lib/escalafon";

describe("evaluarEscalafon (Artículo 42 y Decreto 1279)", () => {
  const sinExp = { docenciaDireccion: 0, profesional: 0, investigacion: 0, total: 0 };

  it("devuelve No asignado ('') sin pregrado o sin experiencia requerida", () => {
    expect(
      evaluarEscalafon({
        formacionValida: [],
        aniosTC: { docenciaDireccion: 2, profesional: 0, investigacion: 0, total: 2 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("");

    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: sinExp,
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("");
  });

  it("asigna Profesor Auxiliar por cada alternativa válida del Artículo 42", () => {
    // 1 año TC docencia/dirección (o 2 años MT = 1 año TC)
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: { docenciaDireccion: 1, profesional: 0, investigacion: 0, total: 1 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Auxiliar");

    // 1 año MT docencia (0.5 TC) no alcanza
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: { docenciaDireccion: 0.5, profesional: 0, investigacion: 0, total: 0.5 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("");

    // 2 años profesional calificada
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: { docenciaDireccion: 0, profesional: 2, investigacion: 0, total: 2 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Auxiliar");

    // 1 año investigación
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: { docenciaDireccion: 0, profesional: 0, investigacion: 1, total: 1 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Auxiliar");

    // Verificación manual Decreto 1495 de 2002 (profesor militar 4ta categoría)
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: sinExp,
        productosVigentesCount: 0,
        verificacionesManuales: { "aux-militar": true },
      }).categoriaAsignada,
    ).toBe("Profesor Auxiliar");
  });

  it("escala hasta Asistente, Asociado y Titular al cumplir requisitos", () => {
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }, { nivel: "Maestría" }],
        aniosTC: { docenciaDireccion: 2, profesional: 0, investigacion: 0, total: 2 },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Asistente");

    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }, { nivel: "Maestría" }],
        aniosTC: { docenciaDireccion: 4, profesional: 0, investigacion: 0, total: 4 },
        productosVigentesCount: 1,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Asociado");

    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }, { nivel: "Doctorado" }],
        aniosTC: { docenciaDireccion: 4, profesional: 0, investigacion: 4, total: 8 },
        productosVigentesCount: 2,
        verificacionesManuales: {},
      }).categoriaAsignada,
    ).toBe("Profesor Titular");
  });

  it("permite personalizar criterios editados desde Administración", () => {
    const custom = structuredClone(DEFAULT_CRITERIOS_ESCALAFON);
    const tit = custom.find((c) => c.categoria === "Profesor Titular")!;
    tit.criterios = tit.criterios.map((c) =>
      c.id === "tit-exp-total" ? { ...c, minimo: 10 } : c,
    );
    expect(
      evaluarEscalafon(
        {
          formacionValida: [{ nivel: "Pregrado" }, { nivel: "Doctorado" }],
          aniosTC: { docenciaDireccion: 4, profesional: 0, investigacion: 4, total: 8 },
          productosVigentesCount: 2,
          verificacionesManuales: {},
        },
        custom,
      ).categoriaAsignada,
    ).toBe("Profesor Asociado");
  });
});
