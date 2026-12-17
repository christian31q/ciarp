import type { Expediente, SnapshotValoracion } from "@/src/lib/store";

export type ResultadoMigracion = {
  expedienteId: string;
  numero: number;
  accion: "completar" | "corregir" | "revisar" | "sin-cambios";
  motivo: string;
  camposCompletados: string[];
  correcciones: NonNullable<SnapshotValoracion["correcciones"]>;
  snapshot?: SnapshotValoracion;
};

type ValoresBitacora = {
  total?: number;
  formacion?: number;
  categoria?: number;
  experiencia?: number;
  productividad?: number;
};

function numeroValoracionDeAccion(accion: string): number | undefined {
  if (/^Finalización de valoración$/i.test(accion.trim())) return 1;
  const match = /^Finalización de (?:la )?valoración\s+(\d+)$/i.exec(accion.trim());
  return match ? Number(match[1]) : undefined;
}

function parseoBitacora(expediente: Expediente, numero: number, cierreId?: string) {
  const candidatas = (expediente.bitacora ?? []).filter(
    (b) => numeroValoracionDeAccion(b.accion) === numero,
  );
  const entradas = cierreId
    ? candidatas.filter((b) => b.cierreId === cierreId)
    : candidatas;
  const campos = {
    total: /Puntaje total:\s*([0-9]+(?:[.,][0-9]+)?)/i,
    formacion: /Formación:\s*([0-9]+(?:[.,][0-9]+)?)/i,
    categoria: /Categoría:[^·]*\(([-0-9]+(?:[.,][0-9]+)?)\s*pts\)/i,
    experiencia: /Experiencia:\s*([0-9]+(?:[.,][0-9]+)?)/i,
    productividad: /Productividad:\s*([0-9]+(?:[.,][0-9]+)?)/i,
  } as const;
  const valoresPorEntrada: ValoresBitacora[] = entradas.map((entrada) => {
    const detalle = entrada.detalle ?? "";
    return Object.fromEntries(
      Object.entries(campos).flatMap(([campo, regex]) => {
        const match = regex.exec(detalle);
        return match
          ? [[campo, Number(match[1].replace(",", "."))]]
          : [];
      }),
    ) as ValoresBitacora;
  });
  const contradicciones: string[] = [];
  const cierres = new Set(
    candidatas.map((entrada) => entrada.cierreId).filter((id): id is string => !!id),
  );
  if (!cierreId) {
    if (cierres.size > 1) contradicciones.push("cierreId");
  }
  const valores: ValoresBitacora = {};
  for (const campo of Object.keys(campos) as (keyof ValoresBitacora)[]) {
    const unicos = Array.from(
      new Set(
        valoresPorEntrada
          .map((entrada) => entrada[campo])
          .filter((value): value is number => value !== undefined),
      ),
    );
    if (unicos.length > 1) {
      contradicciones.push(campo);
    } else if (unicos.length === 1) {
      valores[campo] = unicos[0];
    }
  }
  return {
    ...valores,
    cierreId: cierreId ?? (cierres.size === 1 ? Array.from(cierres)[0] : undefined),
    contradicciones,
  };
}

