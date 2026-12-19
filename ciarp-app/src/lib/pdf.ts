// ---------------------------------------------------------------------------
// Generador único de documentos imprimibles (A4) del expediente.
// Dos salidas a partir del mismo generador:
//   "th"       → Expediente / soporte para Talento Humano (uso institucional)
//   "profesor" → Valoración para el profesor
// Todo contenido ingresado por usuarios se escapa antes de insertarse en HTML.
// ---------------------------------------------------------------------------
import {
  COP,
  CRITERIO_SIMULTANEIDAD,
  HORAS_MAX_SEMANALES,
  duracionCalendario,
  etiquetaCategoria,
  fmtDiasReconocidos,
  fmtDuracion,
  hoyLocalISO,
  horasNum,
} from "./rules"
import { programaPorId } from "./catalogo-academico"
import {
  DEFAULT_CRITERIOS_ESCALAFON,
  type ConfigCategoriaEscalafon,
} from "./escalafon"
import {
  descFormacion,
  etiquetaRevision,
  finEfectivo,
  fmtFecha,
  pendienteConvalidacion,
  puntajeProducto,
  resumenPuntaje,
  tieneMaestriaReconocida,
  type Expediente,
  type TrazaRevision,
} from "./store"
import { type Categoria, type ParametrosValoracion } from "./rules"

interface ObsItem {
  obs?: string
  ref: string
}

export type VariantePDF = "th" | "profesor"

export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

const escMultilinea = (v: string) => esc(v).replace(/\n/g, "<br/>")

export function nombreArchivo(exp: Expediente, variante: VariantePDF): string {
  const nombre = (exp.docente.nombre || "Docente")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
  return `${
    variante === "th" ? "Expediente-TalentoHumano" : "Valoracion-Profesor"
  }_${exp.id}_${nombre}`
}

// Etiqueta de envío con color documental + texto (nunca solo color).
function envioCell(r: TrazaRevision, mostrar: boolean): string {
  if (!mostrar) return ""
  const e = etiquetaRevision(r)
  return `<span class="envio envio-${e.tono}">● ${esc(e.label)}</span>`
}
function filaCls(r: TrazaRevision, mostrar: boolean): string {
  if (!mostrar) return ""
  return ` class="row-${etiquetaRevision(r).tono}"`
}

