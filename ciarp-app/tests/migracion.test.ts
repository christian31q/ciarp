import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db } from "mongodb";
import { diagnosticarHistorico } from "@/lib/migracion-historicos";
import { nuevoExpediente, type Expediente } from "@/src/lib/store";

let server: MongoMemoryServer;
let db: Db;
const collectionName = "expedientes_migracion_test";

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  process.env.MONGODB_DB = "ciarp-migration-test";
  process.env.MONGODB_EXPEDIENTES_COLLECTION = collectionName;
  const { getMongoDb } = await import("@/lib/mongodb");
  db = await getMongoDb();
}, 180_000);

afterAll(async () => {
  const { closeMongoDb } = await import("@/lib/mongodb");
  await closeMongoDb();
  await server?.stop();
});

function base(id: string): Expediente {
  return { ...nuevoExpediente(), id, version: 1 };
}

describe("vista previa e idempotencia de migración", () => {
  it("no usa la evidencia de valoración 2 para corregir la valoración 1", () => {
    const exp = {
      ...base("VAL-TEST-0005"),
      numeroValoracion: 2,
      historial: [{
        numero: 1,
        fecha: "31/10/2026 10:00",
        usuario: "Prueba",
        categoria: "Profesor Auxiliar",
        puntosCategoria: 37,
        formacion: 178,
        experiencia: 57,
        productividad: 0,
        total: 272,
        registros: { formacion: 1, experiencia: 1, productividad: 0 },
      }],
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "17/12/2026 10:00",
        accion: "Finalización de la valoración 2",
        elemento: "Expediente",
        detalle: "Puntaje total: 273.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (38 pts) · Experiencia: 57 · Productividad: 0",
      }],
    };

    const primera = diagnosticarHistorico(exp).find((r) => r.numero === 1);
    expect(primera?.snapshot).toMatchObject({
      puntosCategoria: 37,
      total: 272,
    });
    expect(primera?.accion).toBe("sin-cambios");
  });

  it("no confunde los números 1 y 10 al asignar una entrada de cierre", () => {
    const exp = {
      ...base("VAL-TEST-0006"),
      numeroValoracion: 10,
      historial: [{
        numero: 1,
        fecha: "31/10/2026 10:00",
        usuario: "Prueba",
        categoria: "Profesor Auxiliar",
        puntosCategoria: 37,
        formacion: 178,
        experiencia: 57,
        productividad: 0,
        total: 272,
        registros: { formacion: 1, experiencia: 1, productividad: 0 },
      }],
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "17/12/2026 10:00",
        accion: "Finalización de la valoración 10",
        elemento: "Expediente",
        detalle: "Puntaje total: 273.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (38 pts) · Experiencia: 57 · Productividad: 0",
      }],
    };

    const primera = diagnosticarHistorico(exp).find((r) => r.numero === 1);
    expect(primera?.snapshot).toMatchObject({ puntosCategoria: 37, total: 272 });
    expect(primera?.accion).toBe("sin-cambios");
  });

  it("marca para revisión evidencias contradictorias del mismo cierre", () => {
    const exp = {
      ...base("VAL-TEST-0007"),
      numeroValoracion: 1,
      bitacora: [
        {
          usuario: "Prueba",
          rol: "Digitador" as const,
          fecha: "17/12/2026 10:00",
          accion: "Finalización de valoración",
          elemento: "Expediente",
          cierreId: "cierre-conflictivo",
          detalle: "Puntaje total: 272.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (37 pts) · Experiencia: 57 · Productividad: 0",
        },
        {
          usuario: "Prueba",
          rol: "Digitador" as const,
          fecha: "17/12/2026 10:01",
          accion: "Finalización de valoración",
          elemento: "Expediente",
          cierreId: "cierre-conflictivo",
          detalle: "Puntaje total: 273.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (38 pts) · Experiencia: 57 · Productividad: 0",
        },
      ],
    };

    const resultado = diagnosticarHistorico(exp)[0];
    expect(resultado.accion).toBe("revisar");
    expect(resultado.motivo).toMatch(/contradic/i);
    expect(resultado.motivo).toMatch(/total|categoría/i);
  });

  it("conserva un cero legítimo y completa un campo realmente ausente con cero", () => {
    const exp = {
      ...base("VAL-TEST-0008"),
      historial: [{
        numero: 1,
        fecha: "31/10/2026 10:00",
        usuario: "Prueba",
        categoria: "No asignado",
        puntosCategoria: 0,
        formacion: 0,
        experiencia: 0,
        productividad: 0,
        total: 0,
        registros: { formacion: 0, experiencia: 0, productividad: 0 },
      }],
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "31/10/2026 10:00",
        accion: "Finalización de valoración",
        elemento: "Expediente",
        detalle: "Puntaje total: 0.00 pts · Formación: 0 · Categoría: No asignado (0 pts) · Experiencia: 0 · Productividad: 0",
      }],
    };
    const resultado = diagnosticarHistorico(exp)[0];
    expect(resultado.snapshot?.formacion).toBe(0);
    expect(resultado.camposCompletados).toEqual([]);
    expect(resultado.accion).toBe("sin-cambios");
  });

  it("marca como ausentes los totales sin evidencia y conserva el cero respaldado", () => {
    const exp = {
      ...base("VAL-TEST-0009"),
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "31/10/2026 10:00",
        accion: "Finalización de valoración",
        elemento: "Expediente",
        detalle: "Puntaje total: 0.00 pts · Formación: 0",
      }],
    };
    const resultado = diagnosticarHistorico(exp)[0];
    expect(resultado.snapshot?.formacion).toBe(0);
    expect(resultado.snapshot?.total).toBe(0);
    expect(resultado.snapshot?.camposAusentes).toContain("experiencia");
    expect(resultado.snapshot?.camposAusentes).toContain("productividad");
    expect(resultado.snapshot?.camposAusentes).not.toContain("formacion");
    expect(resultado.snapshot?.camposAusentes).not.toContain("total");
    expect(resultado.camposCompletados).toContain("formacion");
  });

  it("migra históricos en MongoDB de prueba sin reescribirlos en la segunda ejecución", async () => {
    const consistente = {
      ...base("VAL-TEST-0001"),
      historial: [{
        numero: 1,
        fecha: "2026-01-01",
        usuario: "Prueba",
        categoria: "Profesor Auxiliar",
        puntosCategoria: 37,
        formacion: 178,
        experiencia: 57,
        productividad: 0,
        total: 272,
        registros: { formacion: 1, experiencia: 1, productividad: 0 },
        fechaCierre: "2026-01-01",
        estadoMigracion: "completo" as const,
      }],
    };
    const corregible = {
      ...base("VAL-TEST-0002"),
      historial: [{
        numero: 1,
        fecha: "2026-01-02",
        usuario: "Prueba",
        categoria: "Profesor Auxiliar",
        puntosCategoria: 36,
        formacion: 178,
        experiencia: 57,
        productividad: 0,
        total: 271,
        registros: { formacion: 1, experiencia: 1, productividad: 0 },
      }],
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "02/01/2026 10:00",
        accion: "Finalización de valoración",
        elemento: "Expediente",
        detalle: "Puntaje total: 272.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (37 pts) · Experiencia: 57 · Productividad: 0",
      }],
    };
    const incompleto = base("VAL-TEST-0003");
    const yaMigrado = {
      ...consistente,
      id: "VAL-TEST-0004",
      historial: [{ ...consistente.historial[0], cierreId: "ya-migrado" }],
    };
    const evidenciaSegunda = {
      ...base("VAL-TEST-0005"),
      numeroValoracion: 2,
      historial: [{
        numero: 1,
        fecha: "31/10/2026 10:00",
        usuario: "Prueba",
        categoria: "Profesor Auxiliar",
        puntosCategoria: 37,
        formacion: 178,
        experiencia: 57,
        productividad: 0,
        total: 272,
        registros: { formacion: 1, experiencia: 1, productividad: 0 },
      }],
      bitacora: [{
        usuario: "Prueba",
        rol: "Digitador" as const,
        fecha: "17/12/2026 10:00",
        accion: "Finalización de la valoración 2",
        elemento: "Expediente",
        cierreId: "cierre-segundo",
        detalle: "Puntaje total: 273.00 pts · Formación: 178 · Categoría: Profesor Auxiliar (38 pts) · Experiencia: 57 · Productividad: 0",
      }],
    };

    const docs = [consistente, corregible, incompleto, yaMigrado, evidenciaSegunda];
    await db.collection(collectionName).insertMany(docs);

    const previewUno = docs.flatMap(diagnosticarHistorico);
    expect(
      previewUno.find((r) => r.expedienteId === evidenciaSegunda.id && r.numero === 1)?.accion,
    ).toBe("sin-cambios");
    expect(previewUno.filter((r) => r.accion === "sin-cambios").length).toBe(3);
    expect(previewUno.some((r) => r.accion === "corregir")).toBe(true);
    expect(previewUno.some((r) => r.accion === "revisar")).toBe(true);

    let actualizados = 0;
    for (const doc of docs) {
      const resultados = diagnosticarHistorico(doc);
      if (!resultados.some((r) => r.accion !== "sin-cambios")) continue;
      const historial = [...(doc.historial ?? [])];
      let cambio = false;
      for (const resultado of resultados) {
        if (!resultado.snapshot || resultado.accion === "sin-cambios") continue;
        const i = historial.findIndex((h) => h.numero === resultado.numero);
        if (i >= 0) historial[i] = resultado.snapshot;
        else historial.push(resultado.snapshot);
        cambio = true;
      }
      if (cambio) {
        await db.collection(collectionName).updateOne(
          { id: doc.id },
          { $set: { historial } },
        );
        actualizados++;
      }
    }
    expect(actualizados).toBeGreaterThan(0);

    const almacenados = await db.collection<Expediente>(collectionName).find({}).toArray();
    const migratedSecond = almacenados.find((d) => d.id === evidenciaSegunda.id);
    expect(migratedSecond?.historial?.find((h) => h.numero === 1)).toMatchObject({
      puntosCategoria: 37,
      total: 272,
    });
    expect(migratedSecond?.historial?.find((h) => h.numero === 2)).toMatchObject({
      puntosCategoria: 38,
      total: 273,
    });
    const previewDos = almacenados.flatMap(diagnosticarHistorico);
    expect(previewDos.filter((r) => r.accion === "sin-cambios").length).toBeGreaterThanOrEqual(2);

    let actualizadosSegunda = 0;
    for (const doc of almacenados) {
      const resultados = diagnosticarHistorico(doc);
      if (resultados.some((r) => r.accion !== "sin-cambios")) {
        actualizadosSegunda++;
      }
    }
    expect(actualizadosSegunda).toBe(0);
  });
});
