import { describe, expect, it } from "vitest";
import {
  DEFAULT_PARAMETROS_VALORACION,
  type ParametrosValoracion,
} from "@/src/lib/rules";
import {
  nuevoExpediente,
  puntajeCategoria,
  resumenPuntaje,
  snapshotValoracion,
  type Formacion,
  type Experiencia,
  type Producto,
} from "@/src/lib/store";
import { DEFAULT_CRITERIOS_ESCALAFON } from "@/src/lib/escalafon";
import { diagnosticarHistorico } from "@/lib/migracion-historicos";

function pregrado(): Formacion {
  return {
    id: "pregrado-a2",
    nivel: "Pregrado",
    institucion: "UMNG",
    titulo: "Ingeniería",
    tipo: "Universitario",
    aniosDuracion: 5,
    fechaGrado: "2010-11-13",
  };
}

function experiencia(): Experiencia {
  return {
    id: "experiencia-a2",
    entidad: "UMNG",
    nivel: "Profesional calificada (no docente)",
    vinculo: "Planta",
    dedicacion: "Tiempo completo",
    horas: "40",
    inicio: "2012-01-01",
    fin: "2026-12-12",
  };
}

function productividad(): Producto {
  return {
    id: "producto-a2",
    tipo: "Artículo",
    nombre: "Revista prueba",
    titulo: "Artículo prueba",
    autores: 1,
    requierePares: false,
  };
}

describe("A2 parámetros configurables", () => {
  it("aplica Auxiliar 38 solo a una nueva configuración", () => {
    const exp = {
      ...nuevoExpediente(),
      formacion: [pregrado()],
      experiencia: [experiencia()],
      productividad: [productividad()],
    };
    const antes = resumenPuntaje(exp, DEFAULT_CRITERIOS_ESCALAFON, DEFAULT_PARAMETROS_VALORACION);
    const mod: ParametrosValoracion = {
      ...DEFAULT_PARAMETROS_VALORACION,
      version: "parametros-v-test",
      categoriaAuxiliar: 38,
    };
    const despues = resumenPuntaje(exp, DEFAULT_CRITERIOS_ESCALAFON, mod);
    expect(puntajeCategoria("Profesor Auxiliar", mod)).toBe(38);
    expect(despues.categoria).toBe(38);
    expect(despues.total).toBeCloseTo(antes.total + 1, 2);
  });

  it("guarda un snapshot cerrado e idempotencia por cierre", () => {
    const exp = {
      ...nuevoExpediente(),
      formacion: [pregrado()],
      experiencia: [experiencia()],
      estado: "Completada" as const,
    };
    const snapshot = snapshotValoracion(
      exp,
      "Digitador prueba",
      DEFAULT_CRITERIOS_ESCALAFON,
      DEFAULT_PARAMETROS_VALORACION,
      "cierre-unico",
      "17/12/2026 10:00",
      "2026-12-12",
    );
    expect(snapshot.cierreId).toBe("cierre-unico");
    expect(snapshot.fechaCorte).toBe("2026-12-12");
    expect(snapshot.parametrosVersion).toBe(DEFAULT_PARAMETROS_VALORACION.version);
  });
});

describe("A2 migración controlada", () => {
  it("clasifica consistente, corregible, incompleto y ya migrado", () => {
    const base = nuevoExpediente();
    const consistente = {
      ...base,
      id: "VAL-2026-0001",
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
    expect(diagnosticarHistorico(consistente)[0].accion).toBe("sin-cambios");

    const corregible = {
      ...base,
      id: "VAL-2026-0002",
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
    expect(diagnosticarHistorico(corregible)[0].accion).toBe("corregir");

    const incompleto = { ...base, id: "VAL-2026-0003" };
    expect(diagnosticarHistorico(incompleto)[0].accion).toBe("revisar");

    const yaMigrado = {
      ...consistente,
      id: "VAL-2026-0004",
      historial: [{
        ...consistente.historial[0],
        estadoMigracion: "completo" as const,
        fechaCierre: "2026-01-01",
      }],
    };
    expect(diagnosticarHistorico(yaMigrado)[0].accion).toBe("sin-cambios");
  });
});
