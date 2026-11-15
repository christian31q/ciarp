import type { Rol, UsuarioSistema } from "./store";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Rol;
  active: boolean;
  dependencia?: string;
};

type AuthResponse = {
  user?: AuthUser;
};

function toUsuario(user: AuthUser): UsuarioSistema {
  return {
    usuario: user.email,
    nombre: user.name,
    correo: user.email,
    dependencia: user.dependencia ?? "División de Gestión del Talento Humano",
    iniciales: user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase(),
    rol: user.role,
  };
}

async function readResponse(response: Response): Promise<AuthResponse> {
  const data = (await response.json().catch(() => null)) as
    | AuthResponse
    | { error?: string }
    | null;

  if (!response.ok || !data || !("user" in data) || !data.user) {
    throw new Error(
      data && "error" in data && data.error
        ? data.error
        : "No fue posible autenticar la cuenta.",
    );
  }

  return data;
}

// Inicia sesión. El rol NO se autodeclara: el servidor lo deriva de la cuenta.
export async function signIn(
  email: string,
  password: string,
): Promise<UsuarioSistema> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });

  const data = await readResponse(response);
  return toUsuario(data.user!);
}

export async function getSession(): Promise<UsuarioSistema | null> {
  const response = await fetch("/api/auth/session", {
    credentials: "include",
    cache: "no-store",
  });

  if (response.status === 401) return null;
  const data = await readResponse(response);
  return toUsuario(data.user!);
}

export async function signOut(): Promise<void> {
  const response = await fetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({}),
  });

  if (!response.ok) {
    throw new Error("No fue posible cerrar la sesión.");
  }
}

// Solicita el restablecimiento de contraseña.
// El servidor responde el mismo mensaje genérico exista o no la cuenta
// (anti-enumeración), así que no distinguimos ese caso aquí.
export async function solicitarRestablecer(email: string): Promise<void> {
  const response = await fetch("/api/auth/request-password-reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });

  if (!response.ok) {
    throw new Error("No fue posible solicitar el restablecimiento.");
  }
}

// Restablece la contraseña con el token de un solo uso.
export async function restablecerContrasena(
  token: string,
  newPassword: string,
): Promise<void> {
  const response = await fetch("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });

  if (!response.ok) {
    throw new Error("El enlace es inválido o venció. Solicita uno nuevo.");
  }
}

// Cambia la contraseña del usuario autenticado (flujo de Configuración).
export async function cambiarContrasena(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const response = await fetch("/api/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true }),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new Error(
      data?.message || data?.error || "No fue posible cambiar la contraseña.",
    );
  }
}