export function generarHTMLExpediente(
  exp: Expediente,
  variante: VariantePDF,
  criterios: ConfigCategoriaEscalafon[] = DEFAULT_CRITERIOS_ESCALAFON,
  parametros?: ParametrosValoracion,
  numeroValoracion?: number,
): string {
  const numeroSeleccionado = numeroValoracion ?? exp.numeroValoracion ?? 1
  const snapshot = (exp.historial ?? []).find((h) => h.numero === numeroSeleccionado)
  const registrosDetalle = snapshot?.registrosDetalle
  const hayRegistrosDetalle =
    !!registrosDetalle &&
    Array.isArray(registrosDetalle.formacion) &&
    Array.isArray(registrosDetalle.experiencia) &&
    Array.isArray(registrosDetalle.productividad)
  const expDocumento: Expediente = snapshot
    ? {
        ...exp,
        ...snapshot.datosCierre,
        estado: "Completada",
        ...(hayRegistrosDetalle
          ? {
              formacion: registrosDetalle.formacion,
              experiencia: registrosDetalle.experiencia,
              productividad: registrosDetalle.productividad,
            }
          : { formacion: [], experiencia: [], productividad: [] }),
        numeroValoracion: numeroSeleccionado,
      }
    : exp
  const fechaCorte = snapshot?.fechaCorte || exp.fechaCorte || hoyLocalISO()
  const expCorte = {
    ...expDocumento,
    experiencia: expDocumento.experiencia.map((x) =>
      x.actualmente ? { ...x, actualmente: false, fin: fechaCorte } : x,
    ),
  }
  const rCalculado = resumenPuntaje(expCorte, criterios, parametros)
  const r = snapshot
    ? {
        ...rCalculado,
        formacion: snapshot.formacion,
        categoria: snapshot.puntosCategoria,
        categoriaCalculada: snapshot.categoria as Categoria | "",
        formacionDetalle: {
          ...rCalculado.formacionDetalle,
          ...(snapshot.resumenFormacion
            ? {
                reglaAplicada: snapshot.resumenFormacion.reglaAplicada,
                topeCombinacion: snapshot.resumenFormacion.topeCombinacion,
                posgradoBruto: snapshot.resumenFormacion.posgradoBruto,
                posgradoReconocido: snapshot.resumenFormacion.posgradoReconocido,
                topeGlobal: snapshot.resumenFormacion.topeGlobal,
                pregrado: {
                  ...rCalculado.formacionDetalle.pregrado,
                  reconocido: snapshot.resumenFormacion.pregradoReconocido,
                },
              }
            : {}),
          desglose: snapshot.desglose?.formacion ?? [],
          total: snapshot.formacion,
        },
        experiencia: {
          ...rCalculado.experiencia,
          valor: snapshot.experiencia,
          sinTope: snapshot.experienciaBruta ?? snapshot.experiencia,
          tope: snapshot.topeExperiencia ?? rCalculado.experiencia.tope,
          detalle: snapshot.desglose?.experiencia ?? [],
        },
        productividad: {
          ...rCalculado.productividad,
          valor: snapshot.productividad,
          sinTope: snapshot.productividadBruta ?? snapshot.productividad,
          tope: snapshot.topeProductividad ?? rCalculado.productividad.tope,
        },
        total: snapshot.total,
      }
    : rCalculado
  const d = expDocumento.docente
  const esTH = variante === "th"
  const segunda = numeroSeleccionado > 1
  const fd = r.formacionDetalle
  const porIdForm = new Map(fd.desglose.map((x) => [x.id, x]))
  const porIdExp = new Map(r.experiencia.detalle.map((x) => [x.id, x]))
  const puntosProducto = new Map(
    (snapshot?.desglose?.productividad ?? []).map((item) => [item.id, item.puntos]),
  )
  const tm = tieneMaestriaReconocida(expDocumento.formacion)
  const hoyTexto = fmtFecha(fechaCorte)
  const detalleFaltante = snapshot && !hayRegistrosDetalle
    ? [
        snapshot.registros.formacion > 0 ? `títulos (${snapshot.registros.formacion})` : "",
        snapshot.registros.experiencia > 0 ? `experiencias (${snapshot.registros.experiencia})` : "",
        snapshot.registros.productividad > 0 ? `productos (${snapshot.registros.productividad})` : "",
      ].filter(Boolean).join(", ")
    : ""
  const detalleFaltanteHTML = detalleFaltante
    ? `<p class="note">El histórico conserva los totales del cierre, pero no conserva el detalle registrado de: ${esc(detalleFaltante)}.</p>`
    : ""
  const campoAusente = (campo: string) => !!snapshot?.camposAusentes?.includes(campo)
  const puntosHistoricos = (campo: string, value: number) =>
    campoAusente(campo) ? "No registrado" : value.toFixed(2)

  // ---- Formación ----
  const filaFormacion = expDocumento.formacion
    .map((f) => {
      const des = snapshot
        ? porIdForm.get(f.id)
        : fd.desglose.find((item) => item.id === f.id)
      const lugar =
        f.lugar === "Exterior"
          ? `Exterior${f.pais ? ` (${esc(f.pais)})` : ""}${
              pendienteConvalidacion(f)
                ? " · Pendiente de convalidación"
                : f.convalidado === "Sí"
                  ? " · Convalidado"
                  : ""
            }`
          : "Colombia"
      const mat = f.fechaMatriculaProfesional
        ? `<br/><span class="muted">Matrícula profesional: ${fmtFecha(f.fechaMatriculaProfesional)}</span>`
        : ""
      return `<tr${filaCls(f, segunda)}>
        <td><strong>${esc(f.titulo)}</strong><br/><span class="muted">${esc(descFormacion(f, tm).label)}</span>${
          segunda ? `<br/>${envioCell(f, true)}` : ""
        }</td>
        <td>${esc(f.institucion)}<br/><span class="muted">${lugar}</span></td>
        <td>${fmtFecha(f.fechaGrado)}${mat}</td>
        <td class="num">${
          des
            ? (des.reconocido < des.potencial
                ? `<span class="muted strike">${des.potencial}</span> `
                : "") + `<strong>${des.reconocido}</strong>`
            : "<span class='muted'>No puntúa</span>"
        }</td>
      </tr>`
    })
    .join("")

  // ---- Experiencia ----
  const filaExp = expDocumento.experiencia
    .map((e) => {
      const fin = e.actualmente ? fechaCorte : finEfectivo(e)
      const dur = fmtDuracion(duracionCalendario(e.inicio, fin))
      const det = porIdExp.get(e.id)
      const hReg = e.dedicacion === "Tiempo completo" ? 40 : e.dedicacion === "Medio tiempo" ? 20 : horasNum(e.horas)
      const notas = [
        det?.notaValidacion ? esc(det.notaValidacion) : "",
        det?.descartadaPorSimultaneidad ? "Recortada o descartada en simultaneidad por exceder el tope de 40 h/sem" : "",
      ].filter(Boolean).join(" · ")
      return `<tr${filaCls(e, segunda)}>
        <td><strong>${esc(e.entidad)}</strong><br/><span class="muted">${esc(e.nivel)} · ${esc(e.dedicacion)} (${hReg} h/sem)</span>${
          notas ? `<br/><span class="muted">${notas}</span>` : ""
        }${segunda ? `<br/>${envioCell(e, true)}` : ""}</td>
        <td>${fmtFecha(e.inicio)} – ${
          e.actualmente ? `Actualidad (${hoyTexto})` : fmtFecha(e.fin)
        }</td>
        <td>${det ? esc(fmtDuracion(det.duracionCertificada)) : esc(dur)}${
          det ? `<br/><span class="muted">${det.anios.toFixed(2)} años</span>` : ""
        }</td>
        <td>${det ? `${esc(fmtDiasReconocidos(det.diasReconocidos))}<br/><span class="muted">${det.aniosReconocidosTC.toFixed(2)} años equiv. TC</span>` : "<span class='muted'>—</span>"}</td>
        <td class="num">${
          det
            ? `<strong>${det.puntos.toFixed(2)}</strong>`
            : "<span class='muted'>No puntúa</span>"
        }</td>
      </tr>`
    })
    .join("")

  // ---- Productividad ----
  const filaProd = expDocumento.productividad
    .map((p) => {
      const pts = snapshot ? puntosProducto.get(p.id) : puntajeProducto(p)
      const pend = p.requierePares && p.conceptoPares !== "Registrado"
      const doiTxt = p.doi || p.issnSecundario
      const tituloMostrar = p.titulo?.trim() || p.nombre
      const revistaLinea =
        p.tipo === "Artículo" && p.titulo?.trim() && p.nombre?.trim()
          ? `<br/><span>${esc(p.nombre)}</span>`
          : ""
      const issn =
        p.tipo === "Artículo"
          ? `ISSN: ${esc(p.issn || "—")}${
              doiTxt
                ? `<br/>DOI: ${esc(doiTxt)}`
                : ""
            }`
          : "—"
      return `<tr${filaCls(p, segunda)}>
        <td><strong>${esc(tituloMostrar)}</strong>${revistaLinea}<br/><span class="muted">${esc(p.tipo)}${
          p.tipo === "Artículo" && p.tipoArticulo && p.tipoArticulo !== "Artículo completo" ? ` · ${esc(p.tipoArticulo)}` : ""
        }${
          p.subtipo ? ` · ${esc(p.subtipo)}` : ""
        }${p.clasificacion ? ` · ${esc(p.clasificacion)}` : ""}${
          p.fecha ? ` · ${fmtFecha(p.fecha)}` : ""
        }</span>${segunda ? `<br/>${envioCell(p, true)}` : ""}</td>
        <td>${issn}</td>
        <td class="num">${esc(p.autores)}</td>
        <td class="num">${
          pend
            ? "<span class='muted'>Pendiente de pares</span>"
            : typeof pts === "number" ? `<strong>${pts.toFixed(2)}</strong>` : "<span class='muted'>No registrado al cierre</span>"
        }</td>
      </tr>`
    })
    .join("")

  // ---- Observaciones ----
  const obsItems = (titulo: string, items: ObsItem[]) => {
    const con = items.filter((i) => i.obs && i.obs.trim())
    if (!con.length) return ""
    return `<h3>${titulo}</h3><ul class="obs">${con.map((i) => `<li><strong>${esc(i.ref)}:</strong> “${escMultilinea(i.obs!.trim())}”</li>`).join("")}</ul>`
  }
  const obsHTML =
    obsItems(
      "Formación académica",
      expDocumento.formacion.map((f) => ({ obs: f.observacion, ref: f.titulo })),
    ) +
    obsItems(
      "Experiencia",
      expDocumento.experiencia.map((e) => ({
        obs: e.observacion,
        ref: `${e.nivel} · ${e.entidad}`,
      })),
    ) +
    obsItems(
      "Productividad",
      expDocumento.productividad.map((p) => ({
        obs: p.observacion,
        ref: p.titulo?.trim() || p.nombre,
      })),
    ) +
    (expDocumento.observacionProfesor?.trim()
      ? `<h3>Observación general para el profesor</h3><p class="comment">${escMultilinea(expDocumento.observacionProfesor.trim())}</p>`
      : "") +
    (esTH && expDocumento.comentario?.trim()
      ? `<h3>Observación interna (Talento Humano)</h3><p class="comment">${escMultilinea(expDocumento.comentario.trim())}</p>`
      : "")

  const leyenda = segunda
    ? `<p class="legend"><span class="envio envio-primer">● Primer envío</span> <span class="envio envio-segundo">● Segundo envío</span> <span class="envio envio-excluido">● No tenido en cuenta</span> <span class="envio envio-reemplazado">● Reemplazado por corrección</span></p>`
    : ""

  const valorPuntoDoc = snapshot?.valorPunto ?? expDocumento.valorPunto ?? 0
  const vigenciaPuntoDoc = snapshot?.vigenciaPunto ?? expDocumento.vigenciaPunto
  const factorDed = d.dedicacion === "Medio tiempo" ? 0.5 : 1
  const estimativo = r.total * valorPuntoDoc * factorDed
  const estimativoHTML =
    valorPuntoDoc > 0 && !campoAusente("total")
      ? `<h2>Estimativo salarial preliminar</h2>
  <table><colgroup><col/><col style="width:28%"/></colgroup>
    <tbody>
      <tr><td>Valor del punto${vigenciaPuntoDoc ? ` · Vigencia ${esc(vigenciaPuntoDoc)}` : ""}</td><td class="num">${esc(COP(valorPuntoDoc))}</td></tr>
      <tr><td>Proporcionalidad de dedicación</td><td class="num">×${factorDed}</td></tr>
      <tr class="total-row"><td>Estimativo preliminar</td><td class="num">${esc(COP(estimativo))}</td></tr>
    </tbody>
  </table>
  <p class="note">Este estimativo es informativo y no constituye un acto administrativo.</p>`
      : ""

  const anteriores = (exp.historial ?? []).filter((h) => h.numero <= numeroSeleccionado)
  const hist = anteriores
    .map(
      (h) =>
        `<tr${h.numero === numeroSeleccionado ? " class=\"total-row\"" : ""}><td>Valoración ${h.numero} (${esc(h.fecha)})</td><td>${esc(h.categoria)}</td><td class="num">${puntosHistoricos("formacion", h.formacion)}</td><td class="num">${puntosHistoricos("puntosCategoria", h.puntosCategoria)}</td><td class="num">${puntosHistoricos("experiencia", h.experiencia)}</td><td class="num">${puntosHistoricos("productividad", h.productividad)}</td><td class="num"><strong>${puntosHistoricos("total", h.total)}</strong></td></tr>`,
    )
    .join("")
  const histHTML =
    anteriores.length > 1 && hist
      ? `<h2>Histórico de valoraciones</h2>
  <table><colgroup><col style="width:22%"/><col style="width:20%"/><col/><col/><col/><col/><col/></colgroup>
    <thead><tr><th>Valoración</th><th>Categoría</th><th class="num">Formación</th><th class="num">Pts. categoría</th><th class="num">Experiencia</th><th class="num">Productividad</th><th class="num">Total</th></tr></thead>
    <tbody>${hist}</tbody>
  </table>`
      : ""

  const inicioSiguiente = exp.bitacora.findIndex((b) => b.accion === `Inicio de la valoración ${numeroSeleccionado + 1}`)
  const eventos = inicioSiguiente < 0 ? exp.bitacora : exp.bitacora.slice(0, inicioSiguiente)
  const bitacora =
    esTH && eventos.length
      ? `<h2>Información de validación (bitácora)</h2>
  <table><colgroup><col style="width:18%"/><col style="width:20%"/><col style="width:22%"/><col/></colgroup>
    <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
    <tbody>${eventos.map((b) => `<tr><td>${esc(b.fecha)}</td><td>${esc(b.usuario)}<br/><span class="muted">${esc(b.rol)}</span></td><td>${esc(b.accion)}<br/><span class="muted">${esc(b.elemento)}</span></td><td>${esc(b.detalle ?? "")}</td></tr>`).join("")}</tbody>
  </table>`
      : ""

  const detalleFormacionTH =
    esTH && fd.desglose.length
      ? `<p class="note">Regla de formación aplicada: <strong>${esc(fd.reglaAplicada)}</strong> · Tope de la combinación: ${fd.topeCombinacion} pts · Pregrado reconocido: ${snapshot?.resumenFormacion?.pregradoReconocido ?? fd.pregrado.reconocido} · Posgrados reconocidos: ${fd.posgradoReconocido} de ${fd.posgradoBruto} potenciales (tope global ${fd.topeGlobal}).</p>`
      : ""

  const titulo = esTH
    ? "Expediente de valoración para ingreso docente"
    : "Valoración para ingreso docente"
  const destino = esTH
    ? "Soporte para la División de Gestión del Talento Humano"
    : "Documento para el profesor"

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${esc(nombreArchivo(expDocumento, variante))}</title>
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: "Noto Sans", Arial, sans-serif; font-size: 11px; color: #172033; }
    .header { border-bottom: 3px solid #FEC223; padding-bottom: 10px; margin-bottom: 16px; }
    .inst { font-size: 10px; color: #5F6978; letter-spacing: .05em; text-transform: uppercase; }
    .destino { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 999px; background: #04235F; color: #fff; font-size: 10px; font-weight: 600; }
    h1 { font-size: 17px; color: #04235F; margin: 4px 0 2px; }
    h2 { font-size: 13px; color: #04235F; margin: 18px 0 8px; border-bottom: 1.5px solid #04235F; padding-bottom: 3px; page-break-after: avoid; }
    h3 { font-size: 11.5px; color: #04235F; margin: 10px 0 4px; }
    .sub { font-size: 10px; color: #5F6978; }
    .grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px 16px; }
    .field label { font-size: 9.5px; color: #5F6978; display: block; }
    .field span { font-size: 11.5px; font-weight: 600; }
    .cat { display: flex; gap: 12px; margin: 4px 0 10px; }
    .box { flex: 1; border-radius: 6px; padding: 10px 12px; background: #04235F; color: #fff; }
    .box.alt { background: #fff; color: #04235F; border: 1.5px solid #04235F; }
    .box .label { font-size: 9.5px; text-transform: uppercase; letter-spacing: .05em; opacity: .75; }
    .box .value { font-size: 16px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 10px; font-size: 10.5px; }
    th { background: #04235F; color: #fff; padding: 5px 6px; text-align: left; font-weight: 600; }
    td { padding: 5px 6px; border-bottom: 1px solid #D9DEE7; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
    tr { page-break-inside: avoid; }
    .num { text-align: right; }
    .muted { color: #5F6978; font-size: 9.5px; }
    .strike { text-decoration: line-through; }
    .total-row td { font-weight: 700; background: #FEC223; color: #04235F; }
    .note { font-size: 10px; color: #5F6978; margin: 4px 0 8px; }
    .comment { border: 1px solid #D9DEE7; border-radius: 6px; padding: 8px 10px; }
    ul.obs { padding-left: 16px; } ul.obs li { margin-bottom: 3px; }
    ul.sim { padding-left: 16px; font-size: 10px; } ul.sim li { margin-bottom: 3px; }
    .legend { margin: 4px 0 8px; font-size: 10px; }
    .envio { font-size: 9.5px; font-weight: 700; margin-right: 10px; white-space: nowrap; }
    .envio-primer { color: #000; } .envio-segundo { color: #1D4ED8; } .envio-excluido { color: #C00000; } .envio-reemplazado { color: #6B7280; }
    .row-segundo td { color: #1D4ED8; } .row-excluido td { color: #C00000; } .row-reemplazado td { color: #6B7280; }
    .row-segundo .muted { color: #3B63D6; } .row-excluido .muted { color: #C84A4A; }
    .footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #D9DEE7; font-size: 9.5px; color: #5F6978; }
  </style>
</head>
<body>
  <div class="header">
    <p class="inst">Universidad Militar Nueva Granada · CIARP</p>
    <h1>${titulo}</h1>
    <p class="sub">Decreto 1279 de 2002 · Reglas ${esc(expDocumento.reglasVersion)} · Expediente ${esc(expDocumento.id)}${
      snapshot || segunda ? ` · Valoración ${numeroSeleccionado}` : ""
    }</p>
    <span class="destino">${destino}</span>
  </div>

  <h2>Identificación del docente</h2>
  <div class="grid">
    <div class="field"><label>Nombre</label><span>${esc(d.nombre || "—")}</span></div>
    <div class="field"><label>Identificación</label><span>${esc(d.identificacion || "—")}</span></div>
    <div class="field"><label>Facultad</label><span>${esc(d.facultad || "—")}</span></div>
    <div class="field"><label>Sede</label><span>${esc(d.sede || "—")}</span></div>
    <div class="field"><label>Programa académico</label><span>${esc(programaPorId(d.programaId)?.nombre ?? "—")}</span></div>
    ${
      expDocumento.categoriaUniversidadOficial
        ? `<div class="field"><label>Categoría univ. oficial</label><span>${esc(expDocumento.categoriaUniversidadOficial)}</span></div>`
        : ""
    }
    <div class="field"><label>Tipo de vinculación</label><span>Docente de planta</span></div>
    <div class="field"><label>Dedicación</label><span>${esc(d.dedicacion || "—")}${
      d.dedicacion === "Horas semanales" && d.horasDedicacion
        ? ` · ${esc(d.horasDedicacion)} h/sem registradas${
            horasNum(d.horasDedicacion) > HORAS_MAX_SEMANALES
              ? ` (${HORAS_MAX_SEMANALES} reconocidas)`
              : ""
          }`
        : ""
    }</span></div>
    ${
      esTH
        ? `<div class="field"><label>Fecha de creación</label><span>${fmtFecha(exp.creado)}</span></div><div class="field"><label>Estado del proceso</label><span>${esc(expDocumento.estado)}</span></div>`
        : ""
    }
  </div>

  <h2>Resultado de la valoración</h2>
  ${snapshot?.baseRecalculada ? '<p class="note">Base recalculada a partir del expediente disponible. No se encontró el puntaje del cierre original.</p>' : ""}
  <div class="cat">
    <div class="box"><div class="label">Categoría docente calculada</div><div class="value">${esc(etiquetaCategoria(r.categoriaCalculada))}</div><div class="label" style="margin-top:4px">${puntosHistoricos("puntosCategoria", r.categoria)} puntos asociados a la categoría</div></div>
    <div class="box alt"><div class="label">Puntaje total</div><div class="value">${r.total.toFixed(2)} pts</div></div>
  </div>
  <table>
    <colgroup><col/><col style="width:28%"/></colgroup>
    <thead><tr><th>Componente</th><th class="num">Puntos reconocidos</th></tr></thead>
    <tbody>
      <tr><td>Formación académica</td><td class="num">${puntosHistoricos("formacion", r.formacion)}</td></tr>
      <tr><td>Categoría docente (${esc(etiquetaCategoria(r.categoriaCalculada))})</td><td class="num">${puntosHistoricos("puntosCategoria", r.categoria)}</td></tr>
      <tr><td>Experiencia calificada${
        r.experiencia.sinTope > r.experiencia.valor
          ? ` <span class="muted">(tope ${r.experiencia.tope} aplicado; calculado ${r.experiencia.sinTope.toFixed(2)})</span>`
          : ""
      }</td><td class="num">${puntosHistoricos("experiencia", r.experiencia.valor)}</td></tr>
      <tr><td>Productividad académica${
        r.productividad.sinTope > r.productividad.valor
          ? ` <span class="muted">(tope ${r.productividad.tope} aplicado; calculado ${r.productividad.sinTope.toFixed(2)})</span>`
          : ""
      }</td><td class="num">${puntosHistoricos("productividad", r.productividad.valor)}</td></tr>
      <tr class="total-row"><td>Puntaje total</td><td class="num">${puntosHistoricos("total", r.total)}</td></tr>
    </tbody>
  </table>
  ${estimativoHTML}
  ${histHTML}
  ${detalleFaltanteHTML}

  ${leyenda ? `<h2>Convención de la segunda valoración</h2>${leyenda}` : ""}

  ${
    expDocumento.formacion.length || (snapshot?.registros.formacion ?? 0) > 0
      ? `<h2>Formación académica</h2>${detalleFormacionTH}${!hayRegistrosDetalle && snapshot?.registros.formacion ? `<p class="note">Detalle de títulos no disponible en el cierre histórico.</p>` : ""}
  <table><colgroup><col style="width:40%"/><col style="width:30%"/><col style="width:17%"/><col style="width:13%"/></colgroup>
    <thead><tr><th>Título / nivel</th><th>Institución / lugar</th><th>Finalización</th><th class="num">Puntos</th></tr></thead>
    <tbody>${filaFormacion}</tbody>
  </table>`
      : ""
  }

  ${
    expDocumento.experiencia.length || (snapshot?.registros.experiencia ?? 0) > 0
      ? `<h2>Experiencia calificada</h2>
  ${!hayRegistrosDetalle && snapshot?.registros.experiencia ? `<p class="note">Detalle de experiencias no disponible en el cierre histórico.</p>` : ""}
  <table><colgroup><col style="width:32%"/><col style="width:22%"/><col style="width:17%"/><col style="width:17%"/><col style="width:12%"/></colgroup>
    <thead><tr><th>Entidad / actividad</th><th>Periodo</th><th>Tiempo certificado</th><th>Tiempo reconocido</th><th class="num">Puntos</th></tr></thead>
    <tbody>${filaExp}</tbody>
  </table>
  <p class="note">${esc(CRITERIO_SIMULTANEIDAD)}</p>`
      : ""
  }

  ${
    expDocumento.productividad.length || (snapshot?.registros.productividad ?? 0) > 0
      ? `<h2>Productividad académica</h2>
  ${!hayRegistrosDetalle && snapshot?.registros.productividad ? `<p class="note">Detalle de productos no disponible en el cierre histórico.</p>` : ""}
  <table><colgroup><col style="width:50%"/><col style="width:26%"/><col style="width:10%"/><col style="width:14%"/></colgroup>
    <thead><tr><th>Producto</th><th>ISSN / DOI</th><th class="num">Autores</th><th class="num">Puntos</th></tr></thead>
    <tbody>${filaProd}</tbody>
  </table>`
      : ""
  }

  ${obsHTML ? `<h2>Observaciones</h2>${obsHTML}` : ""}

  ${bitacora}

  <p class="footer">
    ${
      esTH
        ? "Documento de soporte institucional generado por el sistema de valoración para el ingreso docente. El sistema calcula y presenta resultados; no sustituye la decisión del Comité Interno ni el acto administrativo de reconocimiento de puntos."
        : "Este documento presenta el resultado calculado de su valoración para el ingreso docente. No constituye acto administrativo; la decisión corresponde al Comité Interno de Asignación y Reconocimiento de Puntaje (CIARP)."
    }
  </p>
</body>
</html>`
}

// Imprime/guarda como PDF sin salir de la vista (iframe oculto).
export function descargarDocumento(
  exp: Expediente,
  variante: VariantePDF,
  criterios: ConfigCategoriaEscalafon[] = DEFAULT_CRITERIOS_ESCALAFON,
  parametros?: ParametrosValoracion,
  numeroValoracion?: number,
) {
  const html = generarHTMLExpediente(exp, variante, criterios, parametros, numeroValoracion)
  const iframe = document.createElement("iframe")
  Object.assign(iframe.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "0",
    height: "0",
    border: "0",
  })
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument ?? iframe.contentWindow?.document
  if (!doc) {
    document.body.removeChild(iframe)
    return
  }
  doc.open()
  doc.write(html)
  doc.close()
  iframe.contentWindow?.focus()
  setTimeout(() => {
    iframe.contentWindow?.print()
    setTimeout(() => document.body.removeChild(iframe), 500)
  }, 250)
}
