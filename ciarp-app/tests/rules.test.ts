import { describe, expect, it } from "vitest";
import {
  duracionCalendario,
  diasPeriodo,
  factorAutores,
  aniosEntre,
  calcularCategoriaAutomatica,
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

  it("reparte proporcionalmente el tope entre experiencias simultáneas", () => {
    const regs: ExpIntervalo[] = [
      { id: "a", ...unAnio, horas: 30, nivel: "Investigación" },
      { id: "b", ...unAnio, horas: 30, nivel: "Investigación" },
    ];
    const r = motorExperiencia(regs, Infinity);

    // 60 h registradas → cada una reconoce 20 h (30 × 40/60).
    expect(r.hayExceso).toBe(true);
    expect(r.detalle.find((d) => d.id === "a")!.horasReconocidas).toBe(20);
    expect(r.detalle.find((d) => d.id === "b")!.horasReconocidas).toBe(20);
    expect(r.detalle.every((d) => d.simultanea)).toBe(true);
    expect(r.sinTope).toBe(6); // 3 + 3 puntos
    expect(r.simultaneos).toHaveLength(1);
    expect(r.simultaneos[0].horasRegistradas).toBe(60);
    expect(r.simultaneos[0].horasReconocidas).toBe(40);
  });

  it("no excluye ninguna experiencia simultánea del cálculo", () => {
    const regs: ExpIntervalo[] = [
      { id: "a", ...unAnio, horas: 40, nivel: "Docencia universitaria" },
      { id: "b", ...unAnio, horas: 40, nivel: "Docencia universitaria" },
    ];
    const r = motorExperiencia(regs, Infinity);
    expect(r.detalle.every((d) => d.puntos > 0)).toBe(true);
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
});

describe("calcularCategoriaAutomatica", () => {
  const doc = [{ nivel: "Doctorado" }];
  const maestria = [{ nivel: "Maestría" }];
  const pregrado = [{ nivel: "Pregrado" }];

  it("doctorado con 8 o más años → Titular", () => {
    expect(calcularCategoriaAutomatica(doc, 8)).toBe("Profesor Titular");
  });

  it("doctorado con menos de 8 años → Asociado", () => {
    expect(calcularCategoriaAutomatica(doc, 7.9)).toBe("Profesor Asociado");
  });

  it("maestría → Asistente", () => {
    expect(calcularCategoriaAutomatica(maestria, 20)).toBe("Profesor Asistente");
  });

  it("solo pregrado → Instructor", () => {
    expect(calcularCategoriaAutomatica(pregrado, 20)).toBe(
      "Instructor Asistente / Profesor Auxiliar",
    );
  });
});