export function diagnosticarHistorico(expediente: Expediente): ResultadoMigracion[] {
  const numeros = new Set<number>();
  for (const h of expediente.historial ?? []) numeros.add(h.numero);
  for (let n = 1; n <= (expediente.numeroValoracion ?? 1); n++) numeros.add(n);

  return Array.from(numeros).sort((a, b) => a - b).map((numero) => {
    const existente = expediente.historial?.find((h) => h.numero === numero);
    if (existente?.estadoMigracion === "completo" && existente.fechaCierre) {
      return {
        expedienteId: expediente.id,
        numero,
        accion: "sin-cambios",
        motivo: "Ya fue migrado y tiene fecha de cierre verificable.",
        camposCompletados: [],
        correcciones: [],
        snapshot: existente,
      };
    }
    if (existente?.estadoMigracion === "revision") {
      return {
        expedienteId: expediente.id,
        numero,
        accion: "sin-cambios",
        motivo: "Ya quedó marcado para revisión; no se modifica automáticamente.",
        camposCompletados: [],
        correcciones: existente.correcciones ?? [],
        snapshot: existente,
      };
    }

    const bitacora = parseoBitacora(expediente, numero, existente?.cierreId);
    if (bitacora.contradicciones.length > 0) {
      const snapshot: SnapshotValoracion = existente
        ? { ...existente, estadoMigracion: "revision" }
        : {
            numero,
            fecha: "",
            usuario: "",
            categoria: "",
            puntosCategoria: 0,
            formacion: 0,
            experiencia: 0,
            productividad: 0,
            total: 0,
            registros: { formacion: 0, experiencia: 0, productividad: 0 },
            estadoMigracion: "revision",
            camposAusentes: [
              "puntosCategoria",
              "formacion",
              "experiencia",
              "productividad",
              "total",
            ],
          };
      return {
        expedienteId: expediente.id,
        numero,
        accion: "revisar",
        motivo: `Hay evidencias contradictorias para el mismo cierre en: ${bitacora.contradicciones.join(", ")}.`,
        camposCompletados: [],
        correcciones: existente?.correcciones ?? [],
        snapshot,
      };
    }
    const respaldos = [
      bitacora.total,
      bitacora.formacion,
      bitacora.categoria,
      bitacora.experiencia,
      bitacora.productividad,
    ].filter((value) => value !== undefined).length;

    if (!existente && respaldos === 0) {
      return {
        expedienteId: expediente.id,
        numero,
        accion: "revisar",
        motivo: "No hay snapshot ni respaldo verificable para esta valoración.",
        camposCompletados: [],
        correcciones: [],
        snapshot: {
          numero,
          fecha: "",
          usuario: "",
          categoria: "",
          puntosCategoria: 0,
          formacion: 0,
          experiencia: 0,
          productividad: 0,
          total: 0,
          registros: { formacion: 0, experiencia: 0, productividad: 0 },
          estadoMigracion: "revision",
        },
      };
    }

    if (!existente) {
      return {
        expedienteId: expediente.id,
        numero,
        accion: "completar",
        motivo: "La bitácora respalda solo algunos subtotales; no se reconstruyen detalles.",
        camposCompletados: Object.entries(bitacora)
          .filter(([, value]) => value !== undefined)
          .map(([key]) => key),
        correcciones: [],
        snapshot: {
          numero,
          fecha: bitacora ? "" : "",
          usuario: "",
          categoria: "",
          puntosCategoria: bitacora.categoria ?? 0,
          formacion: bitacora.formacion ?? 0,
          experiencia: bitacora.experiencia ?? 0,
          productividad: bitacora.productividad ?? 0,
          total: bitacora.total ?? 0,
          registros: { formacion: 0, experiencia: 0, productividad: 0 },
          estadoMigracion: respaldos > 0 ? "revision" : "revision",
          cierreId: bitacora.cierreId,
          camposAusentes: [
            ...(bitacora.categoria === undefined ? ["puntosCategoria"] : []),
            ...(bitacora.formacion === undefined ? ["formacion"] : []),
            ...(bitacora.experiencia === undefined ? ["experiencia"] : []),
            ...(bitacora.productividad === undefined ? ["productividad"] : []),
            ...(bitacora.total === undefined ? ["total"] : []),
          ],
        },
      };
    }

    if (existente.estadoMigracion === "completado") {
      return {
        expedienteId: expediente.id,
        numero,
        accion: "sin-cambios",
        motivo: "El registro ya fue completado por una migración.",
        camposCompletados: [],
        correcciones: existente.correcciones ?? [],
        snapshot: existente,
      };
    }

    const camposCompletados: string[] = [];
    const correcciones: NonNullable<SnapshotValoracion["correcciones"]> = [];
    const snapshot: SnapshotValoracion = { ...existente };

    const campos = [
      ["total", bitacora.total],
      ["formacion", bitacora.formacion],
      ["experiencia", bitacora.experiencia],
      ["productividad", bitacora.productividad],
      ["puntosCategoria", bitacora.categoria],
    ] as const;

    for (const [campo, respaldo] of campos) {
      if (respaldo === undefined) continue;
      const actual = snapshot[campo] as number | undefined;
      if (actual === undefined) {
        (snapshot as unknown as Record<string, unknown>)[campo] = respaldo;
        camposCompletados.push(campo);
      } else if (Math.abs(actual - respaldo) > 0.001) {
        correcciones.push({
          campo,
          anterior: actual,
          corregido: respaldo,
          fuente: "bitacora",
          motivo: "La bitacora de finalizacion respalda el valor original.",
        });
        (snapshot as unknown as Record<string, unknown>)[campo] = respaldo;
      }
    }

    snapshot.estadoMigracion = correcciones.length > 0 ? "completado" : "completo";
    snapshot.correcciones = correcciones;
    if (!snapshot.cierreId && bitacora.cierreId) snapshot.cierreId = bitacora.cierreId;
    const ausentes = new Set(snapshot.camposAusentes ?? []);
    for (const [campo] of campos) {
      if (snapshot[campo] === undefined) ausentes.add(campo);
      else ausentes.delete(campo);
    }
    snapshot.camposAusentes = Array.from(ausentes);
    if (!snapshot.fechaCierre && snapshot.fecha) snapshot.fechaCierre = snapshot.fecha;

    if (camposCompletados.length === 0 && correcciones.length === 0) {
      snapshot.estadoMigracion = "completo";
    }
    if (respaldos === 0 && !snapshot.fechaCierre) snapshot.estadoMigracion = "revision";

    return {
      expedienteId: expediente.id,
      numero,
      accion: correcciones.length > 0 ? "corregir" : camposCompletados.length > 0 ? "completar" : snapshot.estadoMigracion === "revision" ? "revisar" : "sin-cambios",
      motivo: correcciones.length > 0
        ? "Hay discrepancia demostrable entre snapshot y bitacora."
        : camposCompletados.length > 0
          ? "Se completaron solo campos respaldados por la bitacora."
          : snapshot.estadoMigracion === "revision"
            ? "Falta evidencia verificable o existen fuentes contradictorias."
            : "Las fuentes disponibles son consistentes.",
      camposCompletados,
      correcciones,
      snapshot,
    };
  });
}
