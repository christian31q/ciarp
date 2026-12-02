import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { betterAuth } from "better-auth";
import { getMongoDbReference } from "@/lib/mongodb";
import { enviarCorreoReset } from "@/lib/email";

// Dependencia por defecto. Los usuarios existentes que aún no tengan el campo
// `dependencia` en Mongo reciben este valor en las capas que lo leen.
export const DEPENDENCIA_POR_DEFECTO = "División de Gestión del Talento Humano";

function trustedOriginsFromEnv(): string[] {
  return (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

// Permite que el mismo despliegue funcione en el dominio de producción y en las
// URLs de preview de Vercel sin cambiar variables entre entornos. Si no se
// define BETTER_AUTH_ALLOWED_HOSTS se conserva el comportamiento de URL estática.
function baseURLFromEnv(): string | { allowedHosts: string[]; protocol: "https"; fallback: string } | undefined {
  const appUrl = process.env.BETTER_AUTH_URL?.trim();
  const allowedHosts = (process.env.BETTER_AUTH_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);

  if (appUrl && allowedHosts.length > 0) {
    return { allowedHosts, protocol: "https", fallback: appUrl };
  }

  return appUrl;
}

function crearInstanciaAuth() {
  return betterAuth({
    database: mongodbAdapter(getMongoDbReference(), { transaction: false }),
    baseURL: baseURLFromEnv(),
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: trustedOriginsFromEnv(),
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
        void enviarCorreoReset({ to: user.email, resetUrl }).catch((error) => {
          // Sin await para no filtrar por latencia; el fallo se registra sin
          // incluir el token ni la URL de restablecimiento.
          console.error(
            "[auth] No fue posible enviar el correo de restablecimiento",
            error instanceof Error ? error.name : "UnknownError",
          );
        });
      },
    },
    // Rate limiting explícito y persistente (sobrevive reinicios en un solo nodo).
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
}

export type AuthInstance = ReturnType<typeof crearInstanciaAuth>;

let instanciaAuth: AuthInstance | undefined;

// Inicialización perezosa: el build de Next.js evalúa los módulos de las rutas
// para recolectar su configuración. Si Better Auth se construyera al importar,
// el build exigiría MONGODB_URI/SECRET y fallaría en Vercel cuando esas
// variables no están disponibles en tiempo de compilación.
export function getAuth(): AuthInstance {
  instanciaAuth ??= crearInstanciaAuth();
  return instanciaAuth;
}

export const auth: AuthInstance = new Proxy({} as AuthInstance, {
  get(_target, prop) {
    const instancia = getAuth() as unknown as Record<string | symbol, unknown>;
    const valor = instancia[prop];
    return typeof valor === "function" ? valor.bind(instancia) : valor;
  },
  // `toNextJsHandler` decide con `"handler" in auth`; el operador `in` consulta
  // el target del proxy, así que hay que delegarlo también.
  has(_target, prop) {
    return prop in getAuth();
  },
});
