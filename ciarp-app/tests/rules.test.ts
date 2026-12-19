import { describe, expect, it } from "vitest";
import {
  aniosCertificados,
  duracionCalendario,
  diasPeriodo,
  factorAutores,
  aniosEntre,
  motorExperiencia,
  type ExpIntervalo,
} from "@/src/lib/rules";

describe("factorAutores", () => {
  it("no penaliza hasta 3 autores", () => {
    expect(factorAutores(1)).toBe(1);
    expect(factorAutores(3)).toBe(1);
  });

  it("reduce a la mitad entre 4 y 5 autores", () => {
    expect(factorAutores(4)).toBe(0.5);
    expect(factorAutores(5)).toBe(0.5);
  });

  it("divide por (n/2) desde 6 autores", () => {
    expect(factorAutores(6)).toBeCloseTo(1 / 3, 10);
    expect(factorAutores(10)).toBe(0.2);
  });

  it("trata 0 autores como autor único", () => {
    expect(factorAutores(0)).toBe(1);
  });
});

describe("cálculo de periodos", () => {
  it("cuenta el periodo como inclusivo", () => {
    expect(diasPeriodo("2020-01-01", "2020-12-31")).toBe(366); // bisiesto
    expect(diasPeriodo("2021-01-01", "2021-12-31")).toBe(365);
    expect(diasPeriodo("2021-01-01", "2021-01-01")).toBe(1);
  });

  it("devuelve 0 en periodos inválidos o invertidos", () => {
    expect(diasPeriodo("2021-12-31", "2021-01-01")).toBe(0);
    expect(diasPeriodo("", "")).toBe(0);
    expect(diasPeriodo("no-es-fecha", "2021-01-01")).toBe(0);
  });

  it("interpreta un año calendario completo como 1 año", () => {
    expect(duracionCalendario("2020-01-01", "2020-12-31")).toMatchObject({
      anios: 1,
      meses: 0,
      dias: 0,
    });
    expect(aniosEntre("2021-01-01", "2021-12-31")).toBe(1);
  });
});

describe("motorExperiencia", () => {
  const unAnio = { inicio: "2021-01-01", fin: "2021-12-31" };

  it("reconoce el 100 % de las horas cuando no supera el tope de 40 h/semana", () => {
    const r = motorExperiencia(
      [{ id: "a", ...unAnio, horas: 40, nivel: "Investigación" }],
      Infinity,
    );
    expect(r.detalle[0].horasReconocidas).toBe(40);
    expect(r.detalle[0].puntos).toBe(6); // 1 año × (40/40) × 6
    expect(r.hayExceso).toBe(false);
  });

  it("prorratea por horas semanales por debajo del tope", () => {
    const r = motorExperiencia(
      [{ id: "a", ...unAnio, horas: 20, nivel: "Investigación" }],
      Infinity,
    );
    expect(r.detalle[0].puntos).toBe(3); // 1 año × (20/40) × 6
  });

  it("reconoce el 100 % a la experiencia de mayor puntaje en tramos simultáneos", () => {
    const regs: ExpIntervalo[] = [
      { id: "a", ...unAnio, horas: 40, nivel: "Investigación" }, // 6 pts/año
      { id: "b", ...unAnio, horas: 40, nivel: "Docencia universitaria" }, // 4 pts/año
      { id: "c", ...unAnio, horas: 40, nivel: "Profesional calificada (no docente)" }, // 3 pts/año
    ];
    const r = motorExperiencia(regs, Infinity);

    const detA = r.detalle.find((d) => d.id === "a")!;
    const detB = r.detalle.find((d) => d.id === "b")!;
    const detC = r.detalle.find((d) => d.id === "c")!;

    expect(detA.puntos).toBe(6);
    expect(detA.descartadaPorSimultaneidad).toBe(false);
    expect(detB.puntos).toBe(0);
    expect(detB.descartadaPorSimultaneidad).toBe(true);
    expect(detC.puntos).toBe(0);
    expect(detC.descartadaPorSimultaneidad).toBe(true);
    expect(r.sinTope).toBe(6);
  });

  it("marca en naranja y excluye tramos anteriores al grado del pregrado", () => {
    const r = motorExperiencia(
      [{ id: "a", inicio: "2020-01-01", fin: "2021-12-31", horas: 40, nivel: "Docencia universitaria" }],
      Infinity,
      { fechaGrado: "2021-01-01", fechaHabilitante: "2021-01-01", esIngenieria: false },
    );
    expect(r.detalle[0].estadoFecha).toBe("antes_pregrado");
    expect(r.detalle[0].puntos).toBe(4); // solo 2021-01-01..2021-12-31
    expect(r.detalle[0].diasReconocidos).toBe(365);
  });

  it("marca en rojo y excluye experiencias en Ingeniería entre grado y matrícula profesional", () => {
    const r = motorExperiencia(
      [{ id: "a", inicio: "2020-02-01", fin: "2020-11-30", horas: 40, nivel: "Profesional calificada (no docente)" }],
      Infinity,
      { fechaGrado: "2020-01-01", fechaHabilitante: "2021-01-01", esIngenieria: true },
    );
    expect(r.detalle[0].estadoFecha).toBe("antes_matricula");
    expect(r.detalle[0].puntos).toBe(0);
    expect(r.detalle[0].diasReconocidos).toBe(0);
  });

  it("aplica el tope por categoría sin alterar el cálculo bruto", () => {
    const r = motorExperiencia(
      [{ id: "a", ...unAnio, horas: 40, nivel: "Investigación" }],
      4,
    );
    expect(r.sinTope).toBe(6);
    expect(r.valor).toBe(4);
    expect(r.tope).toBe(4);
  });

  it("ignora registros sin horas o con fechas inválidas", () => {
    const r = motorExperiencia(
      [
        { id: "a", ...unAnio, horas: 0, nivel: "Investigación" },
        { id: "b", inicio: "", fin: "", horas: 10, nivel: "Investigación" },
      ],
      Infinity,
    );
    expect(r.detalle).toHaveLength(0);
    expect(r.sinTope).toBe(0);
  });

  it("liquida proporcionalmente experiencias simultáneas cuando no superan 40 h/sem", () => {
    const r = motorExperiencia(
      [
        { id: "a", ...unAnio, horas: 20, nivel: "Docencia universitaria" },
        { id: "b", ...unAnio, horas: 12, nivel: "Docencia universitaria" },
      ],
      Infinity,
    );
    const detA = r.detalle.find((d) => d.id === "a")!;
    const detB = r.detalle.find((d) => d.id === "b")!;
    expect(detA.puntos).toBe(2);
    expect(detB.puntos).toBe(1.2);
    expect(detA.descartadaPorSimultaneidad).toBe(false);
    expect(detB.descartadaPorSimultaneidad).toBe(false);
    expect(r.hayExceso).toBe(false);
    expect(r.sinTope).toBe(3.2);
  });

  it("asigna el cupo restante hasta 40 h/sem priorizando la actividad de mayor puntaje anual", () => {
    const r = motorExperiencia(
      [
        { id: "inv", ...unAnio, horas: 20, nivel: "Investigación" },
        { id: "doc", ...unAnio, horas: 30, nivel: "Docencia universitaria" },
      ],
      Infinity,
    );
    const detInv = r.detalle.find((d) => d.id === "inv")!;
    const detDoc = r.detalle.find((d) => d.id === "doc")!;
    expect(detInv.puntos).toBe(3); // 20/40 * 6
    expect(detInv.descartadaPorSimultaneidad).toBe(false);
    expect(detDoc.puntos).toBe(2); // 20/40 * 4 (cupo restante)
    expect(detDoc.descartadaPorSimultaneidad).toBe(true);
    expect(r.hayExceso).toBe(true);
    expect(r.sinTope).toBe(5);
  });
});

