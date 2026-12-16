import { describe, expect, it } from "vitest";
import {
  expedienteVigente,
  motorFormacion,
  nuevoExpediente,
  puntajeFormacion,
  puntajeProductividad,
  puntajeProducto,
  requiereMatricula,
  resumenPuntaje,
  type Experiencia,
  type Formacion,
  type Producto,
} from "@/src/lib/store";

function formacion(overrides: Partial<Formacion> & Pick<Formacion, "nivel">): Formacion {
  const { nivel, ...rest } = overrides;
  return {
    id: `f-${Math.random().toString(36).slice(2, 8)}`,
    nivel,
    institucion: "Universidad",
    titulo: "Título",
    tipo: "Universitario",
    aniosDuracion: 5,
    fechaGrado: "2020-01-01",
    ...rest,
  } as Formacion;
}

function producto(overrides: Partial<Producto>): Producto {
  return {
    id: `p-${Math.random().toString(36).slice(2, 8)}`,
    tipo: "Artículo",
    nombre: "Producto",
    autores: 1,
    requierePares: false,
    ...overrides,
  };
}

describe("puntajeFormacion (motor de combinaciones)", () => {
  it("asigna 178 puntos al pregrado general", () => {
    expect(puntajeFormacion([formacion({ nivel: "Pregrado" })])).toBe(178);
  });

  it("asigna 183 puntos a Medicina Humana y Composición Musical", () => {
    expect(
      puntajeFormacion([formacion({ nivel: "Pregrado", tipoPregrado: "Medicina Humana" })]),
    ).toBe(183);
    expect(
      puntajeFormacion([formacion({ nivel: "Pregrado", tipoPregrado: "Composición Musical" })]),
    ).toBe(183);
  });

  it("solo reconoce la diferencia al agregar un segundo pregrado de mayor puntaje", () => {
    const dos = motorFormacion([
      formacion({ id: "p1", nivel: "Pregrado", fechaGrado: "2007-03-01" }), // 178
      formacion({ id: "p2", nivel: "Pregrado", fechaGrado: "2022-06-08" }), // 178 -> 0
      formacion({ id: "p3", nivel: "Pregrado", tipoPregrado: "Medicina Humana", fechaGrado: "2023-06-05" }), // 183 -> +5
    ]);
    expect(dos.pregrado.reconocido).toBe(183);
    expect(dos.desglose.find((d) => d.id === "p1")?.reconocido).toBe(178);
    expect(dos.desglose.find((d) => d.id === "p2")?.reconocido).toBe(0);
    expect(dos.desglose.find((d) => d.id === "p3")?.reconocido).toBe(5);
  });

  it("asigna 178 puntos al Pregrado en Ingeniería y exige matrícula profesional", () => {
    const ing = formacion({ nivel: "Pregrado", tipoPregrado: "Pregrado en Ingeniería", titulo: "Sistemas" });
    expect(puntajeFormacion([ing])).toBe(178);
    expect(requiereMatricula(ing)).toBe(true);
  });

  it("evalúa posgrados estrictamente en orden cronológico (ejemplo del feedback PDF)", () => {
    const res = motorFormacion([
      formacion({ id: "esp", nivel: "Especialización", aniosDuracion: 2, fechaGrado: "2023-05-19" }), // 20
      formacion({
        id: "clin",
        nivel: "Especialización",
        esEspecializacionClinica: true,
        aniosDuracion: 3,
        fechaGrado: "2024-11-05",
      }), // 45 (acum 65/75)
      formacion({ id: "mae", nivel: "Maestría", fechaGrado: "2025-04-28" }), // 0 porque tope maestría (60) ya fue superado
    ]);
    expect(res.posgradoReconocido).toBe(65);
    expect(res.desglose.find((d) => d.id === "esp")?.reconocido).toBe(20);
    expect(res.desglose.find((d) => d.id === "clin")?.reconocido).toBe(45);
    expect(res.desglose.find((d) => d.id === "mae")?.reconocido).toBe(0);

    const resClinica2 = motorFormacion([
      formacion({ id: "esp", nivel: "Especialización", aniosDuracion: 2, fechaGrado: "2023-05-19" }), // 20
      formacion({
        id: "clin1",
        nivel: "Especialización",
        esEspecializacionClinica: true,
        aniosDuracion: 3,
        fechaGrado: "2024-11-05",
      }), // 45
      formacion({
        id: "clin2",
        nivel: "Especialización",
        esEspecializacionClinica: true,
        aniosDuracion: 2,
        fechaGrado: "2025-04-28",
      }), // 30 -> 10 hasta completar 75
    ]);
    expect(resClinica2.posgradoReconocido).toBe(75);
    expect(resClinica2.desglose.find((d) => d.id === "clin2")?.reconocido).toBe(10);
  });

  it("solo puntúa el primer doctorado; el segundo recibe 0 puntos", () => {
    const res = motorFormacion([
      formacion({ id: "mae", nivel: "Maestría", fechaGrado: "2020-01-01" }), // 40
      formacion({ id: "doc1", nivel: "Doctorado", fechaGrado: "2022-01-01" }), // 80
      formacion({ id: "doc2", nivel: "Doctorado", fechaGrado: "2024-01-01" }), // 0
    ]);
    expect(res.desglose.find((d) => d.id === "doc1")?.reconocido).toBe(80);
    expect(res.desglose.find((d) => d.id === "doc2")?.reconocido).toBe(0);
    expect(res.posgradoReconocido).toBe(120);
  });

  it("asigna 40 puntos a una maestría", () => {
    expect(puntajeFormacion([formacion({ nivel: "Maestría" })])).toBe(40);
  });

  it("asigna 120 puntos al doctorado sin maestría", () => {
    expect(puntajeFormacion([formacion({ nivel: "Doctorado" })])).toBe(120);
  });

  it("acota maestría + doctorado al máximo combinado de 120", () => {
    expect(
      puntajeFormacion([
        formacion({ nivel: "Maestría" }),
        formacion({ nivel: "Doctorado" }),
      ]),
    ).toBe(120);
  });

  it("suma pregrado y posgrado como bloques independientes", () => {
    expect(
      puntajeFormacion([
        formacion({ nivel: "Pregrado" }),
        formacion({ nivel: "Maestría" }),
      ]),
    ).toBe(218); // 178 + 40
  });

  it("no reconoce títulos pendientes de convalidación", () => {
    expect(
      puntajeFormacion([
        formacion({ nivel: "Pregrado", lugar: "Exterior", convalidado: "No" }),
      ]),
    ).toBe(0);
  });

  it("asigna 0 a una especialización clínica de menos de un año", () => {
    expect(
      puntajeFormacion([
        formacion({
          nivel: "Especialización",
          esEspecializacionClinica: true,
          aniosDuracion: 0.5,
        }),
      ]),
    ).toBe(0);
  });

  it("asigna 15 puntos por año entero a la especialización clínica", () => {
    expect(
      puntajeFormacion([
        formacion({
          nivel: "Especialización",
          esEspecializacionClinica: true,
          aniosDuracion: 3,
        }),
      ]),
    ).toBe(45);
  });

  it("acota la especialización clínica a 75 puntos", () => {
    expect(
      puntajeFormacion([
        formacion({
          nivel: "Especialización",
          esEspecializacionClinica: true,
          aniosDuracion: 8,
        }),
      ]),
    ).toBe(75);
  });

  it("no otorga puntos a especialización normal posterior a especialización clínica", () => {
    const res = motorFormacion([
      formacion({
        id: "clin",
        nivel: "Especialización",
        esEspecializacionClinica: true,
        aniosDuracion: 3,
        fechaGrado: "2020-06-01",
      }),
      formacion({
        id: "esp",
        nivel: "Especialización",
        aniosDuracion: 2,
        fechaGrado: "2023-06-01",
      }),
    ]);
    expect(res.posgradoReconocido).toBe(45);
    expect(res.desglose.find((d) => d.id === "clin")?.reconocido).toBe(45);
    const esp = res.desglose.find((d) => d.id === "esp");
    expect(esp?.reconocido).toBe(0);
    expect(esp?.motivo).toBe("titulo-inferior");
  });

  it("no otorga puntos a especialización normal posterior a maestría", () => {
    const res = motorFormacion([
      formacion({ id: "mae", nivel: "Maestría", fechaGrado: "2020-01-01" }),
      formacion({ id: "esp", nivel: "Especialización", aniosDuracion: 2, fechaGrado: "2023-01-01" }),
    ]);
    expect(res.posgradoReconocido).toBe(40);
    expect(res.desglose.find((d) => d.id === "mae")?.reconocido).toBe(40);
    const esp = res.desglose.find((d) => d.id === "esp");
    expect(esp?.reconocido).toBe(0);
    expect(esp?.motivo).toBe("titulo-inferior");
  });

  it("no otorga puntos a maestría ni especialización posteriores a un doctorado", () => {
    const res = motorFormacion([
      formacion({ id: "doc", nivel: "Doctorado", fechaGrado: "2020-01-01" }),
      formacion({ id: "mae", nivel: "Maestría", fechaGrado: "2022-01-01" }),
      formacion({ id: "esp", nivel: "Especialización", aniosDuracion: 2, fechaGrado: "2024-01-01" }),
    ]);
    expect(res.posgradoReconocido).toBe(120);
    expect(res.desglose.find((d) => d.id === "doc")?.reconocido).toBe(120);
    expect(res.desglose.find((d) => d.id === "mae")?.reconocido).toBe(0);
    expect(res.desglose.find((d) => d.id === "mae")?.motivo).toBe("titulo-inferior");
    expect(res.desglose.find((d) => d.id === "esp")?.reconocido).toBe(0);
    expect(res.desglose.find((d) => d.id === "esp")?.motivo).toBe("titulo-inferior");
  });

  it("no otorga puntos a especialización clínica posterior a un doctorado", () => {
    const res = motorFormacion([
      formacion({ id: "doc", nivel: "Doctorado", fechaGrado: "2020-01-01" }),
      formacion({
        id: "clin",
        nivel: "Especialización",
        esEspecializacionClinica: true,
        aniosDuracion: 3,
        fechaGrado: "2022-01-01",
      }),
    ]);
    expect(res.posgradoReconocido).toBe(120);
    expect(res.desglose.find((d) => d.id === "doc")?.reconocido).toBe(120);
    expect(res.desglose.find((d) => d.id === "clin")?.reconocido).toBe(0);
    expect(res.desglose.find((d) => d.id === "clin")?.motivo).toBe("titulo-inferior");
  });

  it("evalúa maestría antes que doctorado cuando comparten la misma fecha", () => {
    const res = motorFormacion([
      formacion({ id: "doc", nivel: "Doctorado", fechaGrado: "2020-01-01" }),
      formacion({ id: "mae", nivel: "Maestría", fechaGrado: "2020-01-01" }),
    ]);
    expect(res.desglose.find((d) => d.id === "mae")?.reconocido).toBe(40);
    expect(res.desglose.find((d) => d.id === "doc")?.reconocido).toBe(80);
    expect(res.posgradoReconocido).toBe(120);
  });
});

