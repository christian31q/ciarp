import { useEffect, useRef, useState } from "react";
import { AppShell, type Route } from "./components/Layout";
import { StoreProvider, nuevoExpediente, resumenPuntaje, useStore, type Expediente, type UsuarioSistema, nowStr } from "./lib/store";
import { etiquetaCategoria, type ParametrosValoracion } from "./lib/rules";
import { type ConfigCategoriaEscalafon } from "./lib/escalafon";
import { Login } from "./views/Login";
import { Inicio } from "./views/Inicio";
import { Wizard } from "./views/wizard/Wizard";
import { Exportar } from "./views/Exportar";
import { Configuracion } from "./views/Configuracion";
import { Ayuda } from "./views/Ayuda";
import { getSession, signOut } from "./lib/auth";
import { InlineAlert } from "./components/ui";

const TITULOS: Record<Route, string> = {
  inicio: "Inicio",
  wizard: "Valoración para ingreso docente",
  exportar: "Valoraciones completadas",
  configuracion: "Configuración",
  ayuda: "Ayuda",
};

function resumenPuntajeTxt(
  e: Expediente,
  criterios: ConfigCategoriaEscalafon[],
  parametros: ParametrosValoracion,
): string {
  const r = resumenPuntaje(e, criterios, parametros);
  return `${r.total.toFixed(2)} pts · ${etiquetaCategoria(r.categoriaCalculada)}`;
}

function Aplicacion({ onLogout }: { onLogout: () => void }) {
  const { expedientes, usuario, guardar, criteriosEscalafon, parametrosValoracion } = useStore();
  const esDigitador = usuario.rol === "Digitador";
  const [route, setRoute] = useState<Route>("inicio");
  const [wizardExp, setWizardExp] = useState<Expediente | null>(null);
  const [configTab, setConfigTab] = useState("Perfil");
  const [operacion, setOperacion] = useState<"devolver" | "segunda" | null>(null);
  const [errorOperacion, setErrorOperacion] = useState<string | null>(null);
  const operacionEnCurso = useRef(false);

  const navegar = (r: Route, tab?: string) => {
    if (r === "configuracion") setConfigTab(tab ?? "Perfil");
    if (r === "wizard") {
      if (usuario.rol !== "Digitador") return; // solo digitadores crean
      setWizardExp(nuevoExpediente());
    }
    setRoute(r);
  };

  const nuevaValoracion = () => {
    if (usuario.rol !== "Digitador") return;
    setWizardExp(nuevoExpediente());
    setRoute("wizard");
  };

  const continuar = (id: string) => {
    const e = expedientes.find((x) => x.id === id);
    if (e) {
      if (e.esDemo) {
        // Clonar demo: se convierte en expediente real del usuario. El id lo
        // asigna el servidor al primer guardado.
        setWizardExp({ ...e, id: "", version: undefined, esDemo: false });
      } else {
        setWizardExp({ ...e });
      }
      setRoute("wizard");
    }
  };

  const devolverEdicion = async (id: string) => {
    if (!esDigitador || operacionEnCurso.current) return;
    const e = expedientes.find((x) => x.id === id);
    if (!e) return;
    operacionEnCurso.current = true;
    setOperacion("devolver");
    setErrorOperacion(null);
    const reabierto: Expediente = {
      ...e,
      estado: "En proceso",
      bitacora: [
        ...e.bitacora,
        {
          usuario: usuario.nombre,
          rol: usuario.rol,
          fecha: nowStr(),
          accion: "Devuelto a edición",
          elemento: "Expediente",
          detalle: "Valoración reabierta para corrección desde Valoraciones completadas.",
        },
      ],
    };
    try {
      const saved = await guardar(reabierto);
      setWizardExp(saved);
      setRoute("wizard");
    } catch (error) {
      console.error("[expedientes] Reopen failed", error);
      setErrorOperacion(error instanceof Error ? error.message : "No fue posible devolver la valoración a edición.");
    } finally {
      operacionEnCurso.current = false;
      setOperacion(null);
    }
  };

  // Segunda valoración: guarda el resultado actual en el histórico y abre una
  // nueva valoración sobre el mismo expediente sin sobrescribir el primer envío.
  const segundaValoracion = async (id: string) => {
    if (!esDigitador || operacionEnCurso.current) return;
    const e = expedientes.find((x) => x.id === id);
    if (!e) return;
    operacionEnCurso.current = true;
    setOperacion("segunda");
    setErrorOperacion(null);
    const numero = (e.numeroValoracion ?? 1) + 1;
    const reabierto: Expediente = {
      ...e,
      estado: "En proceso",
      numeroValoracion: numero,
      historial: [...(e.historial ?? [])],
      parametrosConfigVersion: parametrosValoracion.version,
      bitacora: [
        ...e.bitacora,
        {
          usuario: usuario.nombre,
          rol: usuario.rol,
          fecha: nowStr(),
          accion: `Inicio de la valoración ${numero}`,
          elemento: "Expediente",
          detalle: `Resultado anterior conservado en el histórico: ${resumenPuntajeTxt(e, criteriosEscalafon, parametrosValoracion)}.`,
        },
      ],
    };
    try {
      const saved = await guardar(reabierto);
      setWizardExp(saved);
      setRoute("wizard");
    } catch (error) {
      console.error("[expedientes] Second valuation failed", error);
      setErrorOperacion(error instanceof Error ? error.message : "No fue posible iniciar la segunda valoración.");
    } finally {
      operacionEnCurso.current = false;
      setOperacion(null);
    }
  };

  return (
    <AppShell route={route} title={TITULOS[route]} onNavigate={navegar} onLogout={onLogout}>
      {errorOperacion && (
        <InlineAlert tone="error">
          {errorOperacion} No se abrió el wizard y los datos permanecen sin cambios.
        </InlineAlert>
      )}
      {route === "inicio" && (
        <Inicio onNueva={nuevaValoracion} onContinuar={continuar} />
      )}
      {route === "wizard" && wizardExp && (
        <Wizard
          key={wizardExp.id || "nuevo"}
          inicial={wizardExp}
          onSalir={() => {
            setWizardExp(null);
            setRoute("inicio");
          }}
          onVerValoraciones={() => {
            setWizardExp(null);
            setRoute("exportar");
          }}
        />
      )}
      {route === "exportar" && <Exportar
          onDevolverEdicion={esDigitador && !operacion ? devolverEdicion : undefined}
          onSegundaValoracion={esDigitador && !operacion ? segundaValoracion : undefined}
          onContinuar={!esDigitador && !operacion ? continuar : undefined}
        />}
      {route === "configuracion" && <Configuracion tabInicial={configTab} />}
      {route === "ayuda" && <Ayuda />}
    </AppShell>
  );
}

export default function App() {
  const [usuarioAuth, setUsuarioAuth] = useState<UsuarioSistema | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);

  useEffect(() => {
    getSession()
      .then(setUsuarioAuth)
      .catch((error) => {
        console.error("[auth] Session restore failed", error);
        setUsuarioAuth(null);
      })
      .finally(() => setCargandoSesion(false));
  }, []);

  if (cargandoSesion) {
    return <div className="min-h-screen bg-bg" aria-label="Cargando sesión" />;
  }

  if (!usuarioAuth) {
    return <Login onLogin={(u) => setUsuarioAuth(u)} />;
  }

  return (
    <StoreProvider usuarioInicial={usuarioAuth}>
      <Aplicacion
        onLogout={() => {
          signOut()
            .catch((error) => {
              console.error("[auth] Sign-out failed", error);
            })
            .finally(() => setUsuarioAuth(null));
        }}
      />
    </StoreProvider>
  );
}
