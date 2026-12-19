import type { Expediente, SnapshotValoracion } from "./store";

export function datosCierre(e: Expediente) {
  return structuredClone({
    docente: e.docente,
    comentario: e.comentario,
    observacionProfesor: e.observacionProfesor ?? "",
    verificacionesEscalafon: e.verificacionesEscalafon ?? {},
    categoriaUniversidadOficial: e.categoriaUniversidadOficial ?? "",
  });
}

// Los cierres antiguos solo guardaban los registros y los puntajes. Antes de
// abrir el siguiente, conserva también los datos comunes aún disponibles.
export function conservarCierre(e: Expediente, cierre: SnapshotValoracion): SnapshotValoracion {
  return {
    ...cierre,
    datosCierre: cierre.datosCierre ?? datosCierre(e),
    valorPunto: cierre.valorPunto ?? e.valorPunto,
    vigenciaPunto: cierre.vigenciaPunto ?? e.vigenciaPunto ?? e.fechaCorte?.slice(0, 4),
  };
}
