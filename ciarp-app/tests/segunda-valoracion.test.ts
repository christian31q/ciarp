import { describe, expect, it } from "vitest";
import { generarHTMLExpediente } from "@/src/lib/pdf";
import { DEFAULT_PARAMETROS_VALORACION, puntoVigente, vigenciaActual } from "@/src/lib/rules";
import {
  iniciarSiguienteValoracion, nuevoExpediente, resumenPuntaje, snapshotValoracion,
} from "@/src/lib/store";

const usuario = { nombre: "Digitador de prueba", rol: "Digitador" } as const;

function primeraValoracion() {
  const e = nuevoExpediente();
  e.id = "VAL-PRUEBA";
  e.docente.nombre = "Docente inicial";
  e.comentario = "Nota interna inicial";
  e.observacionProfesor = "Nota original";
  e.verificacionesEscalafon = { "aux-talento-joven": true };
  e.formacion = [{
    id: "f", titulo: "Biología", nivel: "Pregrado", institucion: "Universidad",
    fechaGrado: "2010-01-01", aniosDuracion: 5, tipo: "Universitario",
  }];
  e.experiencia = [{
    id: "e", entidad: "Instituto", nivel: "Docencia universitaria", inicio: "2021-01-01",
    fin: "2021-12-31", dedicacion: "Tiempo completo", vinculo: "Planta", horas: "40",
  }];
  e.productividad = [{ id: "p", tipo: "Libro", nombre: "Libro inicial", autores: 1, requierePares: false, reconocido: 7 }];
  e.pasosCompletados = [0, 1, 2, 3, 4];
  e.estado = "Completada";
  e.cierreId = "cierre1";
  e.fechaCorte = "2026-10-01";
  e.fechaCierre = "01/10/2026 12:00";
  e.historial = [snapshotValoracion(e, usuario.nombre, undefined, undefined, e.cierreId, e.fechaCierre, e.fechaCorte)];
  return e;
}

describe("Punto salarial", () => {
  it("cambia de vigencia a medianoche de Colombia y exige un valor para cada año", () => {
    expect(vigenciaActual(new Date("2027-01-01T04:59:59Z"))).toBe("2026");
    expect(vigenciaActual(new Date("2027-01-01T05:00:00Z"))).toBe("2027");
    const tabla = DEFAULT_PARAMETROS_VALORACION.valoresPunto;
    expect(puntoVigente(tabla, "2026").valorPunto).toBe(23924);
    expect(puntoVigente(tabla, "2027").valorPunto).toBe(0);
    expect(puntoVigente({ ...tabla, "2027": 25100 }, "2027").valorPunto).toBe(25100);
  });
});

describe("Segunda valoración", () => {
  it("carga los tres grupos del cierre, conserva los checks y vuelve a Datos básicos", () => {
    const e = primeraValoracion();
    const cierre = structuredClone(e.historial![0]);
    e.formacion = [];
    e.experiencia = [];
    e.productividad = [];
    const copia = iniciarSiguienteValoracion(e, usuario);
    expect(copia).toMatchObject({
      estado: "En proceso", numeroValoracion: 2, pasosCompletados: [0],
      docente: e.docente, verificacionesEscalafon: e.verificacionesEscalafon, ...cierre.registrosDetalle,
    });
    expect(copia.cierreId).toBeUndefined();
    expect(copia.fechaCierre).toBeUndefined();
    expect(copia.fechaCorte).toBeUndefined();
    expect(resumenPuntaje(copia).total).toBe(cierre.total);
    copia.productividad[0].estadoRevision = "reemplazado";
    copia.productividad.push(
      { ...copia.productividad[0], id: "p2", estadoRevision: "vigente", reemplazaA: "p", reconocido: 9 },
      { ...copia.productividad[0], id: "p3", estadoRevision: "vigente", nombre: "Nuevo", reconocido: 4 },
    );
    const segundo = snapshotValoracion(copia, usuario.nombre);
    expect(segundo.total).toBe(cierre.total + 6);
    expect(segundo.registros.productividad).toBe(2);
    expect(copia.historial).toEqual([cierre]);
    expect(e.historial).toEqual([cierre]);
  });

  it("mantiene los datos y observaciones de cada PDF separados", () => {
    const e = primeraValoracion();
    const copia = iniciarSiguienteValoracion(e, usuario);
    copia.docente.nombre = "Otra identificación";
    copia.observacionProfesor = "Nota modificada";
    copia.comentario = "Nota interna nueva";
    copia.historial!.push(snapshotValoracion(copia, usuario.nombre));
    for (const variante of ["profesor", "th"] as const) {
      const html = generarHTMLExpediente(copia, variante, undefined, undefined, 1);
      expect(html).toContain("Docente inicial");
      expect(html).toContain("Nota original");
      expect(html).not.toContain("Nota modificada");
      expect(html).not.toContain("Otra identificación");
      expect(html).not.toContain("Nota interna nueva");
      expect(html).not.toContain("Inicio de la valoración 2");
      expect(html.includes("Nota interna inicial")).toBe(variante === "th");
      const segundo = generarHTMLExpediente(copia, variante, undefined, undefined, 2);
      expect(segundo).toContain("Nota modificada");
      expect(segundo).toContain("Otra identificación");
    }
  });

  it("usa los registros disponibles de expedientes anteriores y distingue un recálculo de un cierre", () => {
    const e = primeraValoracion();
    delete e.historial;
    const sinRespaldo = iniciarSiguienteValoracion(e, usuario);
    expect(sinRespaldo.historial![0].baseRecalculada).toBe(true);
    expect(sinRespaldo.experiencia).toEqual(e.experiencia);
    e.bitacora.push({ usuario: "Prueba", rol: "Digitador", fecha: "01/10/2026", accion: "Finalización de valoración",
      elemento: "Expediente", detalle: "Puntaje total: 224.50 pts" });
    expect(iniciarSiguienteValoracion(e, usuario).historial![0].total).toBe(224.5);
  });
});
