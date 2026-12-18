# CIARP

Aplicación Next.js unificada para la valoración de hojas de vida de ingreso
docente. La interfaz, reglas de puntuación y exportación documental provienen
de `ciarp-make`, que se conserva como referencia; el runtime activo es
`ciarp-app`.

## Desarrollo local

Desde `ciarp-app`:

```bash
npm install
npm run dev
```

La aplicación queda disponible en `http://localhost:3000`. Las llamadas de
autenticación usan rutas relativas `/api`, por lo que no requieren un proxy ni
un segundo servidor.

## Variables de entorno

Configure estas variables en `.env.local` sin publicar sus valores:

- `MONGODB_URI`: URI privada de conexión a MongoDB.
- `MONGODB_DB`: nombre de la base de datos (`ciarp_dev` en las configuraciones
  acordadas).
- `MONGODB_EXPEDIENTES_COLLECTION`: colección usada para listar, crear,
  consultar, editar, exportar y migrar expedientes. Usa `expedientes` para
  pruebas y `expedientes_cliente` para el cliente; si se omite, conserva
  `expedientes`.
- `CIARP_MOSTRAR_EXPEDIENTES_DEMO`: `false` por defecto. Cámbiala explícitamente
  a `true` solo para mostrar los expedientes demo en la colección
  `expedientes`. En `expedientes_cliente` los demos nunca se agregan: la
  aplicación muestra únicamente los documentos devueltos por su API, incluso si
  esa colección está vacía.
- `BETTER_AUTH_SECRET`: secreto privado para Better Auth.
- `BETTER_AUTH_URL`: URL base de la aplicación (`http://localhost:3000` en local).
- `BETTER_AUTH_TRUSTED_ORIGINS`: orígenes permitidos, separados por comas
  (`http://localhost:3000,http://127.0.0.1:3000` en local).
- `BETTER_AUTH_ALLOWED_HOSTS`: hosts aceptados, separados por comas, cuando la
  aplicación se sirve desde varios dominios (producción + previews de Vercel).
  Admite comodines (`ciarp-app.vercel.app,ciarp-app-*.vercel.app`). Si se
  define, el `baseURL` se resuelve por petición usando `BETTER_AUTH_URL` como
  respaldo.
- `BETTER_AUTH_ALLOW_SIGN_UP`: `false` para impedir registros abiertos.
- `NEXT_PUBLIC_APP_URL`: URL pública usada para construir el enlace de
  restablecimiento de contraseña que se envía por correo.
- `RESEND_API_KEY` / `RESEND_FROM`: proveedor de correo transaccional. Si no se
  configuran, en desarrollo el enlace de restablecimiento se imprime en la
  consola del servidor.
- `BETTER_AUTH_RATE_LIMIT_DISABLED`: `true` solo en entornos de prueba.

Variables privadas del script de usuarios de prueba:
`CIARP_TEST_USER_EMAIL`, `CIARP_TEST_USER_PASSWORD`, `CIARP_TEST_USER_NAME`,
`CIARP_TEST_USER_ROLE` (`Digitador` | `Administrador`),
`CIARP_TEST_USER_DEPENDENCIA`.

Consulta `.env.example` para los nombres y la configuración local esperada.
Nunca incluyas `.env.local` en commits.

Configura estas variables en el entorno del servidor (y en `.env.local` para
desarrollo): `MONGODB_DB=ciarp_dev` y
`MONGODB_EXPEDIENTES_COLLECTION=expedientes` para pruebas; para el cliente,
`MONGODB_EXPEDIENTES_COLLECTION=expedientes_cliente` y
`CIARP_MOSTRAR_EXPEDIENTES_DEMO=false`. Al cambiar variables del servidor,
reinicia el proceso de la aplicación para que las tome. No hace falta
reconstruirla por estas variables; solo reconstruye si cambias variables
`NEXT_PUBLIC_*` u otros valores incorporados durante el build.

## Roles y visibilidad (jerarquía explícita)

El rol **no** lo declara el cliente: se deriva de la cuenta en el servidor
(`role` en la colección `user`, asignado por administración).

