import type { Db } from "mongodb";
import { VALORES_PUNTO_INICIALES, puntoVigente, type ParametrosValoracion } from "@/src/lib/rules";
import type { Expediente } from "@/src/lib/store";

type Configuracion = Omit<ParametrosValoracion, "valoresPunto"> & {
  _id: string;
  valoresPunto?: Record<string, number>;
  actualizado: string;
  actualizadoPor: string;
};

export function coleccionParametros(db: Db) {
  return db.collection<Configuracion>("parametros_valoracion");
}

export function valoresValidos(valores: unknown): valores is Record<string, number> {
  return !!valores && typeof valores === "object" && !Array.isArray(valores) &&
    Object.entries(valores).every(([anio, valor]) =>
      /^[1-9]\d{3}$/.test(anio) && Number.isSafeInteger(valor) && valor > 0,
    );
}

// El valor monetario corresponde a la configuración institucional, incluso si
// el navegador envía un borrador antiguo o una sesión con parámetros anteriores.
export async function aplicarPuntoVigente(db: Db, exp: Expediente) {
  const config = await coleccionParametros(db).findOne({ _id: "default" }, { projection: { valoresPunto: 1 } });
  const punto = puntoVigente({ ...VALORES_PUNTO_INICIALES, ...config?.valoresPunto });
  Object.assign(exp, punto);
  if (exp.estado === "Completada") {
    const cierre = exp.historial?.find((h) => h.numero === (exp.numeroValoracion ?? 1));
    if (cierre) Object.assign(cierre, punto);
  }
}
