import { describe, expect, it } from "vitest";
import { DEFAULT_CRITERIOS_ESCALAFON, evaluarEscalafon } from "@/src/lib/escalafon";
import { nuevoExpediente, resumenPuntaje, type Experiencia, type Formacion } from "@/src/lib/store";

describe("Escalafón de ingreso · Acuerdo 04 de 2004 de la UMNG", () => {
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

  it("muestra años TC completos sin redondear y conserva la evaluación decimal", () => {
    const evaluarExperienciaProfesional = (profesional: number) => {
      const resultado = evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: { docenciaDireccion: 0, profesional, investigacion: 0, total: profesional },
        productosVigentesCount: 0,
        verificacionesManuales: {},
      });
      return resultado.categorias
        .find((categoria) => categoria.categoria === "Profesor Auxiliar")!
        .items.find((item) => item.criterio.id === "aux-profesional")!;
    };

    expect(evaluarExperienciaProfesional(2.29)).toMatchObject({
      cumple: true,
      detalle: "2 de 2 años TC",
    });
    expect(evaluarExperienciaProfesional(1.99)).toMatchObject({
      cumple: false,
      detalle: "1 de 2 años TC",
    });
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

    // El aval de cuarta categoría por sí solo no acredita el año de docencia.
    expect(
      evaluarEscalafon({
        formacionValida: [{ nivel: "Pregrado" }],
        aniosTC: sinExp,
        productosVigentesCount: 0,
        verificacionesManuales: { "aux-militar": true },
      }).categoriaAsignada,
    ).toBe("");
  });

  const titulo = (nivel: Formacion["nivel"]): Formacion => ({
    id: nivel, nivel, titulo: nivel, institucion: "UMNG", tipo: "", aniosDuracion: 4, fechaGrado: "2009-12-31",
  });
  const periodo = (inicio: string, fin: string, cambios: Partial<Experiencia> = {}): Experiencia => ({
    id: inicio, entidad: "Universidad", nivel: "Docencia universitaria", dedicacion: "Medio tiempo",
    vinculo: "Planta", horas: "20", inicio, fin, ...cambios,
  });
  const pregrado = titulo("Pregrado");
  const posgrado = titulo("Especialización");
  const maestria = titulo("Maestría");
  const doctorado = titulo("Doctorado");
  const evaluar = (formacion: Formacion[], experiencia: Experiencia[], verificacionesEscalafon = {}) =>
    resumenPuntaje({ ...nuevoExpediente(), formacion, experiencia, verificacionesEscalafon });

  it("limita la exención de talento joven al numeral 2 de Auxiliar", () => {
    const exencion = { "aux-talento-joven": true };
    expect(evaluar([], [], exencion).categoriaCalculada).toBe("");
    expect(evaluar([pregrado, doctorado], [], exencion).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado], [], { "aux-talento-joven": false }).categoriaCalculada).toBe("");
    expect(evaluar([{ ...pregrado, lugar: "Exterior", convalidado: "No" }], [], exencion).categoriaCalculada).toBe("");
    expect(evaluar([], [], { ...exencion, "art26-oficial": true }).categoriaCalculada).toBe("Profesor Auxiliar");
  });

  it("art. 42 distingue tiempo completo, medio tiempo, actividad y fecha habilitante", () => {
    const mt = periodo("2010-01-01", "2011-12-31");
    expect(evaluar([pregrado], [mt]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado], [{ ...mt, fin: "2011-12-30" }]).categoriaCalculada).toBe("");
    expect(evaluar([pregrado], [{ ...mt, nivel: "Investigación" }]).categoriaCalculada).toBe("");
    expect(evaluar([pregrado], [{ ...mt, nivel: "Investigación", dedicacion: "Tiempo completo" }]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado], [{ ...mt, nivel: "Profesional calificada (no docente)" }]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado], [{ ...mt, inicio: "2005-01-01", fin: "2010-12-31" }]).categoriaCalculada).toBe("");
  });

  it("art. 43 reconoce especialización y 3 años de docencia o investigación, incluso de medio tiempo", () => {
    const tres = periodo("2010-01-01", "2012-12-31");
    const resultado = evaluar([pregrado, posgrado], [tres]);
    expect(resultado.categoriaCalculada).toBe("Profesor Asistente");
    expect(resultado.experiencia.detalle[0].aniosReconocidosTC).toBe(1.5);
    expect(evaluar([pregrado, posgrado], [{ ...tres, nivel: "Investigación" }]).categoriaCalculada).toBe("Profesor Asistente");
    expect(evaluar([pregrado, posgrado], [{ ...tres, fin: "2012-12-30" }]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado, posgrado], [{ ...tres, nivel: "Dirección académica", educacionSuperior: true }]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado, posgrado], [{ ...tres, nivel: "Profesional calificada (no docente)" }]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado, { ...posgrado, lugar: "Exterior", convalidado: "No" }], [tres]).categoriaCalculada).toBe("Profesor Auxiliar");
  });

  it("art. 44 requiere maestría o doctorado y 8 años docentes o 6 de investigación, sin mínimo de productos", () => {
    const ocho = periodo("2010-01-01", "2017-12-31");
    const seis = periodo("2010-01-01", "2015-12-31", { nivel: "Investigación" });
    expect(evaluar([pregrado, maestria], [ocho]).categoriaCalculada).toBe("Profesor Asociado");
    expect(evaluar([pregrado, doctorado], [seis]).categoriaCalculada).toBe("Profesor Asociado");
    expect(evaluar([pregrado, maestria], [{ ...ocho, fin: "2017-12-30" }]).categoriaCalculada).toBe("Profesor Asistente");
    expect(evaluar([pregrado, maestria], [{ ...seis, fin: "2015-12-30" }]).categoriaCalculada).toBe("Profesor Asistente");
    expect(evaluar([pregrado, posgrado], [ocho]).categoriaCalculada).toBe("Profesor Asistente");
  });

  it("art. 45 cuenta los 5 años de docente investigador dentro de 10 y descarta traslapes y registros excluidos", () => {
    const cinco = periodo("2010-01-01", "2014-12-31", { docenteInvestigador: true, educacionSuperior: true });
    const otros = periodo("2015-01-01", "2019-12-31", { nivel: "Dirección académica", educacionSuperior: true });
    const resultado = evaluar([pregrado, doctorado], [cinco, otros]);
    expect(resultado.categoriaCalculada).toBe("Profesor Titular");
    expect(resultado.categoria).toBe(96);
    expect(evaluar([pregrado, maestria], [cinco, otros]).categoriaCalculada).not.toBe("Profesor Titular");
    for (const variacion of [
      { ...otros, inicio: "2014-01-01", fin: "2018-12-31" },
      { ...otros, fin: "2019-12-30" },
      { ...otros, educacionSuperior: false },
      { ...otros, estadoRevision: "reemplazado" as const },
      { ...otros, estadoRevision: "no_tenido_en_cuenta" as const },
      { ...otros, dedicacion: "Horas semanales" as const },
    ]) {
      expect(evaluar([pregrado, doctorado], [cinco, variacion]).categoriaCalculada).not.toBe("Profesor Titular");
    }
    const diez = periodo("2010-01-01", "2019-12-31");
    expect(evaluar([pregrado, doctorado], [diez]).categoriaCalculada).toBe("Profesor Asociado");
    const corto = { ...cinco, id: "investigador", fin: "2014-12-30" };
    expect(evaluar([pregrado, doctorado], [diez, corto]).categoriaCalculada).toBe("Profesor Asociado");
    expect(evaluar([pregrado, doctorado], [diez, corto, { ...corto, id: "duplicado" }]).categoriaCalculada).toBe("Profesor Asociado");
  });

  it.each([
    ["aux-militar", 1, [pregrado], "Profesor Auxiliar"],
    ["asis-militar", 3, [pregrado, posgrado], "Profesor Asistente"],
    ["asoc-militar", 8, [pregrado, maestria], "Profesor Asociado"],
    ["tit-militar", 10, [pregrado, doctorado], "Profesor Titular"],
  ] as const)("%s exige tanto la acreditación como los años registrados", (id, minimo, formacion, categoria) => {
    const aval = { [id]: true };
    const militar = periodo("2010-01-01", `${2009 + minimo}-12-31`, {
      docenciaMilitar: true, dedicacion: "Tiempo completo", horas: "40",
    });
    const incompleto = { ...militar, fin: `${2009 + minimo}-12-30` };
    expect(evaluar([...formacion], [], aval).categoriaCalculada).toBe("");
    expect(evaluar([...formacion], [militar]).categoriaCalculada).toBe("");
    expect(evaluar([...formacion], [incompleto, { ...incompleto, id: "duplicado" }], aval).categoriaCalculada).toBe("");
    expect(evaluar([...formacion], [{ ...militar, estadoRevision: "no_tenido_en_cuenta" }], aval).categoriaCalculada).toBe("");
    expect(evaluar([...formacion], [militar], aval).categoriaCalculada).toBe(categoria);
    const medio = { ...militar, dedicacion: "Medio tiempo" as const, horas: "20" };
    expect(evaluar([...formacion], [medio], aval).categoriaCalculada).toBe(minimo <= 3 ? "" : categoria);
  });

  it("acumula tramos militares separados y exige la formación de la vía militar", () => {
    const uno = periodo("2010-01-01", "2013-12-31", { docenciaMilitar: true });
    const dos = periodo("2015-01-01", "2018-12-31", { docenciaMilitar: true });
    const aval = { "asoc-militar": true };
    expect(evaluar([pregrado, maestria], [uno, dos], aval).categoriaCalculada).toBe("Profesor Asociado");
    expect(evaluar([pregrado, doctorado], [uno, dos], aval).categoriaCalculada).toBe("");
    const civil = { ...dos, docenciaMilitar: false, educacionSuperior: false };
    const resultado = evaluar([pregrado, maestria], [uno, civil], aval);
    const opcion = resultado.escalafon.categorias.flatMap((cat) => cat.items)
      .find((item) => item.criterio.id === "asoc-militar");
    expect(opcion).toMatchObject({ acreditado: true, cumple: false });
    expect(opcion?.detalle).toContain("4 de 8 años");
  });

  it("vuelve a calcular los años de casillas militares guardadas en plantillas anteriores", () => {
    const anterior = structuredClone(DEFAULT_CRITERIOS_ESCALAFON);
    const militar = anterior[0].criterios.find((c) => c.id === "aux-militar")!;
    militar.tipo = "manual";
    delete militar.minimo;
    expect(resumenPuntaje({
      ...nuevoExpediente(),
      formacion: [pregrado],
      verificacionesEscalafon: { "aux-militar": true },
    }, anterior).categoriaCalculada).toBe("");
  });

  it("permite personalizar criterios editados desde Administración", () => {
    const custom = structuredClone(DEFAULT_CRITERIOS_ESCALAFON);
    const asociado = custom.find((c) => c.categoria === "Profesor Asociado")!;
    const requisito = asociado.criterios.find((c) => c.id === "asoc-exp-docencia")!;
    requisito.minimo = 9;
    const expediente = {
      ...nuevoExpediente(),
      formacion: [pregrado, maestria],
      experiencia: [periodo("2010-01-01", "2017-12-31")],
    };
    expect(resumenPuntaje(expediente, custom).categoriaCalculada).toBe("Profesor Asistente");
    expect(resumenPuntaje(expediente).categoriaCalculada).toBe("Profesor Asociado");
  });

  it("considera Dirección académica como educación superior por defecto salvo exclusión explícita", () => {
    const dirUnAnio = periodo("2010-01-01", "2010-12-31", {
      nivel: "Dirección académica",
      dedicacion: "Tiempo completo",
      horas: "40",
    });
    expect(evaluar([pregrado], [dirUnAnio]).categoriaCalculada).toBe("Profesor Auxiliar");
    expect(evaluar([pregrado], [{ ...dirUnAnio, educacionSuperior: false }]).categoriaCalculada).toBe("");

    const cincoInv = periodo("2010-01-01", "2014-12-31", {
      docenteInvestigador: true,
      educacionSuperior: true,
    });
    const cincoDir = periodo("2015-01-01", "2019-12-31", {
      nivel: "Dirección académica",
    });
    expect(evaluar([pregrado, doctorado], [cincoInv, cincoDir]).categoriaCalculada).toBe("Profesor Titular");
    expect(evaluar([pregrado, doctorado], [cincoInv, { ...cincoDir, educacionSuperior: false }]).categoriaCalculada).not.toBe("Profesor Titular");
  });

  it("evalúa sin error de redondeo contratos bimestrales no contiguos en arts. 42 y 43", () => {
    const seisBimestres = [
      periodo("2015-01-01", "2015-02-28", { dedicacion: "Tiempo completo", horas: "40" }),
      periodo("2015-04-01", "2015-05-31", { dedicacion: "Tiempo completo", horas: "40" }),
      periodo("2015-07-01", "2015-08-31", { dedicacion: "Tiempo completo", horas: "40" }),
      periodo("2015-10-01", "2015-11-30", { dedicacion: "Tiempo completo", horas: "40" }),
      periodo("2016-01-01", "2016-02-29", { dedicacion: "Tiempo completo", horas: "40" }),
      periodo("2016-04-01", "2016-05-31", { dedicacion: "Tiempo completo", horas: "40" }),
    ];
    expect(evaluar([pregrado], seisBimestres).categoriaCalculada).toBe("Profesor Auxiliar");

    const dieciochoBimestres = [2015, 2016, 2017].flatMap((anio) => [
      periodo(`${anio}-01-01`, `${anio}-02-${anio % 4 === 0 ? "29" : "28"}`),
      periodo(`${anio}-04-01`, `${anio}-05-31`),
      periodo(`${anio}-07-01`, `${anio}-08-31`),
      periodo(`${anio}-10-01`, `${anio}-11-30`),
      periodo(`${anio + 3}-01-01`, `${anio + 3}-02-${(anio + 3) % 4 === 0 ? "29" : "28"}`),
      periodo(`${anio + 3}-04-01`, `${anio + 3}-05-31`),
    ]);
    expect(evaluar([pregrado, posgrado], dieciochoBimestres).categoriaCalculada).toBe("Profesor Asistente");
  });

  it("exige dedicación mínima en experiencia profesional y detalla vías militares de arts. 43 y 45", () => {
    const profesionalHorasBajas = periodo("2010-01-01", "2011-12-31", {
      nivel: "Profesional calificada (no docente)",
      dedicacion: "Horas semanales",
      horas: "4",
    });
    expect(evaluar([pregrado], [profesionalHorasBajas]).categoriaCalculada).toBe("");

    const profesionalMT = {
      ...profesionalHorasBajas,
      dedicacion: "Medio tiempo" as const,
      horas: "20",
    };
    expect(evaluar([pregrado], [profesionalMT]).categoriaCalculada).toBe("Profesor Auxiliar");

    const espNoDocencia: Formacion = {
      ...posgrado,
      titulo: "Especialización en Alta Gerencia",
    };
    const militarAsistente = periodo("2010-01-01", "2012-12-31", {
      docenciaMilitar: true,
      dedicacion: "Tiempo completo",
      horas: "40",
    });
    const resAsis = evaluar([pregrado, espNoDocencia], [militarAsistente], { "asis-militar": true });
    const itemAsis = resAsis.escalafon.categorias
      .flatMap((cat) => cat.items)
      .find((item) => item.criterio.id === "asis-militar");
    expect(itemAsis?.cumple).toBe(true);
    expect(itemAsis?.detalle).toContain("Verificar que la especialización sea en docencia");

    const militarTitular = periodo("2010-01-01", "2019-12-31", {
      docenciaMilitar: true,
      dedicacion: "Tiempo completo",
      horas: "40",
    });
    const resTit = evaluar([pregrado, maestria], [militarTitular], { "tit-militar": true });
    const itemTit = resTit.escalafon.categorias
      .flatMap((cat) => cat.items)
      .find((item) => item.criterio.id === "tit-militar");
    expect(itemTit?.cumple).toBe(false);
    expect(itemTit?.detalle).toContain("doctorado");
  });

  it("equipara especialización clínica a nivel 2 para Profesor Asociado y reconoce homologación de universidad oficial", () => {
    const espClinica: Formacion = {
      ...posgrado,
      titulo: "Especialización en Cardiología",
      esEspecializacionClinica: true,
    };
    const ochoAniosDoc = periodo("2010-01-01", "2017-12-31");
    expect(evaluar([pregrado, espClinica], [ochoAniosDoc]).categoriaCalculada).toBe("Profesor Asociado");
    expect(evaluar([pregrado, posgrado], [ochoAniosDoc]).categoriaCalculada).toBe("Profesor Asistente");

    const homologado = resumenPuntaje({
      ...nuevoExpediente(),
      formacion: [pregrado],
      categoriaUniversidadOficial: "Profesor Asociado",
    });
    expect(homologado.categoriaCalculada).toBe("Profesor Asociado");
    expect(homologado.categoria).toBe(74);
    expect(
      homologado.escalafon.categorias.find((c) => c.categoria === "Profesor Asociado")
        ?.homologadaUniversidadOficial,
    ).toBe(true);

    const superiorPorMeritos = resumenPuntaje({
      ...nuevoExpediente(),
      formacion: [pregrado, doctorado],
      experiencia: [
        periodo("2010-01-01", "2014-12-31", { docenteInvestigador: true, educacionSuperior: true }),
        periodo("2015-01-01", "2019-12-31", { nivel: "Dirección académica" }),
      ],
      categoriaUniversidadOficial: "Profesor Asistente",
    });
    expect(superiorPorMeritos.categoriaCalculada).toBe("Profesor Titular");
  });
});
