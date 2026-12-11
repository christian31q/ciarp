# CIARP — Valoración para Ingreso Docente

Aplicación web desarrollada para la **Universidad Militar Nueva Granada** (Vicerrectoría Académica) orientada al registro, la revisión documental y el cálculo preliminar del puntaje salarial y la categoría académica de docentes de planta que ingresan a la institución, tomando como referencia el **Decreto 1279 de 2002** y los criterios del reglamento interno.

> Los puntajes, estimativos y categorías calculadas por la aplicación son **preliminares**. La evaluación formal de soportes y la decisión de reconocimiento corresponden a la instancia institucional competente.

---

## Entorno de pruebas en línea

La aplicación desplegada puede consultarse en:

- **Aplicación web:** https://ciarp-app.vercel.app

El sistema no tiene registro público abierto: para ingresar es necesario contar con una cuenta institucional autorizada con rol **Digitador** o **Administrador** (incluye flujo de recuperación de contraseña por correo).

---

## ¿Qué hace y cómo funciona?

CIARP centraliza la valoración de cada hoja de vida en un expediente con identificador consecutivo (`VAL-AAAA-####`), bitácora de auditoría y cálculo en tiempo real:

### 1. Roles del sistema
- **Digitador:** crea expedientes nuevos, diligencia el asistente de valoración, guarda borradores, finaliza expedientes, solicita devoluciones a edición e inicia segundas valoraciones sobre sus propios expedientes.
- **Administrador:** consulta y audita todos los expedientes de su dependencia, corrige información básica o de valoración dejando rastro automático en la bitácora y administra los criterios de la lista de chequeo del escalafón desde **Configuración**.

### 2. Flujo de valoración (asistente de 5 pasos)
Al avanzar o retroceder entre pasos, el sistema **guarda automáticamente el avance como borrador** (además de permitir el guardado manual en cualquier momento):

1. **Datos básicos:** identificación del docente, facultad, sede (`Sede Calle 100`, `Sede Cajicá` o `Sede Medicina`) y dedicación (`Tiempo completo` o `Medio tiempo`).
2. **Formación académica:** registro de títulos de pregrado y posgrado en orden cronológico, aplicación de topes individuales y combinados, control de convalidación en Colombia y exigencia de tarjeta o matrícula profesional para *Pregrado en Ingeniería*.
3. **Experiencia calificada:** registro de trayectoria laboral por tipo de actividad y dedicación, cálculo de duración calendario y puntos con precedencia por mayor puntaje anual ante periodos simultáneos, alertas visuales para tramos anteriores al grado o matrícula y **lista de chequeo dinámica de escalafón** para determinar la categoría (`Profesor Auxiliar`, `Profesor Asistente`, `Profesor Asociado`, `Profesor Titular` o `No asignado`).
4. **Productividad académica:** registro de artículos, libros, obras artísticas, patentes, software y otros productos, con soporte para concepto de pares y factor por número de autores.
5. **Resumen y finalización:** consolidado de categoría, puntaje por componente, cálculo aplicado, estimativo salarial preliminar, observaciones diferenciadas y trazabilidad.

### 3. Segunda valoración y exportación PDF
- **Segunda valoración:** permite reabrir un expediente completado guardando una instantánea de los resultados previos en el histórico, sin sobrescribir los registros originales.
- **Documentos PDF:** genera directamente desde el navegador dos formatos imprimibles en tamaño A4: **Expediente para Talento Humano** (incluye observación interna y bitácora) y **Valoración para el profesor**.

---

## Tecnologías principales

- **Frontend y API:** Next.js (App Router), React, TypeScript y Tailwind CSS.
- **Autenticación y base de datos:** Better Auth y MongoDB.
- **Pruebas:** Vitest (pruebas unitarias y de integración).

---

## Estructura del repositorio

```text
ciarp/
├── ciarp-app/   # Aplicación web activa (Next.js + API + motor de reglas + pruebas)
├── ciarp-make/  # Prototipo inicial conservado como referencia
├── LICENSE      # Licencia del proyecto
└── README.md    # Descripción general del proyecto
```

Para detalles técnicos de variables de entorno, scripts y arquitectura interna, consulte [`ciarp-app/README.md`](./ciarp-app/README.md).

---

## Ejecución local rápida

Desde la carpeta `ciarp-app`:

```bash
npm install
# Configure .env.local tomando como base .env.example
npm run dev:mongo   # Terminal 1: MongoDB local en puerto 27017
npm run dev         # Terminal 2: servidor Next.js en http://localhost:3000
```

Para ejecutar las pruebas automatizadas:

```bash
npm test
```

---

## Créditos y licencia

- **Institución:** Universidad Militar Nueva Granada — Vicerrectoría Académica
- **Autores:** David Santiago Crispoca Taborda y Samuel Dali González Vargas
- **Supervisor:** Cristian Quintero
- **Licencia:** consulte el archivo [`LICENSE`](./LICENSE).
