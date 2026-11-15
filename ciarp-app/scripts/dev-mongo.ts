// MongoDB local para desarrollo/pruebas manuales.
//
// Este entorno no tiene `mongod` instalado, así que mongodb-memory-server
// descarga y ejecuta una instancia real. Se fija el puerto 27017 para que
// `.env.local` (MONGODB_URI=mongodb://localhost:27017) funcione sin cambios, y
// se usa un dbPath en disco para que los datos sobrevivan al reinicio del
// proceso.
//
//   npm run dev:mongo
//
// Dejar corriendo en una terminal aparte del `npm run dev`.

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";

const PUERTO = 27017;

async function main() {
  const dbPath = path.join(process.cwd(), ".mongo-data");
  await mkdir(dbPath, { recursive: true });

  const server = await MongoMemoryServer.create({
    instance: { port: PUERTO, dbPath },
  });

  console.log(`MongoDB escuchando en ${server.getUri()}`);
  console.log(`Datos persistidos en ${dbPath}`);
  console.log("Ctrl+C para detener.");

  const cerrar = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", cerrar);
  process.on("SIGTERM", cerrar);

  // Mantiene el proceso vivo mientras el servidor atiende peticiones.
  await new Promise(() => {});
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Mongo no arrancó.");
  process.exitCode = 1;
});
