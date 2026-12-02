import { MongoClient, type Db, type MongoClientOptions } from "mongodb";

export const DEFAULT_EXPEDIENTES_COLLECTION = "expedientes";

function getUri(): string | undefined {
  const uri = process.env.MONGODB_URI?.trim();
  return uri ? uri : undefined;
}

function getDbName(): string | undefined {
  const nombre = process.env.MONGODB_DB?.trim();
  return nombre ? nombre : undefined;
}

export function getExpedientesCollectionName(): string {
  return (
    process.env.MONGODB_EXPEDIENTES_COLLECTION?.trim() ||
    DEFAULT_EXPEDIENTES_COLLECTION
  );
}

export function isExpedientesDemoEnabled(): boolean {
  return (
    process.env.CIARP_MOSTRAR_EXPEDIENTES_DEMO === "true" &&
    getExpedientesCollectionName() === DEFAULT_EXPEDIENTES_COLLECTION
  );
}

declare global {
  var mongodbClient: MongoClient | undefined;
  var mongodbClientPromise: Promise<MongoClient> | undefined;
  var mongodbClientUri: string | undefined;
}

// En Vercel (serverless) conviene fallar rápido en lugar de agotar el tiempo de
// la función esperando a un servidor inalcanzable (por ejemplo, una URI
// `mongodb://127.0.0.1` copiada por error desde el entorno local).
const MONGO_CLIENT_OPTIONS: MongoClientOptions = {
  serverSelectionTimeoutMS: 8_000,
  connectTimeoutMS: 8_000,
  socketTimeoutMS: 20_000,
  maxPoolSize: 10,
};

function getClient(): MongoClient {
  const uri = getUri();
  const dbName = getDbName();

  if (!uri || !dbName) {
    throw new Error("MongoDB environment variables are not configured");
  }

  // La URI se lee en cada llamada (no al importar el módulo) para que el build
  // de Next.js no dependa de que la base de datos esté configurada en tiempo de
  // compilación, y para recrear el cliente si la URI cambia entre pruebas.
  if (!globalThis.mongodbClient || globalThis.mongodbClientUri !== uri) {
    globalThis.mongodbClient = new MongoClient(uri, MONGO_CLIENT_OPTIONS);
    globalThis.mongodbClientUri = uri;
    globalThis.mongodbClientPromise = undefined;
  }

  return globalThis.mongodbClient;
}

export async function closeMongoDb(): Promise<void> {
  if (globalThis.mongodbClient) {
    await globalThis.mongodbClient.close();
    globalThis.mongodbClient = undefined;
    globalThis.mongodbClientPromise = undefined;
    globalThis.mongodbClientUri = undefined;
  }
}

export function getMongoDbReference(): Db {
  const dbName = getDbName();
  return getClient().db(dbName as string);
}

export async function getMongoDb(): Promise<Db> {
  // Verifica las variables aquí también para dar un error claro aunque el
  // cliente ya estuviera cacheado.
  const dbName = getDbName();

  if (!dbName) {
    throw new Error("MongoDB environment variables are not configured");
  }

  if (!globalThis.mongodbClientPromise) {
    // Si la conexión falla no se conserva la promesa rechazada: en serverless la
    // instancia se reutiliza y una promesa fallida dejaría toda la función
    // respondiendo 503 aunque la base ya estuviera disponible. Se descarta el
    // cliente para que el siguiente intento vuelva a conectar desde cero.
    globalThis.mongodbClientPromise = getClient().connect().catch((error) => {
      const client = globalThis.mongodbClient;
      globalThis.mongodbClientPromise = undefined;
      globalThis.mongodbClient = undefined;
      globalThis.mongodbClientUri = undefined;
      client?.close().catch(() => {});
      throw error;
    });
  }

  const client = await globalThis.mongodbClientPromise;
  return client.db(dbName);
}
