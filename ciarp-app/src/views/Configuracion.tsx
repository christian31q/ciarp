import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import {
  Button,
  Card,
  Field,
  InlineAlert,
  Input,
  PasswordInput,
  Tabs,
} from "../components/ui";
import { useStore } from "../lib/store";
import { cambiarContrasena } from "../lib/auth";
import {
  PARAMS,
  PUNTOS_CATEGORIA,
  PUNTOS_FORMACION,
  TOPE_PRODUCTIVIDAD,
} from "../lib/rules";

const TABS = ["Perfil", "Seguridad", "Parámetros de valoración"];
const MIN_LONGITUD = 12;

export function Configuracion({ tabInicial = "Perfil" }: { tabInicial?: string }) {
  const { usuario } = useStore();
  const [tab, setTab] = useState(tabInicial);

  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden">
        <div className="px-5 pt-2">
          <Tabs tabs={TABS} active={tab} onChange={setTab} />
        </div>
        <div className="p-5 md:p-6">
          {tab === "Perfil" && <Perfil usuario={usuario} />}
          {tab === "Seguridad" && <Seguridad />}
          {tab === "Parámetros de valoración" && <Parametros />}
        </div>
      </Card>
    </div>
  );
}

function Perfil({ usuario }: { usuario: ReturnType<typeof useStore>["usuario"] }) {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <InlineAlert tone="info">
        Los datos de la cuenta (correo, dependencia y rol) son administrados por el
        administrador del sistema y no se modifican desde esta pantalla.
      </InlineAlert>
      <Field label="Nombre">
        <Input value={usuario.nombre} readOnly disabled />
      </Field>
      <Field label="Correo institucional">
        <Input value={usuario.correo} type="email" readOnly disabled />
      </Field>
      <Field label="Dependencia">
        <Input value={usuario.dependencia} readOnly disabled />
      </Field>
      <Field label="Rol">
        <Input value={usuario.rol} readOnly disabled />
      </Field>
    </div>
  );
}

function Seguridad() {
  const [f, setF] = useState({ actual: "", nueva: "", confirmar: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.actual) errs.actual = "Ingrese la contraseña actual.";
    if (!f.nueva) errs.nueva = "Ingrese la nueva contraseña.";
    else if (f.nueva.length < MIN_LONGITUD)
      errs.nueva = `La contraseña debe tener al menos ${MIN_LONGITUD} caracteres.`;
    if (!f.confirmar) errs.confirmar = "Confirme la nueva contraseña.";
    else if (f.confirmar !== f.nueva) errs.confirmar = "Las contraseñas no coinciden.";
    setErr(errs);
    setErrorGeneral("");
    if (Object.keys(errs).length > 0) return;

    setCargando(true);
    try {
      await cambiarContrasena(f.actual, f.nueva);
      setOk(true);
      setF({ actual: "", nueva: "", confirmar: "" });
      setTimeout(() => setOk(false), 3000);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "No fue posible cambiar la contraseña.";
      // El mensaje genérico de Better Auth ante contraseña actual incorrecta.
      setErrorGeneral(
        /contraseña|password|invalid|incorrect/i.test(msg)
          ? "La contraseña actual no es correcta."
          : msg,
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <form className="flex max-w-xl flex-col gap-4" onSubmit={submit}>
      <Field label="Contraseña actual" required error={err.actual}>
        <PasswordInput
          value={f.actual}
          error={!!err.actual}
          autoComplete="current-password"
          onChange={(e) => setF({ ...f, actual: e.target.value })}
        />
      </Field>
      <Field
        label="Nueva contraseña"
        required
        error={err.nueva}
        hint={`Mínimo ${MIN_LONGITUD} caracteres.`}
      >
        <PasswordInput
          value={f.nueva}
          error={!!err.nueva}
          autoComplete="new-password"
          onChange={(e) => setF({ ...f, nueva: e.target.value })}
        />
      </Field>
      <Field label="Confirmar nueva contraseña" required error={err.confirmar}>
        <PasswordInput
          value={f.confirmar}
          error={!!err.confirmar}
          autoComplete="new-password"
          onChange={(e) => setF({ ...f, confirmar: e.target.value })}
        />
      </Field>
      {errorGeneral && <InlineAlert tone="error">{errorGeneral}</InlineAlert>}
      {ok && (
        <InlineAlert tone="success">
          Contraseña actualizada. Las demás sesiones fueron cerradas por seguridad.
        </InlineAlert>
      )}
      <div>
        <Button type="submit" variant="secondary" loading={cargando}>
          {cargando ? "Cambiando..." : "Cambiar contraseña"}
        </Button>
      </div>
    </form>
  );
}

function Parametros() {
  const filas = [
    { a: "Título de pregrado", v: PUNTOS_FORMACION.pregrado },
    { a: "Máximo posgrados", v: PUNTOS_FORMACION.maxPosgradoGeneral },
    { a: "Categoría · Profesor Asistente", v: PUNTOS_CATEGORIA["Profesor Asistente"] },
    { a: "Categoría · Profesor Asociado", v: PUNTOS_CATEGORIA["Profesor Asociado"] },
    { a: "Categoría · Profesor Titular", v: PUNTOS_CATEGORIA["Profesor Titular"] },
    { a: "Tope productividad · Titular", v: TOPE_PRODUCTIVIDAD["Profesor Titular"] },
  ];
  return (
    <div className="flex flex-col gap-4">
      <InlineAlert tone="info">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="size-3.5" /> Los parámetros de valoración son administrados por usuarios
          autorizados. Esta vista es de consulta.
        </span>
      </InlineAlert>
      <div className="overflow-x-auto rounded-[8px] border border-border-soft">
        <table className="w-full min-w-[520px] text-[14px]">
          <thead>
            <tr className="border-b border-border-soft bg-bg/60 text-left text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
              <th className="px-4 py-3">Apartado / parámetro</th>
              <th className="px-4 py-3 text-right">Valor en puntos</th>
              <th className="px-4 py-3">Vigencia</th>
              <th className="px-4 py-3">Versión</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.a} className="border-b border-border-soft last:border-0">
                <td className="px-4 py-3 text-text-primary">{f.a}</td>
                <td className="px-4 py-3 text-right tabular-nums font-semibold text-navy">{f.v}</td>
                <td className="px-4 py-3 text-text-secondary">{PARAMS.vigencia}</td>
                <td className="px-4 py-3 tabular-nums text-text-secondary">{PARAMS.version}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