describe("puntajeProducto", () => {
  it("calcula artículos por clasificación y tipo", () => {
    expect(
      puntajeProducto(
        producto({ clasificacion: "A1", tipoArticulo: "Artículo completo" }),
      ),
    ).toBe(15);
    expect(
      puntajeProducto(
        producto({ clasificacion: "A1", tipoArticulo: "Comunicación corta" }),
      ),
    ).toBe(9); // 15 × 0.6
    expect(
      puntajeProducto(producto({ clasificacion: "C", tipoArticulo: "Artículo tradicional" })),
    ).toBe(3);
  });

  it("aplica el factor de autores", () => {
    expect(
      puntajeProducto(
        producto({
          clasificacion: "A1",
          tipoArticulo: "Artículo completo",
          autores: 4,
        }),
      ),
    ).toBe(7.5);
  });

  it("no puntúa productos con pares pendientes", () => {
    expect(
      puntajeProducto(
        producto({ requierePares: true, conceptoPares: "Pendiente de concepto" }),
      ),
    ).toBe(0);
  });

  it("usa el puntaje asignado por pares cuando está registrado", () => {
    expect(
      puntajeProducto(
        producto({
          requierePares: true,
          conceptoPares: "Registrado",
          puntajePares: 20,
          autores: 2,
        }),
      ),
    ).toBe(20);
  });

  it("acota el puntaje reconocido al máximo del subtipo", () => {
    expect(puntajeProducto(producto({ subtipo: "Patente", reconocido: 30 }))).toBe(25);
    expect(puntajeProducto(producto({ subtipo: "Patente" }))).toBe(25);
  });

  it("aplica el factor de autores sobre el subtipo", () => {
    expect(
      puntajeProducto(producto({ subtipo: "Patente", reconocido: 25, autores: 8 })),
    ).toBe(6.25); // 25 × 1/(8/2)
  });
});

