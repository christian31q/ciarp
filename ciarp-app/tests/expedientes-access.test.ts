import { describe, expect, it } from "vitest";
import {
  auditoriaAdministrativa,
  esReintentoDeCierre,
  fechaBitacora,
  filtroVisibilidad,
  generarIdExpediente,
  puedeAcceder,
  resumenCambios,
  stripStoredFields,
  validateExpediente,
  type StoredExpediente,
} from "@/lib/expedientes";

const expedienteValido = {
  id: "VAL-2026-0001",
  docente: {
    nombre: "Ana Pérez",
    identificacion: "123",
    facultad: "Ingeniería",
    dedicacion: "Tiempo completo",
    sede: "Sede Calle 100",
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
  pasosCompletados: [],
};

describe("Plan C — visibilidad jerárquica", () => {
  it("el digitador solo ve sus propios expedientes", () => {
    expect(
      filtroVisibilidad({ id: "u-digitador", role: "Digitador", dependencia: "Dep A" }),
    ).toEqual({ propietarioId: "u-digitador" });
  });

  it("el administrador ve toda su dependencia", () => {
    expect(
      filtroVisibilidad({ id: "u-admin", role: "Administrador", dependencia: "Dep A" }),
    ).toEqual({ dependencia: "Dep A" });
  });

  it("el digitador accede a sus expedientes y no a los de otros", () => {
    const digitador = { id: "u1", role: "Digitador", dependencia: "Dep A" };
    expect(puedeAcceder(digitador, { propietarioId: "u1", dependencia: "Dep A" })).toBe(true);
    expect(puedeAcceder(digitador, { propietarioId: "u2", dependencia: "Dep A" })).toBe(false);
  });

  it("el administrador accede solo dentro de su dependencia", () => {
    const admin = { id: "u-admin", role: "Administrador", dependencia: "Dep A" };
    expect(puedeAcceder(admin, { propietarioId: "u1", dependencia: "Dep A" })).toBe(true);
    expect(puedeAcceder(admin, { propietarioId: "u2", dependencia: "Dep B" })).toBe(false);
  });

  it("un administrador no accede por ser propietario de un expediente de otra dependencia", () => {
    const admin = { id: "u-admin", role: "Administrador", dependencia: "Dep A" };
    expect(puedeAcceder(admin, { propietarioId: "u-admin", dependencia: "Dep B" })).toBe(false);
  });
});

describe("generación de id de expediente", () => {
  it("usa el año en curso y rellena a 4 dígitos", () => {
    const anio = new Date().getFullYear();
    expect(generarIdExpediente(9)).toBe(`VAL-${anio}-0009`);
  });

  it("no trunca secuencias de más de 4 dígitos", () => {
    const anio = new Date().getFullYear();
    expect(generarIdExpediente(12345)).toBe(`VAL-${anio}-12345`);
  });

  it("produce ids distintos para secuencias consecutivas", () => {
    const ids = new Set([1, 2, 3, 4, 5].map((n) => generarIdExpediente(n)));
    expect(ids.size).toBe(5);
  });
});

describe("validateExpediente", () => {
  it("acepta un expediente bien formado", () => {
    expect(validateExpediente(expedienteValido)).toBe(true);
  });

  it("valida que un programa nuevo corresponda a la facultad y sede", () => {
    const conPrograma = {
      ...expedienteValido,
      docente: {
        ...expedienteValido.docente,
        facultad: "Facultad de Ingeniería (Bogotá)",
        programaId: "ingenieria-en-multimedia",
      },
    };
    expect(validateExpediente(conPrograma)).toBe(true);
    expect(validateExpediente({
      ...conPrograma,
      docente: { ...conPrograma.docente, sede: "Sede Medicina" },
    })).toBe(false);
  });

  it("rechaza valores que no son objetos", () => {
    expect(validateExpediente(null)).toBe(false);
    expect(validateExpediente([])).toBe(false);
    expect(validateExpediente("x")).toBe(false);
  });

  it("rechaza un expediente sin docente", () => {
    const sinDocente = { ...expedienteValido } as Record<string, unknown>;
    delete sinDocente.docente;
    expect(validateExpediente(sinDocente)).toBe(false);
  });

  it("rechaza estados desconocidos", () => {
    expect(validateExpediente({ ...expedienteValido, estado: "Archivado" })).toBe(false);
  });

  it("rechaza pasosCompletados fuera de rango", () => {
    expect(validateExpediente({ ...expedienteValido, pasosCompletados: [0, 9] })).toBe(false);
  });

  it("acepta un id vacío (expediente aún no guardado)", () => {
    expect(validateExpediente({ ...expedienteValido, id: "" })).toBe(true);
  });
});

describe("reintentos de cierre", () => {
  const cierre = { cierreId: "cierre-1", estado: "Completada" as const };

  it("ignora un reintento de la misma finalización", () => {
    expect(esReintentoDeCierre(cierre, cierre)).toBe(true);
  });

  it("permite reabrir un expediente completado para una valoración nueva", () => {
    expect(
      esReintentoDeCierre(cierre, { cierreId: "cierre-1", estado: "En proceso" }),
    ).toBe(false);
  });
});

describe("stripStoredFields", () => {
  it("oculta los campos internos y conserva id y version", () => {
    const stored = {
      ...expedienteValido,
      propietarioId: "u1",
      dependencia: "Dep A",
      version: 3,
      actualizado: "2026-01-02T00:00:00.000Z",
    } as unknown as StoredExpediente;

    const publico = stripStoredFields(stored) as unknown as Record<string, unknown>;

    expect(publico).not.toHaveProperty("propietarioId");
    expect(publico).not.toHaveProperty("dependencia");
    expect(publico).not.toHaveProperty("actualizado");
    expect(publico.id).toBe("VAL-2026-0001");
    expect(publico.version).toBe(3);
  });
});

describe("auditoría administrativa", () => {
  const base = expedienteValido as unknown as StoredExpediente;

  it("describe los campos del docente que cambiaron", () => {
    const cambios = resumenCambios(base, {
      ...base,
      docente: { ...base.docente, nombre: "Ana María", identificacion: "456" },
    });

    expect(cambios).toEqual([
      'Nombre: "Ana Pérez" → "Ana María"',
      'Identificación: "123" → "456"',
    ]);
  });

  it("resume altas y bajas de registros", () => {
    const cambios = resumenCambios(base, {
      ...base,
      productividad: [{ id: "p1" }] as unknown as typeof base.productividad,
    });

    expect(cambios).toEqual(["Productividad: 0 → 1 registros"]);
  });

  it("marca la finalización con la identidad del administrador", () => {
    const entry = auditoriaAdministrativa("Admin Demo", base, {
      ...base,
      estado: "Completada",
    });

    expect(entry.rol).toBe("Administrador");
    expect(entry.usuario).toBe("Admin Demo");
    expect(entry.accion).toBe("Finalización de la valoración (administración)");
  });

  it("distingue reapertura, corrección y revisión sin cambios", () => {
    const completada = { ...base, estado: "Completada" as const };

    expect(auditoriaAdministrativa("Admin", completada, base).accion).toBe(
      "Reapertura de la valoración (administración)",
    );
    expect(
      auditoriaAdministrativa("Admin", base, {
        ...base,
        docente: { ...base.docente, sede: "Sede Cajicá" },
      }).accion,
    ).toBe("Corrección administrativa");
    expect(auditoriaAdministrativa("Admin", base, base).accion).toBe(
      "Revisión administrativa",
    );
  });

  it("formatea la fecha como el cliente (dd/mm/aaaa hh:mm)", () => {
    expect(fechaBitacora(new Date(2026, 10, 14, 8, 5))).toBe("14/11/2026 08:05");
  });
});
