process.env.BETTER_AUTH_ALLOW_SIGN_UP = "true";

async function main() {
  const { auth } = await import("../lib/auth");
  const { getMongoDb, closeMongoDb } = await import("../lib/mongodb");
  const email = process.env.CIARP_TEST_USER_EMAIL;
  const password = process.env.CIARP_TEST_USER_PASSWORD;
  const testUserName = process.env.CIARP_TEST_USER_NAME;
  const role = process.env.CIARP_TEST_USER_ROLE ?? "Digitador";
  const dependencia =
    process.env.CIARP_TEST_USER_DEPENDENCIA ?? "División de Gestión del Talento Humano";

  if (!email || !password || !testUserName) {
    throw new Error(
      "Set CIARP_TEST_USER_EMAIL, CIARP_TEST_USER_PASSWORD and CIARP_TEST_USER_NAME.",
    );
  }
  if (role !== "Digitador" && role !== "Administrador") {
    throw new Error("CIARP_TEST_USER_ROLE must be 'Digitador' or 'Administrador'.");
  }

  const normalized = email.trim().toLowerCase();

  try {
    await auth.api.signUpEmail({
      body: {
        email: normalized,
        password,
        name: testUserName,
      },
    });
    console.log("Account created.");
  } catch (error) {
    if (
      error instanceof Error &&
      /already exists|already registered|duplicate/i.test(error.message)
    ) {
      console.log("Account already exists; updating role/dependencia.");
    } else {
      throw error;
    }
  }

  // `role`, `active` y `dependencia` son campos de servidor (input: false en
  // Better Auth), así que se asignan directamente sobre la colección de usuarios.
  const db = await getMongoDb();
  await db.collection("user").updateOne(
    { email: normalized },
    { $set: { role, active: true, dependencia } },
  );

  console.log(`Test account ready → ${normalized} (${role}, ${dependencia}).`);

  await closeMongoDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Account creation failed.");
  process.exitCode = 1;
});
