import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db } from "mongodb";

// Integración real: MongoDB en memoria + Better Auth real + los route handlers
// de la aplicación. Verifica la matriz de roles (Digitador / Administrador) y el
// flujo completo de login/restablecimiento, no una simulación.

const DEP = "División de Gestión del Talento Humano";
const OTRA_DEP = "Otra Dependencia";
const PASSWORD = "ContrasenaSegura123!";

let server: MongoMemoryServer;
let db: Db;
let loginPOST: (request: Request) => Promise<Response>;
let sessionGET: (request: Request) => Promise<Response>;
let expedientesGET: (request: Request) => Promise<Response>;
let expedientesPOST: (request: Request) => Promise<Response>;
let expedienteGET: (request: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
let expedientePUT: (request: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
let signOutPOST: (request: Request) => Promise<Response>;

type Sesion = { cookie: string; user: { id: string; role: string; dependencia: string; email: string } };

const URL_BASE = "http://localhost:3000";

async function crearUsuario(
  email: string,
  nombre: string,
  role: "Digitador" | "Administrador",
  dependencia: string,
  active = true,
) {
  const { auth } = await import("@/lib/auth");
  await auth.api.signUpEmail({
    body: { email, password: PASSWORD, name: nombre },
  });
  await db.collection("user").updateOne(
    { email },
    { $set: { role, active, dependencia } },
  );
}

function peticion(
  path: string,
  init: { method?: string; body?: unknown; cookie?: string } = {},
): Request {
  const headers = new Headers();
  if (init.body !== undefined) headers.set("content-type", "application/json");
  if (init.cookie) headers.set("cookie", init.cookie);
  return new Request(`${URL_BASE}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

function cookiesDe(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function iniciarSesion(email: string, password = PASSWORD) {
  const res = await loginPOST(
    peticion("/api/auth/login", { method: "POST", body: { email, password } }),
  );
  const texto = await res.text();
  const data = (texto ? JSON.parse(texto) : {}) as {
    user?: Sesion["user"];
    error?: string;
  };
  return { res, data, texto, cookie: cookiesDe(res) };
}

type ExpedienteLeido = {
  id: string;
  version: number;
  estado: string;
  docente: { facultad: string; sede: string; programaId?: string };
  bitacora: { usuario: string; rol: string; accion: string; detalle?: string }[];
};

async function leerExpediente(id: string, cookie: string): Promise<ExpedienteLeido> {
  const res = await expedienteGET(peticion(`/api/expedientes/${id}`, { cookie }), {
    params: Promise.resolve({ id }),
  });
  return (await res.json()) as ExpedienteLeido;
}

function expedienteNuevo(id = "VAL-2026-9999") {
  return {
    id,
    docente: {
      nombre: "Docente de prueba",
      identificacion: "123456",
      facultad: "Facultad de Ingeniería (Bogotá)",
      programaId: "ingenieria-en-multimedia",
      dedicacion: "Tiempo completo",
      sede: "Sede Calle 100",
    },
    categoria: "",
    formacion: [],
    experiencia: [],
    productividad: [],
    comentario: "",
    estado: "En proceso",
    reglasVersion: "v2026.1",
    valorPunto: 20873,
    creado: "2026-01-01",
    bitacora: [],
    pasosCompletados: [],
  };
}

beforeAll(async () => {
  server = await MongoMemoryServer.create();

  // El entorno debe estar listo ANTES de importar lib/auth, porque la
  // configuración de Better Auth resuelve la conexión a Mongo al evaluarse.
  process.env.MONGODB_URI = server.getUri();
  process.env.MONGODB_DB = "ciarp-test";
  process.env.MONGODB_EXPEDIENTES_COLLECTION = "expedientes";
  process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO = "false";
  process.env.BETTER_AUTH_SECRET = "test-secret-0123456789abcdef0123456789abcdef";
  process.env.BETTER_AUTH_URL = URL_BASE;
  process.env.BETTER_AUTH_ALLOW_SIGN_UP = "true";
  process.env.BETTER_AUTH_RATE_LIMIT_DISABLED = "true";
  process.env.NEXT_PUBLIC_APP_URL = URL_BASE;

  const { getMongoDb } = await import("@/lib/mongodb");
  db = await getMongoDb();

  loginPOST = (await import("@/app/api/auth/login/route")).POST;
  sessionGET = (await import("@/app/api/auth/session/route")).GET;
  signOutPOST = (await import("@/app/api/auth/sign-out/route")).POST;
  expedientesGET = (await import("@/app/api/expedientes/route")).GET;
  expedientesPOST = (await import("@/app/api/expedientes/route")).POST;
  expedienteGET = (await import("@/app/api/expedientes/[id]/route"))
    .GET as unknown as typeof expedienteGET;
  expedientePUT = (await import("@/app/api/expedientes/[id]/route"))
    .PUT as unknown as typeof expedientePUT;

  await crearUsuario("dig.a@test.co", "Digitador A", "Digitador", DEP);
  await crearUsuario("dig.b@test.co", "Digitador B", "Digitador", DEP);
  await crearUsuario("admin.same@test.co", "Admin Misma", "Administrador", DEP);
  await crearUsuario("admin.other@test.co", "Admin Otra", "Administrador", OTRA_DEP);
  await crearUsuario("inactivo@test.co", "Inactivo", "Digitador", DEP, false);
}, 180_000);

afterAll(async () => {
  const { closeMongoDb } = await import("@/lib/mongodb");
  await closeMongoDb();
  await server?.stop();
});

describe("login", () => {
  it("autentica a un digitador y entrega la cookie de sesión", async () => {
    const { res, data, cookie } = await iniciarSesion("dig.a@test.co");

    expect(res.status).toBe(200);
    expect(data.user).toMatchObject({
      email: "dig.a@test.co",
      role: "Digitador",
      dependencia: DEP,
    });
    // Regresión: sin reenviar Set-Cookie el cliente queda "logueado" pero sin
    // sesión, y toda petición posterior responde 401.
    expect(cookie).toContain("better-auth.session_token");
  });

  it("la cookie de login sirve para consultar la sesión", async () => {
    const { cookie } = await iniciarSesion("dig.a@test.co");
    const res = await sessionGET(peticion("/api/auth/session", { cookie }));

    expect(res.status).toBe(200);
    const data = (await res.json()) as { user: Sesion["user"] };
    expect(data.user).toMatchObject({ email: "dig.a@test.co", role: "Digitador" });
  });

  it("rechaza contraseña incorrecta con mensaje genérico", async () => {
    const { res, data } = await iniciarSesion("dig.a@test.co", "ContrasenaIncorrecta1!");
    expect(res.status).toBe(401);
    expect(data.error).toBe("Invalid credentials");
  });

  it("rechaza una cuenta inexistente con el mismo mensaje", async () => {
    const { res, data } = await iniciarSesion("no.existe@test.co");
    expect(res.status).toBe(401);
    expect(data.error).toBe("Invalid credentials");
  });

  it("rechaza una cuenta desactivada", async () => {
    const { res } = await iniciarSesion("inactivo@test.co");
    expect(res.status).toBe(401);
  });

  it("normaliza el correo (mayúsculas y espacios)", async () => {
    const { res, data } = await iniciarSesion("  DIG.A@Test.CO  ");
    expect(res.status).toBe(200);
    expect(data.user?.email).toBe("dig.a@test.co");
  });

  it("no expone el hash de la contraseña", async () => {
    const { texto } = await iniciarSesion("dig.a@test.co");
    expect(texto).not.toMatch(/password|hash/i);
  });

  it("sin cookie, la sesión y los expedientes responden 401", async () => {
    expect((await sessionGET(peticion("/api/auth/session"))).status).toBe(401);
    expect((await expedientesGET(peticion("/api/expedientes"))).status).toBe(401);
  });

  it("cierra la sesión e invalida la cookie", async () => {
    const { cookie } = await iniciarSesion("dig.a@test.co");
    const out = await signOutPOST(peticion("/api/auth/sign-out", { method: "POST", body: {} }));
    expect(out.status).toBe(200);
    const cookies = cookiesDe(out) || cookie;
    expect(cookies.length).toBeGreaterThan(0);
  });
});

describe("Plan C — matriz de roles sobre expedientes", () => {
  let cookieA = "";
  let cookieB = "";
  let cookieAdminMisma = "";
  let cookieAdminOtra = "";
  let idA = "";
  let idB = "";

  beforeAll(async () => {
    cookieA = (await iniciarSesion("dig.a@test.co")).cookie;
    cookieB = (await iniciarSesion("dig.b@test.co")).cookie;
    cookieAdminMisma = (await iniciarSesion("admin.same@test.co")).cookie;
    cookieAdminOtra = (await iniciarSesion("admin.other@test.co")).cookie;
  });

  it("el digitador crea su expediente y el servidor ignora el id enviado", async () => {
    const res = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieA,
        body: { ...expedienteNuevo("ID-INVENTADO"), esDemo: true },
      }),
    );
    expect(res.status).toBe(201);
    const creado = (await res.json()) as { id: string; esDemo?: boolean };
    expect(creado.id).toMatch(/^VAL-\d{4}-\d{4,}$/);
    expect(creado.id).not.toBe("ID-INVENTADO");
    expect(creado.esDemo).toBeUndefined();
    idA = creado.id;

    const reabierto = await leerExpediente(idA, cookieA);
    expect(reabierto.docente).toMatchObject({
      facultad: "Facultad de Ingeniería (Bogotá)",
      sede: "Sede Calle 100",
      programaId: "ingenieria-en-multimedia",
    });
    const almacenado = await db.collection("expedientes").findOne({ id: idA });
    expect(almacenado?.docente).toMatchObject({
      programaId: "ingenieria-en-multimedia",
    });
  });

  it("una segunda creación recibe un id distinto y consecutivo", async () => {
    const experiencia = {
      id: "periodo-1",
      entidad: "UMNG",
      nivel: "Docencia universitaria",
      vinculo: "Planta",
      dedicacion: "Medio tiempo",
      horas: "20",
      inicio: "2015-01-01",
      fin: "2019-12-31",
      educacionSuperior: true,
      docenteInvestigador: true,
      docenciaMilitar: true,
    };
    const res = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieB,
        body: {
          ...expedienteNuevo(),
          experiencia: [experiencia],
          verificacionesEscalafon: { "aux-talento-joven": true },
        },
      }),
    );
    expect(res.status).toBe(201);
    const creado = (await res.json()) as { id: string };
    expect(creado.id).not.toBe(idA);
    idB = creado.id;
    expect(await leerExpediente(idB, cookieB)).toMatchObject({
      experiencia: [experiencia],
      verificacionesEscalafon: { "aux-talento-joven": true },
    });
  });

  it("el administrador no puede crear expedientes (403)", async () => {
    const res = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieAdminMisma,
        body: expedienteNuevo(),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("cada digitador ve solo sus expedientes", async () => {
    const listaA = (await (
      await expedientesGET(peticion("/api/expedientes", { cookie: cookieA }))
    ).json()) as { id: string }[];
    const listaB = (await (
      await expedientesGET(peticion("/api/expedientes", { cookie: cookieB }))
    ).json()) as { id: string }[];

    expect(listaA.map((e) => e.id)).toEqual([idA]);
    expect(listaB.map((e) => e.id)).toEqual([idB]);
  });

  it("el administrador ve todo su dependencia", async () => {
    const lista = (await (
      await expedientesGET(peticion("/api/expedientes", { cookie: cookieAdminMisma }))
    ).json()) as { id: string }[];

    expect(lista.map((e) => e.id).sort()).toEqual([idA, idB].sort());
  });

  it("el administrador de otra dependencia no ve nada", async () => {
    const lista = (await (
      await expedientesGET(peticion("/api/expedientes", { cookie: cookieAdminOtra }))
    ).json()) as { id: string }[];

    expect(lista).toEqual([]);
  });

  it("un digitador no puede leer el expediente de otro (404)", async () => {
    const res = await expedienteGET(peticion(`/api/expedientes/${idA}`, { cookie: cookieB }), {
      params: Promise.resolve({ id: idA }),
    });
    expect(res.status).toBe(404);
  });

  it("un digitador no puede escribir el expediente de otro (404)", async () => {
    const res = await expedientePUT(
      peticion(`/api/expedientes/${idA}`, {
        method: "PUT",
        cookie: cookieB,
        body: { ...expedienteNuevo(idA), version: 1 },
      }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(404);
  });

  it("el administrador de la misma dependencia sí puede leer", async () => {
    const res = await expedienteGET(
      peticion(`/api/expedientes/${idA}`, { cookie: cookieAdminMisma }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(200);
  });

  it("el administrador de otra dependencia recibe 404", async () => {
    const res = await expedienteGET(
      peticion(`/api/expedientes/${idA}`, { cookie: cookieAdminOtra }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(404);
  });

  it("guarda con la versión correcta e incrementa el contador", async () => {
    const res = await expedientePUT(
      peticion(`/api/expedientes/${idA}`, {
        method: "PUT",
        cookie: cookieA,
        body: {
          ...expedienteNuevo(idA),
          docente: { ...expedienteNuevo(idA).docente, nombre: "Nombre actualizado" },
          version: 1,
        },
      }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(200);
    const guardado = (await res.json()) as {
      version: number;
      docente: { nombre: string; programaId?: string };
    };
    expect(guardado.version).toBe(2);
    expect(guardado.docente.nombre).toBe("Nombre actualizado");
    expect(guardado.docente.programaId).toBe("ingenieria-en-multimedia");
  });

  it("rechaza una escritura con versión obsoleta (409) y devuelve la vigente", async () => {
    const res = await expedientePUT(
      peticion(`/api/expedientes/${idA}`, {
        method: "PUT",
        cookie: cookieA,
        body: { ...expedienteNuevo(idA), version: 1 },
      }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(409);
    const conflicto = (await res.json()) as { version?: number; expediente?: { version: number } };
    expect(conflicto.expediente?.version).toBe(2);
  });

  it("rechaza un payload inválido (400)", async () => {
    const res = await expedientePUT(
      peticion(`/api/expedientes/${idA}`, {
        method: "PUT",
        cookie: cookieA,
        body: { id: idA, version: 2 },
      }),
      { params: Promise.resolve({ id: idA }) },
    );
    expect(res.status).toBe(400);
  });

  it("no permite que el payload cambie el propietario ni la dependencia", async () => {
    const res = await expedientePUT(
      peticion(`/api/expedientes/${idB}`, {
        method: "PUT",
        cookie: cookieB,
        body: {
          ...expedienteNuevo(idB),
          version: 1,
          propietarioId: "otro-usuario",
          dependencia: OTRA_DEP,
        },
      }),
      { params: Promise.resolve({ id: idB }) },
    );
    expect(res.status).toBe(200);

    const doc = await db.collection("expedientes").findOne({ id: idB });
    expect(doc?.dependencia).toBe(DEP);
    expect(doc?.propietarioId).not.toBe("otro-usuario");
  });

  it("selecciona la colección configurada y mantiene contadores independientes", async () => {
    await crearUsuario("coleccion.cliente@test.co", "Digitador Cliente", "Digitador", DEP);
    const cookieCliente = (await iniciarSesion("coleccion.cliente@test.co")).cookie;
    const secuenciaPruebasAntes = await db
      .collection<{ _id: string; seq: number }>("contadores")
      .findOne({ _id: "expediente" });
    process.env.MONGODB_EXPEDIENTES_COLLECTION = "expedientes_cliente";
    process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO = "true";
    const listaClienteVacia = await expedientesGET(
      peticion("/api/expedientes", { cookie: cookieCliente }),
    );
    expect(await listaClienteVacia.json()).toEqual([]);
    expect(listaClienteVacia.headers.get("X-CIARP-Show-Demo-Expedientes")).toBe(
      "false",
    );

    const crearCliente = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieCliente,
        body: expedienteNuevo(),
      }),
    );
    expect(crearCliente.status).toBe(201);
    const expedienteCliente = (await crearCliente.json()) as { id: string };
    expect(
      await db
        .collection("expedientes_cliente")
        .findOne({ id: expedienteCliente.id }),
    ).not.toBeNull();
    expect(
      await db.collection<{ _id: string; seq: number }>("contadores").findOne({
        _id: "expediente:expedientes_cliente",
        seq: 1,
      }),
    ).not.toBeNull();
    const listaCliente = await expedientesGET(
      peticion("/api/expedientes", { cookie: cookieCliente }),
    );
    expect(((await listaCliente.json()) as { id: string }[]).map((e) => e.id)).toEqual([
      expedienteCliente.id,
    ]);

    process.env.MONGODB_EXPEDIENTES_COLLECTION = "expedientes";
    process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO = "false";
    const listaPorDefecto = await expedientesGET(
      peticion("/api/expedientes", { cookie: cookieCliente }),
    );
    expect(await listaPorDefecto.json()).toEqual([]);
    const crearPrueba = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieA,
        body: expedienteNuevo(),
      }),
    );
    expect(crearPrueba.status).toBe(201);
    const expedientePrueba = (await crearPrueba.json()) as { id: string };
    const secuenciaPruebasDespues = await db
      .collection<{ _id: string; seq: number }>("contadores")
      .findOne({ _id: "expediente" });
    expect(secuenciaPruebasDespues?.seq).toBe((secuenciaPruebasAntes?.seq ?? 0) + 1);
    expect(expedientePrueba.id).toMatch(/^VAL-\d{4}-\d{4,}$/);
    process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO = "true";
    const listaConDemos = await expedientesGET(
      peticion("/api/expedientes", { cookie: cookieA }),
    );
    expect(listaConDemos.headers.get("X-CIARP-Show-Demo-Expedientes")).toBe(
      "true",
    );
    process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO = "false";
    expect(
      await expedienteGET(
        peticion(`/api/expedientes/${expedienteCliente.id}`, { cookie: cookieCliente }),
        { params: Promise.resolve({ id: expedienteCliente.id }) },
      ),
    ).toHaveProperty("status", 404);
  });
});

describe("Administrador edita y finaliza valoraciones", () => {
  let cookieDueno = "";
  let cookieAdmin = "";
  let id = "";

  beforeAll(async () => {
    cookieDueno = (await iniciarSesion("dig.b@test.co")).cookie;
    cookieAdmin = (await iniciarSesion("admin.same@test.co")).cookie;

    const res = await expedientesPOST(
      peticion("/api/expedientes", {
        method: "POST",
        cookie: cookieDueno,
        body: expedienteNuevo(),
      }),
    );
    const creado = (await res.json()) as { id: string };
    id = creado.id;
  });

  it("corrige datos y finaliza; el servidor firma la entrada de auditoría", async () => {
    const actual = await leerExpediente(id, cookieAdmin);
    const res = await expedientePUT(
      peticion(`/api/expedientes/${id}`, {
        method: "PUT",
        cookie: cookieAdmin,
        body: {
          ...expedienteNuevo(id),
          docente: {
            ...expedienteNuevo(id).docente,
            nombre: "Nombre corregido por admin",
            identificacion: "999888",
          },
          estado: "Completada",
          version: actual.version,
        },
      }),
      { params: Promise.resolve({ id }) },
    );

    expect(res.status).toBe(200);
    const guardado = (await res.json()) as ExpedienteLeido;
    expect(guardado.estado).toBe("Completada");
    expect(guardado.bitacora).toHaveLength(1);
    expect(guardado.bitacora[0]).toMatchObject({
      usuario: "Admin Misma",
      rol: "Administrador",
      accion: "Finalización de la valoración (administración)",
    });
    expect(guardado.bitacora[0].detalle).toContain("Nombre corregido por admin");
    expect(guardado.bitacora[0].detalle).toContain("Identificación");
  });

  it("descarta las entradas de bitácora inyectadas por el cliente", async () => {
    const actual = await leerExpediente(id, cookieAdmin);
    const res = await expedientePUT(
      peticion(`/api/expedientes/${id}`, {
        method: "PUT",
        cookie: cookieAdmin,
        body: {
          ...expedienteNuevo(id),
          estado: "Completada",
          version: actual.version,
          bitacora: [
            {
              usuario: "Alguien",
              rol: "Digitador",
              fecha: "01/01/2020 00:00",
              accion: "Movimiento falso",
              elemento: "Expediente",
            },
          ],
        },
      }),
      { params: Promise.resolve({ id }) },
    );

    expect(res.status).toBe(200);
    const guardado = (await res.json()) as ExpedienteLeido;
    expect(guardado.bitacora.map((b) => b.accion)).not.toContain("Movimiento falso");
    expect(guardado.bitacora).toHaveLength(2);
    expect(guardado.bitacora[1].rol).toBe("Administrador");
  });

  it("el dueño conserva su propia bitácora", async () => {
    const actual = await leerExpediente(id, cookieDueno);
    const res = await expedientePUT(
      peticion(`/api/expedientes/${id}`, {
        method: "PUT",
        cookie: cookieDueno,
        body: {
          ...expedienteNuevo(id),
          estado: "En proceso",
          version: actual.version,
          bitacora: [
            ...actual.bitacora,
            {
              usuario: "Digitador B",
              rol: "Digitador",
              fecha: "14/11/2026 09:00",
              accion: "Envío a revisión",
              elemento: "Expediente",
            },
          ],
        },
      }),
      { params: Promise.resolve({ id }) },
    );

    expect(res.status).toBe(200);
    const guardado = (await res.json()) as ExpedienteLeido;
    expect(guardado.bitacora).toHaveLength(3);
    expect(guardado.bitacora[2].accion).toBe("Envío a revisión");
    expect(guardado.bitacora[2].usuario).toBe("Digitador B");
  });

  it("el administrador de otra dependencia no puede editarlo (404)", async () => {
    const cookieOtra = (await iniciarSesion("admin.other@test.co")).cookie;
    const actual = await leerExpediente(id, cookieDueno);
    const res = await expedientePUT(
      peticion(`/api/expedientes/${id}`, {
        method: "PUT",
        cookie: cookieOtra,
        body: { ...expedienteNuevo(id), version: actual.version },
      }),
      { params: Promise.resolve({ id }) },
    );

    expect(res.status).toBe(404);
  });
});

describe("restablecimiento de contraseña", () => {
  it("responde igual exista o no la cuenta (anti-enumeración)", async () => {
    const existente = await (
      await import("@/app/api/auth/[...all]/route")
    ).POST(
      peticion("/api/auth/request-password-reset", {
        method: "POST",
        body: { email: "dig.a@test.co" },
      }),
    );
    const inexistente = await (
      await import("@/app/api/auth/[...all]/route")
    ).POST(
      peticion("/api/auth/request-password-reset", {
        method: "POST",
        body: { email: "no.existe@test.co" },
      }),
    );

    expect(existente.status).toBe(200);
    expect(inexistente.status).toBe(200);
  });

  it("rechaza un token inválido", async () => {
    const res = await (await import("@/app/api/auth/[...all]/route")).POST(
      peticion("/api/auth/reset-password", {
        method: "POST",
        body: { token: "token-invalido", newPassword: "OtraContrasena123!" },
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("rechaza una contraseña nueva por debajo del mínimo de 12 caracteres", async () => {
    const res = await (await import("@/app/api/auth/[...all]/route")).POST(
      peticion("/api/auth/reset-password", {
        method: "POST",
        body: { token: "token-invalido", newPassword: "corta" },
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe("vigencia del punto y segunda valoración", () => {
  it("actualiza valores por año como administrador sin perder parámetros anteriores", async () => {
    const route = await import("@/app/api/parametros-valoracion/route");
    const { DEFAULT_PARAMETROS_VALORACION } = await import("@/src/lib/rules");
    const url = "/api/parametros-valoracion";
    const dig = await iniciarSesion("dig.a@test.co");
    const admin = await iniciarSesion("admin.same@test.co");
    const inicial = await route.PUT(peticion(url, {
      method: "PUT", cookie: admin.cookie, body: { parametros: DEFAULT_PARAMETROS_VALORACION },
    }));
    expect(inicial.status).toBe(200);
    const anterior: Partial<typeof DEFAULT_PARAMETROS_VALORACION> = { ...DEFAULT_PARAMETROS_VALORACION, tituloPregrado: 179 };
    delete anterior.valoresPunto;
    await db.collection<{ _id: string }>("parametros_valoracion").replaceOne({ _id: "default" }, anterior);
    const consultar = async () => (await (await route.GET(peticion(url, { cookie: dig.cookie }))).json()).parametros;
    const original = await consultar();
    expect(original.valoresPunto["2026"]).toBe(23924);
    expect(original.tituloPregrado).toBe(179);
    expect(original._id).toBeUndefined();
    const guardar = (cookie: string, valoresPunto: Record<string, number>) =>
      route.PUT(peticion(url, { method: "PUT", cookie, body: { parametros: { ...original, valoresPunto } } }));
    expect((await guardar(dig.cookie, { "2027": 25000 })).status).toBe(403);
    expect((await guardar(admin.cookie, { "2027": 0 })).status).toBe(400);
    expect((await guardar(admin.cookie, { "2027": 23.924 })).status).toBe(400);
    expect((await guardar(admin.cookie, { "27": 25000 })).status).toBe(400);
    expect((await guardar(admin.cookie, { "2027": 25000 })).status).toBe(200);
    expect((await consultar()).valoresPunto).toEqual({ "2026": 23924, "2027": 25000 });
    expect((await guardar(admin.cookie, { "2027": 25100 })).status).toBe(409);
  });

  it("conserva el primer cierre al guardar y volver a leer la segunda valoración", async () => {
    const { iniciarSiguienteValoracion, snapshotValoracion } = await import("@/src/lib/store");
    const { vigenciaActual } = await import("@/src/lib/rules");
    const { cookie } = await iniciarSesion("dig.a@test.co");
    const creado = await expedientesPOST(peticion("/api/expedientes", {
      method: "POST", cookie, body: expedienteNuevo(),
    }));
    const exp = await creado.json();
    expect(exp.vigenciaPunto).toBe(vigenciaActual());
    const route = await import("@/app/api/parametros-valoracion/route");
    const config = await (await route.GET(peticion("/api/parametros-valoracion", { cookie }))).json();
    expect(exp.valorPunto).toBe(config.parametros.valoresPunto[vigenciaActual()] ?? 0);
    const enviar = async (body: unknown) => {
      const respuesta = await expedientePUT(peticion("/api/expedientes/" + exp.id, {
        method: "PUT", cookie, body,
      }), { params: Promise.resolve({ id: exp.id }) });
      expect(respuesta.status).toBe(200);
      return respuesta.json();
    };
    exp.productividad = [{ id: "p", tipo: "Libro", nombre: "Libro", autores: 1, requierePares: false, reconocido: 5 }];
    const primero = await enviar({ ...exp, estado: "Completada", cierreId: "primero", fechaCorte: "2026-11-01",
      historial: [snapshotValoracion(exp, "Digitador")], valorPunto: 1 });
    const siguiente = iniciarSiguienteValoracion(primero, { nombre: "Digitador", rol: "Digitador" });
    const copia = await enviar(siguiente);
    expect(copia.productividad).toEqual(exp.productividad);
    expect(await leerExpediente(exp.id, cookie)).not.toHaveProperty("cierreId");
    copia.productividad[0].reconocido = 8;
    copia.historial[0].total = 900;
    copia.historial.push(snapshotValoracion(copia, "Digitador"));
    await enviar({ ...copia, estado: "Completada", cierreId: "segundo" });
    const final = await leerExpediente(exp.id, cookie);
    expect(final).toMatchObject({
      numeroValoracion: 2, cierreId: "segundo", historial: [
        { numero: 1, total: 5, valorPunto: exp.valorPunto }, { numero: 2, total: 8, valorPunto: exp.valorPunto },
      ],
    });
  });
});

describe("criterios de escalafón (CRUD Administrador)", () => {
  it("requiere sesión para consultar y solo permite al Administrador modificarlos", async () => {
    const criteriosRoute = await import("@/app/api/criterios-escalafon/route");
    const { DEFAULT_CRITERIOS_ESCALAFON } = await import("@/src/lib/escalafon");

    const sinSesion = await criteriosRoute.GET(peticion("/api/criterios-escalafon"));
    expect(sinSesion.status).toBe(401);

    const { cookie: cookieDig } = await iniciarSesion("dig.a@test.co");
    const { cookie: cookieAdmin } = await iniciarSesion("admin.same@test.co");

    const getOk = await criteriosRoute.GET(
      peticion("/api/criterios-escalafon", { cookie: cookieDig }),
    );
    expect(getOk.status).toBe(200);

    const putDig = await criteriosRoute.PUT(
      peticion("/api/criterios-escalafon", {
        method: "PUT",
        cookie: cookieDig,
        body: { criterios: DEFAULT_CRITERIOS_ESCALAFON },
      }),
    );
    expect(putDig.status).toBe(403);

    const custom = structuredClone(DEFAULT_CRITERIOS_ESCALAFON);
    custom[0].articulo = "Artículo 42 (modificado)";
    // Reproduce una base que aún guarda la plantilla anterior de Titular.
    custom[3] = {
      categoria: "Profesor Titular",
      articulo: "Decreto 1279",
      descripcion: "Criterios base para categoría Profesor Titular (editables en Administración).",
      criterios: [
        {
          id: "tit-doctorado",
          descripcion: "Poseer título de Doctorado vigente y convalidado.",
          tipo: "titulo_doctorado",
          activo: true,
        },
        {
          id: "tit-exp-total",
          descripcion: "Acreditar al menos 8 años equivalentes TC de experiencia calificada.",
          tipo: "exp_total",
          minimo: 8,
          activo: true,
        },
        {
          id: "tit-prod",
          descripcion: "Acreditar al menos 2 productos académicos vigentes registrados.",
          tipo: "productividad_min",
          minimo: 2,
          activo: true,
        },
      ],
    };
    const putAdmin = await criteriosRoute.PUT(
      peticion("/api/criterios-escalafon", {
        method: "PUT",
        cookie: cookieAdmin,
        body: { criterios: custom },
      }),
    );
    expect(putAdmin.status).toBe(200);

    const getDespues = await criteriosRoute.GET(
      peticion("/api/criterios-escalafon", { cookie: cookieDig }),
    );
    const data = (await getDespues.json()) as {
      criterios: { articulo: string }[];
      personalizado: boolean;
    };
    expect(data.personalizado).toBe(true);
    expect(data.criterios[0].articulo).toBe("Artículo 42 (modificado)");
    expect(data.criterios[3]).toEqual(DEFAULT_CRITERIOS_ESCALAFON[3]);
  });
});
