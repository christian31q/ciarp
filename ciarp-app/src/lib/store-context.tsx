import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  EXPEDIENTES_DEMO,
  type Expediente,
  type StoreCtx,
  type UsuarioSistema,
} from "./store";
import {
  DEFAULT_CRITERIOS_ESCALAFON,
  type ConfigCategoriaEscalafon,
} from "./escalafon";
import {
  DEFAULT_PARAMETROS_VALORACION,
  type ParametrosValoracion,
} from "./rules";

// Contexto aislado del store. Se mantiene en un módulo dedicado para que
// editar las utilidades de cálculo en store.tsx no recree el contexto y
// rompa el árbol montado durante Hot Module Replacement.
const StoreContext = createContext<StoreCtx | null>(null);

export function StoreProvider({
  children,
  usuarioInicial,
}: {
  children: ReactNode;
  usuarioInicial: UsuarioSistema;
}) {
  const [persistidos, setPersistidos] = useState<Expediente[]>([]);
  const [mostrarDemos, setMostrarDemos] = useState(false);
  const [criteriosEscalafon, setCriteriosEscalafon] = useState<ConfigCategoriaEscalafon[]>(
    DEFAULT_CRITERIOS_ESCALAFON,
  );
  const [parametrosValoracion, setParametrosValoracion] = useState<ParametrosValoracion>(
    DEFAULT_PARAMETROS_VALORACION,
  );
  const expedientes = useMemo(
    () =>
      mostrarDemos && usuarioInicial.rol === "Digitador"
        ? [...persistidos, ...EXPEDIENTES_DEMO.map((e) => ({ ...e, esDemo: true }))]
        : persistidos,
    [mostrarDemos, persistidos, usuarioInicial.rol],
  );

  useEffect(() => {
    fetch("/api/expedientes", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("No fue posible cargar los expedientes.");
        setMostrarDemos(
          response.headers.get("X-CIARP-Show-Demo-Expedientes") === "true",
        );
        return (await response.json()) as Expediente[];
      })
      .then(setPersistidos)
      .catch((error) => console.error("[expedientes] Load failed", error));

    fetch("/api/criterios-escalafon", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as {
          criterios?: ConfigCategoriaEscalafon[];
        };
        if (Array.isArray(data?.criterios) && data.criterios.length > 0) {
          setCriteriosEscalafon(data.criterios);
        }
        return null;
      })
      .catch((error) => console.error("[criterios-escalafon] Load failed", error));

    fetch("/api/parametros-valoracion", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as {
          parametros?: ParametrosValoracion;
        };
        if (data.parametros) setParametrosValoracion(data.parametros);
        return null;
      })
      .catch((error) => console.error("[parametros-valoracion] Load failed", error));
  }, []);

  const upsert = useCallback((e: Expediente) => {
    setPersistidos((prev) => {
      const i = prev.findIndex((x) => x.id === e.id);
      if (i === -1) return [e, ...prev];
      const copy = [...prev];
      copy[i] = e;
      return copy;
    });
  }, []);

  const guardar = useCallback(async (e: Expediente): Promise<Expediente> => {
    // Un demo abierto para editar se convierte en expediente real del usuario:
    // no tiene `version`, así que se envía como POST y el servidor le asigna un
    // id nuevo y descarta la marca `esDemo`.
    const response = await fetch(
      e.version ? `/api/expedientes/${encodeURIComponent(e.id)}` : "/api/expedientes",
      {
        method: e.version ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(e),
      },
    );
    const data = (await response.json().catch(() => null)) as
      | Expediente
      | { error?: string; expediente?: Expediente }
      | null;
    if (!response.ok) {
      const error =
        data && "error" in data && data.error
          ? data.error
          : "No fue posible guardar el expediente.";
      throw Object.assign(new Error(error), {
        status: response.status,
        expediente: data && "expediente" in data ? data.expediente : undefined,
      });
    }
    const saved = data as Expediente;
    // Una vigencia puede haberse actualizado desde otra sesión mientras se
    // diligenciaba el borrador. Usa el valor que acaba de confirmar el servidor.
    const anio = saved.vigenciaPunto;
    if (saved.estado === "En proceso" && anio && saved.valorPunto > 0) {
      setParametrosValoracion((prev) => prev.valoresPunto[anio] === saved.valorPunto
        ? prev
        : { ...prev, valoresPunto: { ...prev.valoresPunto, [anio]: saved.valorPunto } });
    }
    setPersistidos((prev) => {
      const index = prev.findIndex((item) => item.id === saved.id);
      return index === -1 ? [saved, ...prev] : prev.map((item, i) => (i === index ? saved : item));
    });
    return saved;
  }, []);

  const guardarCriteriosEscalafon = useCallback(
    async (criterios: ConfigCategoriaEscalafon[]): Promise<ConfigCategoriaEscalafon[]> => {
      const response = await fetch("/api/criterios-escalafon", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ criterios }),
      });
      const data = (await response.json().catch(() => null)) as {
        criterios?: ConfigCategoriaEscalafon[];
        error?: string;
      } | null;
      if (!response.ok || !data?.criterios) {
        throw new Error(data?.error || "No fue posible guardar los criterios de escalafón.");
      }
      setCriteriosEscalafon(data.criterios);
      return data.criterios;
    },
    [],
  );

  const guardarParametrosValoracion = useCallback(
    async (parametros: ParametrosValoracion): Promise<ParametrosValoracion> => {
      const response = await fetch("/api/parametros-valoracion", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ parametros }),
      });
      const data = (await response.json().catch(() => null)) as {
        parametros?: ParametrosValoracion;
        error?: string;
      } | null;
      if (!response.ok || !data?.parametros) {
        throw new Error(data?.error || "No fue posible guardar los parámetros.");
      }
      setParametrosValoracion(data.parametros);
      return data.parametros;
    },
    [],
  );

  const value = useMemo(
    () => ({
      usuario: usuarioInicial,
      expedientes,
      criteriosEscalafon,
      parametrosValoracion,
      upsert,
      guardar,
      guardarCriteriosEscalafon,
      guardarParametrosValoracion,
    }),
    [usuarioInicial, expedientes, criteriosEscalafon, parametrosValoracion, upsert, guardar, guardarCriteriosEscalafon, guardarParametrosValoracion],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore fuera de StoreProvider");
  return ctx;
}