| Rol | Puede crear | Ve | Edita |
| --- | --- | --- | --- |
| `Digitador` | Sí | Solo sus propios expedientes | Los suyos, desde el wizard |
| `Administrador` | No | Todos los de su `dependencia` | Cualquiera de su `dependencia`: abre el wizard completo y puede finalizar o reabrir la valoración |

Cuando quien guarda no es el dueño del expediente, el servidor descarta la
bitácora enviada por el cliente y firma él mismo una entrada con la identidad de
la sesión (`Corrección administrativa`, `Finalización de la valoración
(administración)`, `Reapertura de la valoración (administración)` o `Revisión
administrativa`) y un resumen de los campos que cambiaron. Así una edición
administrativa no puede quedar sin rastro ni inyectar movimientos falsos.

El identificador de un expediente (`VAL-AAAA-####`) lo asigna el servidor con un
contador atómico en la colección `contadores`; el `id` enviado por el cliente se
descarta. Cada colección tiene su contador: `expedientes` conserva el contador
legacy `expediente` y otras colecciones usan un contador propio. La actualización
usa control de concurrencia optimista: si el
expediente cambió en otra pestaña, la API responde `409` con la versión vigente
y la interfaz re-sincroniza el formulario.

## Autenticación

- Login: `POST /api/auth/login` (normaliza el correo, valida la cuenta activa y
  reenvía la cookie de sesión de Better Auth).
- Sesión: `GET /api/auth/session`, `POST /api/auth/sign-out`.
- Restablecimiento: `POST /api/auth/request-password-reset` y
  `POST /api/auth/reset-password` (Better Auth), con página pública en
  `/restablecer-contrasena?token=…`. El token vence en 30 minutos, es de un solo
  uso y revoca las demás sesiones.
- Política de contraseñas: mínimo 12 caracteres, máximo 128.
- Límite de intentos: 10 logins por minuto por IP y 3 solicitudes de
  restablecimiento por minuto, persistidos en la colección `rateLimit`.

## Usuarios de prueba

```bash
npm run auth:create-test-user
```

Crea o actualiza la cuenta descrita por las variables `CIARP_TEST_USER_*` y
asigna su rol y dependencia.

## Comprobaciones

```bash
npm test          # Vitest: reglas, acceso por rol e integración con MongoDB real
npm run lint
npx tsc --noEmit
npm run build
```

La suite de integración (`tests/roles.integration.test.ts`) levanta un MongoDB en
memoria (`mongodb-memory-server`) y ejercita los route handlers reales con
Better Auth real para ambos roles.

La valoración, sus reglas, bitácora y exportación a PDF se ejecutan en el
navegador dentro de la aplicación unificada.

## Catálogo de adscripción académica UMNG

El catálogo local y tipado está en `src/lib/catalogo-academico.ts`; el
formulario no depende de la disponibilidad del portal institucional. Registra
identificadores estables, nombre oficial, nivel, facultad/campus, sedes CIARP,
modalidad publicada y URL de respaldo. La versión y fecha de consulta son
`2026-12-17`.

Fuentes oficiales consultadas:

- [Facultades](https://umng.edu.co/facultades/)
- [Oferta completa](https://umng.edu.co/programas/)
- [Pregrados](https://umng.edu.co/programas/?_filtro_nivel_academico=pregrado)
- [Posgrados](https://umng.edu.co/programas/?_filtro_nivel_academico=posgrado)

El control de cobertura del portal es 31 pregrados (5 tecnológicos y 26
profesionales) y 66 posgrados (47 especializaciones, 15 maestrías y 4
doctorados). Se conserva la ficha paraguas «Especializaciones Médicas» porque
el portal la clasifica como especialización; también se registran sus fichas
individuales médico-quirúrgicas y oncológicas. Las fichas de maestrías en
Derecho Administrativo y Derecho Procesal Penal indican Calle 94A, mientras
que el filtro de oferta las clasifica en Calle 100; el Doctorado en Bioética
indica Calle 100 en su ficha y Campus Nueva Granada también en el filtro. Estas
relaciones conservan la clasificación del filtro y la nota de discrepancia en
el catálogo.
