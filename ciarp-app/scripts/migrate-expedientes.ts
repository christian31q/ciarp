// Migración de expedientes anteriores al modelo de Plan C.
//
// Los documentos creados antes de este cambio no tienen `dependencia` ni
// `version`. Sin ellos:
//   - el Administrador no los ve (filtra por dependencia), y
//   - al editarlos, el cliente no puede hacer PUT (sin `version` hace POST) y
//     se duplicaría el expediente.
//
// Es idempotente y por defecto solo informa. Aplica con `--apply`.
//
//   npm run expedientes:migrate            # informe
//   npm run expedientes:migrate -- --apply # aplica
//
// La dependencia destino se toma de CIARP_MIGRATE_DEPENDENCIA (o del valor por
// defecto de la aplicación).

import { DEPENDENCIA_POR_DEFECTO } from "../lib/auth";
import {
  closeMongoDb,
  getExpedientesCollectionName,
  getMongoDb,
} from "../lib/mongodb";

async function main() {
  const aplicar = process.argv.includes("--apply");
  const dependencia =
    process.env.CIARP_MIGRATE_DEPENDENCIA ?? DEPENDENCIA_POR_DEFECTO;

  const db = await getMongoDb();
  const collectionName = getExpedientesCollectionName();
  const collection = db.collection(collectionName);

  const sinDependencia = await collection.countDocuments({ dependencia: { $exists: false } });
  const sinVersion = await collection.countDocuments({ version: { $exists: false } });
  const sinActualizado = await collection.countDocuments({ actualizado: { $exists: false } });
  const sinPropietario = await collection.countDocuments({ propietarioId: { $exists: false } });
  const total = await collection.countDocuments({});

  console.log(`Colección: ${collectionName}`);
  console.log(`Expedientes totales: ${total}`);
  console.log(`  sin dependencia:  ${sinDependencia}`);
  console.log(`  sin version:      ${sinVersion}`);
  console.log(`  sin actualizado:  ${sinActualizado}`);
  console.log(`  sin propietarioId: ${sinPropietario}  (requiere revisión manual: no se puede inferir)`);

  if (sinPropietario > 0) {
    console.warn(
      "\nADVERTENCIA: hay expedientes sin propietarioId. Esos documentos no son" +
        " accesibles para ningún Digitador. Asígnalos a mano antes de continuar.",
    );
  }

  if (!aplicar) {
    console.log(`\nModo informe. Dependencia destino: "${dependencia}".`);
    console.log("Ejecuta con --apply para escribir los cambios.");
    await closeMongoDb();
    return;
  }

  const ahora = new Date().toISOString();

  const porDependencia = await collection.updateMany(
    { dependencia: { $exists: false } },
    { $set: { dependencia } },
  );
  const porVersion = await collection.updateMany(
    { version: { $exists: false } },
    { $set: { version: 1 } },
  );
  const porActualizado = await collection.updateMany(
    { actualizado: { $exists: false } },
    { $set: { actualizado: ahora } },
  );

  console.log("\nAplicado:");
  console.log(`  dependencia asignada: ${porDependencia.modifiedCount}`);
  console.log(`  version inicializada: ${porVersion.modifiedCount}`);
  console.log(`  actualizado relleno:  ${porActualizado.modifiedCount}`);

  await closeMongoDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
});
