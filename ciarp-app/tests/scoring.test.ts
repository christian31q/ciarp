import { describe, expect, it } from "vitest";
import {
  expedienteVigente,
  nuevoExpediente,
  puntajeFormacion,
  puntajeProductividad,
  puntajeProducto,
  resumenPuntaje,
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

  it("solo reconoce el pregrado de mayor puntaje", () => {
    const dos = puntajeFormacion([
      formacion({ nivel: "Pregrado" }),
      formacion({ nivel: "Pregrado", tipoPregrado: "Medicina Humana" }),
    ]);
    expect(dos).toBe(183);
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
    const r = puntajeProductividad(productos, "Instructor Asistente / Profesor Auxiliar");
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

  it("parte de los puntos de categoría de un expediente vacío", () => {
    // Un expediente sin datos ya ubica al docente en la categoría más baja
    // (Instructor Asistente / Profesor Auxiliar = 37 puntos).
    const r = resumenPuntaje(nuevoExpediente());
    expect(r.formacion).toBe(0);
    expect(r.categoria).toBe(37);
    expect(r.categoriaCalculada).toBe("Instructor Asistente / Profesor Auxiliar");
    expect(r.experiencia.valor).toBe(0);
    expect(r.productividad.valor).toBe(0);
    expect(r.total).toBe(37);
  });

  it("suma formación, categoría, experiencia y productividad vigentes", () => {
    const e = {
      ...nuevoExpediente(),
      formacion: [formacion({ nivel: "Pregrado" })],
      productividad: [producto({ subtipo: "Patente" })],
    };
    const r = resumenPuntaje(e);
    expect(r.formacion).toBe(178);
    expect(r.categoria).toBe(37);
    expect(r.productividad.valor).toBe(25);
    expect(r.total).toBe(240);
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
