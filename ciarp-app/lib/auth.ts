import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { betterAuth } from "better-auth";
import { getMongoDbReference } from "@/lib/mongodb";
import { enviarCorreoReset } from "@/lib/email";

const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Dependencia por defecto. Los usuarios existentes que aún no tengan el campo
// `dependencia` en Mongo reciben este valor en las capas que lo leen.
export const DEPENDENCIA_POR_DEFECTO = "División de Gestión del Talento Humano";

export const auth = betterAuth({
  database: mongodbAdapter(getMongoDbReference(), { transaction: false }),
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.BETTER_AUTH_ALLOW_SIGN_UP !== "true",
    minPasswordLength: 12,
    maxPasswordLength: 128,
    // Token de restablecimiento de un solo uso con expiración de 30 min.
    resetPasswordTokenExpiresIn: 1800,
    // Al restablecer la contraseña, revoca el resto de sesiones para que las
    // credenciales anteriores queden inutilizadas.
    revokeSessionsOnPasswordReset: true,
    // Envío del correo de reset. NO se hace await a propósito: anti-timing
    // (evita que la latencia del correo filtre si la cuenta existe).
    sendResetPassword: async ({ user, token }) => {
      const base =
        process.env.NEXT_PUBLIC_APP_URL ??
        process.env.BETTER_AUTH_URL ??
        "http://localhost:3000";
      const resetUrl = `${base.replace(/\/$/, "")}/restablecer-contrasena?token=${token}`;
      void enviarCorreoReset({ to: user.email, resetUrl });
    },
  },
  // Rate limiting explícito y persistente (sobrevive reinicios en un solo nodo).
  // Se puede desactivar solo en entornos de prueba (`BETTER_AUTH_RATE_LIMIT_DISABLED`).
  rateLimit: {
    enabled: process.env.BETTER_AUTH_RATE_LIMIT_DISABLED !== "true",
    window: 10,
    max: 100,
    storage: "database",
    modelName: "rateLimit",
    // La clave del bucket es `ip|path`: el límite es POR IP, no por usuario, y
    // cuenta también los inicios de sesión exitosos. El valor por defecto de
    // Better Auth (3 intentos / 10 s) funciona en una demo, pero en una oficina
    // detrás de un NAT tres personas entrando a la misma hora bloquean a la
    // cuarta. 10 intentos por minuto y por IP sigue haciendo inviable la fuerza
    // bruta contra la política de 12 caracteres, sin castigar el uso legítimo.
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/request-password-reset": { window: 60, max: 3 },
      "/reset-password": { window: 60, max: 5 },
    },
  },
  user: {
    additionalFields: {
      // Campos de dominio, propiedad del servidor (input: false evita que el
      // cliente pueda autodeclararlos en el sign-up).
      role: {
        type: "string",
        required: false,
        defaultValue: "Digitador",
        input: false,
      },
      active: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
      dependencia: {
        type: "string",
        required: false,
        defaultValue: DEPENDENCIA_POR_DEFECTO,
        input: false,
      },
    },
  },
});
