"use client";

import { Suspense, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Card, Field, InlineAlert, PasswordInput } from "@/src/components/ui";
import { Logo } from "@/src/components/Layout";
import { restablecerContrasena } from "@/src/lib/auth";
import { useRouter, useSearchParams } from "next/navigation";

const MIN_LONGITUD = 12;

function RestablecerForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [errores, setErrores] = useState<{ nueva?: string; confirmar?: string }>({});
  const [cargando, setCargando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState("");
  const [exito, setExito] = useState(false);

  const enviar = async () => {
    const e: typeof errores = {};
    if (!nueva) e.nueva = "Ingrese la nueva contraseña.";
    else if (nueva.length < MIN_LONGITUD)
      e.nueva = `La contraseña debe tener al menos ${MIN_LONGITUD} caracteres.`;
    if (!confirmar) e.confirmar = "Confirme la nueva contraseña.";
    else if (confirmar !== nueva) e.confirmar = "Las contraseñas no coinciden.";
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    setCargando(true);
    setErrorGeneral("");
    try {
      await restablecerContrasena(token, nueva);
      setExito(true);
    } catch (error) {
      setErrorGeneral(
        error instanceof Error
          ? error.message
          : "No fue posible restablecer la contraseña.",
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center gap-4 text-center">
          <Logo variant="dark" />
          <h1 className="text-[22px] font-bold text-navy">Restablecer contraseña</h1>
        </div>

        <Card className="p-6 md:p-7">
          {!token ? (
            <div className="flex flex-col gap-4">
              <InlineAlert tone="error">
                Enlace inválido. Verifica el enlace recibido por correo o solicita uno nuevo.
              </InlineAlert>
              <Button variant="outline" onClick={() => router.replace("/")}>
                Volver a iniciar sesión
              </Button>
            </div>
          ) : exito ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 text-[14px] font-medium text-success">
                <CheckCircle2 className="size-5" />
                Contraseña restablecida correctamente.
              </div>
              <p className="text-[13px] text-text-secondary">
                Ya puedes iniciar sesión con tu nueva contraseña. Por seguridad, las demás sesiones fueron cerradas.
              </p>
              <Button onClick={() => router.replace("/")}>
                Ir a iniciar sesión
              </Button>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                enviar();
              }}
            >
              <p className="text-[13px] text-text-secondary">
                El enlace es válido por 30 minutos y solo puede usarse una vez.
              </p>
              <Field label="Nueva contraseña" required error={errores.nueva} hint={`Mínimo ${MIN_LONGITUD} caracteres.`}>
                <PasswordInput
                  value={nueva}
                  error={!!errores.nueva}
                  onChange={(e) => { setNueva(e.target.value); setErrores((p) => ({ ...p, nueva: undefined })); }}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirmar nueva contraseña" required error={errores.confirmar}>
                <PasswordInput
                  value={confirmar}
                  error={!!errores.confirmar}
                  onChange={(e) => { setConfirmar(e.target.value); setErrores((p) => ({ ...p, confirmar: undefined })); }}
                  autoComplete="new-password"
                />
              </Field>
              {errorGeneral && <InlineAlert tone="error">{errorGeneral}</InlineAlert>}
              <Button type="submit" className="w-full" loading={cargando}>
                {cargando ? "Restableciendo..." : "Restablecer contraseña"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function RestablecerContrasenaPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" aria-label="Cargando" />}>
      <RestablecerForm />
    </Suspense>
  );
}
