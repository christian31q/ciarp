import { auth, DEPENDENCIA_POR_DEFECTO } from "@/lib/auth";
import { getMongoDb } from "@/lib/mongodb";

type LoginBody = {
  email?: unknown;
  password?: unknown;
};

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isRole(value: unknown): value is "Digitador" | "Administrador" {
  return value === "Digitador" || value === "Administrador";
}

// Reenvía solo las cabeceras relevantes para Better Auth. Copiar `content-length`
// del request original provoca cuerpos truncados, pero el `content-type` SÍ debe
// declararse o Better Auth responde 415.
function cabecerasReenviadas(request: Request): Headers {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of [
    "cookie",
    "origin",
    "user-agent",
    "x-forwarded-for",
    "x-real-ip",
  ]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

export async function POST(request: Request) {
  let body: LoginBody;

  try {
    body = (await request.json()) as LoginBody;
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? normalizarEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return Response.json({ error: "Invalid credentials" }, { status: 401 });
  }

  try {
    // Pre-chequeo de cuenta activa. Better Auth no conoce el flag `active`,
    // así que lo validamos aquí antes de delegar el sign-in.
    const user = await (await getMongoDb()).collection("user").findOne<{
      name?: unknown;
      role?: unknown;
      active?: unknown;
      dependencia?: unknown;
    }>({ email });

    if (!user || user.active !== true || !isRole(user.role)) {
      // Mismo mensaje genérico exista o no la cuenta (anti-enumeración).
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const authRequest = new Request(
      new URL("/api/auth/sign-in/email", request.url),
      {
        method: "POST",
        headers: cabecerasReenviadas(request),
        body: JSON.stringify({ email, password }),
      },
    );

    const response = await auth.handler(authRequest);
    if (!response.ok) {
      // Normaliza el cuerpo de error: Better Auth devuelve `{message}` y nuestro
      // pre-chequeo `{error}`. El cliente debe recibir siempre la misma forma, y
      // nunca el mensaje exacto (que distinguiría cuenta inexistente de
      // contraseña incorrecta).
      if (response.status === 429) {
        return Response.json(
          { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
          { status: 429 },
        );
      }
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // El id y el nombre provienen de la respuesta de Better Auth (autoritativa);
    // el rol y la dependencia, del documento en Mongo con su fallback.
    const data = (await response.json().catch(() => null)) as {
      user?: { id?: unknown; name?: unknown };
    } | null;

    // CRÍTICO: la respuesta de Better Auth trae `Set-Cookie` con el token de
    // sesión. Si se construye una respuesta nueva sin reenviar esas cabeceras,
    // el cliente recibe "login exitoso" pero sin sesión y toda petición
    // posterior responde 401.
    const headers = new Headers({ "Content-Type": "application/json" });
    for (const cookie of response.headers.getSetCookie()) {
      headers.append("set-cookie", cookie);
    }

    return Response.json(
      {
        user: {
          id: typeof data?.user?.id === "string" ? data.user.id : "",
          name:
            typeof data?.user?.name === "string"
              ? data.user.name
              : typeof user.name === "string"
                ? user.name
                : "",
          email,
          role: user.role,
          active: true,
          dependencia:
            typeof user.dependencia === "string"
              ? user.dependencia
              : DEPENDENCIA_POR_DEFECTO,
        },
      },
      { headers },
    );
  } catch (error) {
    console.error("[auth login] Authentication failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });

    return Response.json({ error: "Authentication unavailable" }, { status: 503 });
  }
}