describe("aniosCertificados", () => {
  it("acumula 6 contratos no contiguos de 2 meses como exactamente 1 año", () => {
    const periodos = [
      { inicio: "2020-01-01", fin: "2020-02-29" },
      { inicio: "2020-04-01", fin: "2020-05-31" },
      { inicio: "2020-07-01", fin: "2020-08-31" },
      { inicio: "2020-10-01", fin: "2020-11-30" },
      { inicio: "2021-01-01", fin: "2021-02-28" },
      { inicio: "2021-04-01", fin: "2021-05-31" },
    ];
    expect(aniosCertificados(periodos)).toBe(1);
  });

  it("acumula 18 contratos no contiguos de 2 meses como exactamente 3 años", () => {
    const periodos = [2018, 2019, 2020].flatMap((anio) => [
      { inicio: `${anio}-01-01`, fin: `${anio}-02-${anio % 4 === 0 ? "29" : "28"}` },
      { inicio: `${anio}-04-01`, fin: `${anio}-05-31` },
      { inicio: `${anio}-07-01`, fin: `${anio}-08-31` },
      { inicio: `${anio}-10-01`, fin: `${anio}-11-30` },
      { inicio: `${anio + 3}-01-01`, fin: `${anio + 3}-02-${(anio + 3) % 4 === 0 ? "29" : "28"}` },
      { inicio: `${anio + 3}-04-01`, fin: `${anio + 3}-05-31` },
    ]);
    expect(aniosCertificados(periodos)).toBe(3);
  });

  it("no duplica periodos traslapados y mantiene por debajo de 1 un periodo corto", () => {
    expect(
      aniosCertificados([
        { inicio: "2021-01-01", fin: "2021-08-31" },
        { inicio: "2021-05-01", fin: "2021-12-30" },
      ]),
    ).toBeLessThan(1);
    expect(
      aniosCertificados([
        { inicio: "2021-01-01", fin: "2021-08-31" },
        { inicio: "2021-05-01", fin: "2021-12-31" },
      ]),
    ).toBe(1);
  });
});