describe("puntajeProductividad", () => {
  it("acota el total al tope de la categoría sin perder el bruto", () => {
    const productos = Array.from({ length: 10 }, () =>
      producto({ subtipo: "Patente" }),
    );
    const r = puntajeProductividad(productos, "Profesor Auxiliar");
    expect(r.sinTope).toBe(250);
    expect(r.valor).toBe(80);
    expect(r.tope).toBe(80);
  });

  it("no aplica tope cuando no hay categoría", () => {
    const r = puntajeProductividad([producto({ subtipo: "Patente" })], "");
    expect(r.valor).toBe(25);
  });
});

describe("expedienteVigente / resumenPuntaje", () => {
  it("ignora registros marcados como no vigentes", () => {
    const e = {
      ...nuevoExpediente(),
      formacion: [
        formacion({ nivel: "Pregrado" }),
        formacion({ nivel: "Pregrado", estadoRevision: "no_tenido_en_cuenta" }),
      ],
    };
    expect(expedienteVigente(e).formacion).toHaveLength(1);
  });

  it("inicia un expediente vacío en 0.00 pts y categoría No asignado", () => {
    const r = resumenPuntaje(nuevoExpediente());
    expect(r.formacion).toBe(0);
    expect(r.categoria).toBe(0);
    expect(r.categoriaCalculada).toBe("");
    expect(r.experiencia.valor).toBe(0);
    expect(r.productividad.valor).toBe(0);
    expect(r.total).toBe(0);
  });

  it("asigna Profesor Auxiliar (37 pts) cuando cumple Art. 42 y suma todos los componentes", () => {
    const expDoc: Experiencia = {
      id: "e1",
      entidad: "UMNG",
      nivel: "Docencia universitaria",
      vinculo: "Planta",
      dedicacion: "Tiempo completo",
      horas: "40",
      inicio: "2022-01-01",
      fin: "2022-12-31",
    };
    const e = {
      ...nuevoExpediente(),
      formacion: [formacion({ nivel: "Pregrado", fechaGrado: "2020-01-01" })],
      experiencia: [expDoc],
      productividad: [producto({ subtipo: "Patente" })],
    };
    const r = resumenPuntaje(e);
    expect(r.formacion).toBe(178);
    expect(r.categoriaCalculada).toBe("Profesor Auxiliar");
    expect(r.categoria).toBe(37);
    expect(r.experiencia.valor).toBe(4);
    expect(r.productividad.valor).toBe(25);
    expect(r.total).toBe(244);
  });

  it("no cuenta registros reemplazados en el total", () => {
    const base = { ...nuevoExpediente(), formacion: [formacion({ nivel: "Pregrado" })] };
    const conReemplazo = {
      ...base,
      productividad: [
        producto({ subtipo: "Patente" }),
        producto({ subtipo: "Patente", estadoRevision: "reemplazado" }),
      ],
    };
    expect(resumenPuntaje(conReemplazo).productividad.valor).toBe(
      resumenPuntaje(base).productividad.valor + 25,
    );
  });
});
