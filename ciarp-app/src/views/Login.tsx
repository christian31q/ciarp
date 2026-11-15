import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Card, Field, InlineAlert, Input, PasswordInput } from "../components/ui";
import { Logo } from "../components/Layout";
import { signIn, solicitarRestablecer } from "../lib/auth";
import type { UsuarioSistema } from "../lib/store";

export function Login({ onLogin }: { onLogin: (u: UsuarioSistema) => void }) {
  const [vista, setVista] = useState<"login" | "recuperar" | "enviado">("login");
  const [usuario, setUsuario] = useState("");
  const [pass, setPass] = useState("");
  const [errores, setErrores] = useState<{ usuario?: string; pass?: string }>({});
  const [correo, setCorreo] = useState("");
  const [cargando, setCargando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState("");

  // Estado del flujo de recuperación de contraseña.
  const [recuperando, setRecuperando] = useState(false);
  const [errorRecuperacion, setErrorRecuperacion] = useState("");

  const entrar = async () => {
    const e: typeof errores = {};
    if (!usuario.trim()) e.usuario = "Ingrese su correo.";
    if (!pass.trim()) e.pass = "Ingrese su contraseña.";
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    setCargando(true);
    setErrorGeneral("");
    try {
      const authenticatedUser = await signIn(usuario.trim(), pass);
      onLogin(authenticatedUser);
    } catch (error) {
      setErrorGeneral(
        error instanceof Error
          ? error.message
          : "No fue posible iniciar sesión.",
      );
    } finally {
      setCargando(false);
    }
  };

  const solicitarRecuperacion = async () => {
    if (!correo.trim()) {
      setErrorRecuperacion("Ingrese su correo institucional.");
      return;
    }
    setRecuperando(true);
    setErrorRecuperacion("");
    try {
      await solicitarRestablecer(correo);
      // Mensaje genérico a propósito: no confirma si la cuenta existe o no.
      setVista("enviado");
    } catch (error) {
      setErrorRecuperacion(
        error instanceof Error
          ? error.message
          : "No fue posible solicitar el restablecimiento.",
      );
    } finally {
      setRecuperando(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-bg">
      {/* Panel izquierdo: branding — visible solo en pantallas grandes */}
      <div className="hidden lg:flex lg:w-[52%] xl:w-[55%] flex-col items-center justify-center bg-navy px-12 py-16 text-white">
        <div className="max-w-[420px] text-center">
          <Logo variant="light" />
          <p className="mt-8 text-[12px] font-semibold uppercase tracking-[0.14em] text-yellow">CIARP</p>
          <h1 className="mt-2 text-[28px] font-bold leading-snug xl:text-[34px]">
            Valoración para ingreso docente
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-white/70">
            Registro, validación y valoración de la hoja de vida según el Decreto 1279 de 2002
          </p>
          <div className="mt-10 grid grid-cols-2 gap-4 text-left">
            {[
              { titulo: "Puntaje en tiempo real", desc: "Cálculo automático mientras se digita" },
              { titulo: "Auditoría completa", desc: "Registro de cada modificación con usuario y fecha" },
              { titulo: "Categoría automática", desc: "Calculada desde formación y experiencia" },
              { titulo: "Expediente PDF", desc: "Descarga directa sin salir del sistema" },
            ].map((item) => (
              <div key={item.titulo} className="rounded-[10px] bg-white/8 px-4 py-3">
                <p className="text-[13px] font-semibold text-yellow">{item.titulo}</p>
                <p className="mt-0.5 text-[12px] leading-snug text-white/60">{item.desc}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-[11px] text-white/40">
            Herramienta de apoyo institucional. No sustituye la decisión del Comité Interno ni el acto administrativo de reconocimiento de puntos.
          </p>
        </div>
      </div>

      {/* Panel derecho: formulario */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 lg:px-12">
        <div className="w-full max-w-[440px]">
          {/* Header visible solo en móvil/tablet */}
          <div className="mb-6 flex flex-col items-center gap-4 text-center lg:hidden">
            <Logo variant="dark" />
            <div>
              <h1 className="text-[22px] font-bold text-navy">
                Valoración para ingreso docente
              </h1>
              <p className="mt-1 text-[14px] text-text-secondary">
                CIARP · Decreto 1279 de 2002
              </p>
            </div>
          </div>
          {/* Header compacto solo en escritorio */}
          <div className="mb-6 hidden flex-col gap-1 lg:flex">
            <h2 className="text-[22px] font-bold text-navy">Iniciar sesión</h2>
            <p className="text-[14px] text-text-secondary">Ingrese con su cuenta institucional.</p>
          </div>

        <Card className="p-6 md:p-7">
          {vista === "login" && (
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => { e.preventDefault(); entrar(); }}
            >
              <div className="flex flex-col gap-3">
                <Field label="Correo" required error={errores.usuario}>
                  <Input
                    value={usuario}
                    error={!!errores.usuario}
                    onChange={(e) => { setUsuario(e.target.value); setErrores((prev) => ({ ...prev, usuario: undefined })); }}
                    autoComplete="email"
                    placeholder="usuario@unimilitar.edu.co"
                  />
                </Field>
                <Field label="Contraseña" required error={errores.pass}>
                  <PasswordInput
                    value={pass}
                    error={!!errores.pass}
                    onChange={(e) => { setPass(e.target.value); setErrores((prev) => ({ ...prev, pass: undefined })); }}
                    autoComplete="current-password"
                    placeholder="Ingrese su contraseña"
                  />
                </Field>
              </div>

              {errorGeneral && <InlineAlert tone="error">{errorGeneral}</InlineAlert>}

              <Button type="submit" className="w-full" loading={cargando}>
                {cargando ? "Verificando..." : "Iniciar sesión"}
              </Button>
              <button
                type="button"
                onClick={() => { setVista("recuperar"); setErrorRecuperacion(""); setCorreo(""); }}
                className="mx-auto text-[13px] font-semibold text-navy hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </form>
          )}

          {vista === "recuperar" && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => { e.preventDefault(); solicitarRecuperacion(); }}
            >
              <div>
                <h2 className="text-[18px] font-semibold text-navy">Recuperar contraseña</h2>
                <p className="mt-1 text-[13px] text-text-secondary">
                  Ingresa tu correo institucional para solicitar la recuperación.
                </p>
              </div>
              <Field label="Correo institucional" required error={errorRecuperacion}>
                <Input
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@unimilitar.edu.co"
                />
              </Field>
              {errorRecuperacion && <InlineAlert tone="error">{errorRecuperacion}</InlineAlert>}
              <Button type="submit" className="w-full" loading={recuperando}>
                {recuperando ? "Enviando..." : "Solicitar recuperación"}
              </Button>
              <button
                type="button"
                onClick={() => setVista("login")}
                className="mx-auto text-[13px] font-semibold text-navy hover:underline"
              >
                Volver a iniciar sesión
              </button>
            </form>
          )}

          {vista === "enviado" && (
            <div className="flex flex-col gap-4">
              <InlineAlert tone="success">
                Si el correo existe, enviaremos las instrucciones de recuperación al correo institucional asociado.
              </InlineAlert>
              <div className="flex items-center gap-2 text-[13px] text-text-secondary">
                <CheckCircle2 className="size-4 text-success" />
                Solicitud registrada correctamente.
              </div>
              <Button variant="outline" className="w-full" onClick={() => setVista("login")}>
                Volver a iniciar sesión
              </Button>
            </div>
          )}
        </Card>

          <p className="mt-5 text-center text-[12px] text-text-secondary lg:hidden">
            Herramienta de apoyo institucional. No sustituye la decisión del Comité Interno ni el
            acto administrativo de reconocimiento de puntos.
          </p>
        </div>
      </div>
    </div>
  );
}
