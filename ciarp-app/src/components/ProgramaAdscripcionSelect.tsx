"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  normalizarBusquedaCatalogo,
  programasParaAdscripcion,
} from "../lib/catalogo-academico";
import type { Sede } from "../lib/store";

type Props = {
  sede: Sede | "";
  facultad: string;
  value?: string;
  onChange: (programaId: string | undefined) => void;
};

export function ProgramaAdscripcionSelect(props: Props) {
  return <SelectorPrograma key={JSON.stringify([props.sede, props.facultad])} {...props} />;
}

function SelectorPrograma({ sede, facultad, value, onChange }: Props) {
  const id = useId();
  const listaId = `${id}-programas`;
  const campo = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState<string | null>(null);
  const [activo, setActivo] = useState(-1);
  const programas = useMemo(
    () => programasParaAdscripcion(sede, facultad),
    [sede, facultad],
  );
  const seleccionado = programas.find((programa) => programa.id === value);
  const consulta = normalizarBusquedaCatalogo(busqueda ?? "");
  const visibles = useMemo(() => {
    if (!consulta) return programas;
    const fragmentos = consulta.split(" ");
    return programas
      .map((programa) => {
        const nombre = normalizarBusquedaCatalogo(programa.nombre);
        const palabras = nombre.split(" ");
        const empieza = nombre.startsWith(consulta) ||
          fragmentos.every((fragmento, indice) => palabras[indice]?.startsWith(fragmento));
        return { programa, nombre, empieza };
      })
      .filter(({ nombre }) => fragmentos.every((fragmento) => nombre.includes(fragmento)))
      .sort((a, b) => Number(b.empieza) - Number(a.empieza))
      .map(({ programa }) => programa);
  }, [consulta, programas]);

  const faltaSeleccion = !sede
    ? (!facultad.trim() ? "Selecciona la sede y la facultad." : "Selecciona la sede.")
    : !facultad.trim() ? "Selecciona la facultad." : "";
  const opcionActiva = abierto && visibles[activo] ? `${listaId}-${activo}` : undefined;

  useEffect(() => {
    if (opcionActiva) {
      document.getElementById(opcionActiva)?.scrollIntoView({ block: "nearest" });
    }
  }, [opcionActiva]);

  useEffect(() => {
    if (!abierto && document.activeElement === campo.current) campo.current?.select();
  }, [abierto, seleccionado?.nombre]);

  function abrir() {
    setAbierto(true);
    campo.current?.select();
  }

  function cerrar() {
    setAbierto(false);
    setBusqueda(null);
    setActivo(-1);
  }

  function elegir(programaId: string | undefined) {
    onChange(programaId);
    campo.current?.focus();
    cerrar();
  }

  function manejarTecla(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setAbierto(true);
      if (!visibles.length) return;
      setActivo((indice) => event.key === "ArrowDown"
        ? Math.min(indice + 1, visibles.length - 1)
        : indice < 0 ? visibles.length - 1 : Math.max(indice - 1, 0));
    } else if (event.key === "Enter" && abierto) {
      event.preventDefault();
      if (visibles[activo]) elegir(visibles[activo].id);
    } else if (event.key === "Escape" && abierto) {
      event.preventDefault();
      event.stopPropagation();
      cerrar();
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] font-semibold leading-5 text-text-primary">
        Programa académico de adscripción
      </label>
      <div className="relative">
        <input
          ref={campo}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={abierto}
          aria-controls={listaId}
          aria-activedescendant={opcionActiva}
          aria-describedby={`${id}-ayuda`}
          autoComplete="off"
          value={busqueda ?? seleccionado?.nombre ?? ""}
          placeholder="Escribe o selecciona un programa"
          disabled={Boolean(faltaSeleccion)}
          className="h-11 w-full rounded-[8px] border border-border-soft bg-surface px-3 pr-12 text-[15px] text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:border-navy disabled:bg-disabled disabled:text-text-secondary"
          onFocus={abrir}
          onClick={() => { if (!abierto) abrir(); }}
          onBlur={cerrar}
          onChange={(event) => {
            setBusqueda(event.target.value);
            setAbierto(true);
            setActivo(-1);
          }}
          onKeyDown={manejarTecla}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={abierto ? "Cerrar programas" : "Mostrar programas"}
          aria-controls={listaId}
          aria-expanded={abierto}
          disabled={Boolean(faltaSeleccion)}
          className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-text-secondary enabled:hover:text-navy disabled:cursor-not-allowed"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (abierto) cerrar();
            else {
              campo.current?.focus();
              abrir();
            }
          }}
        >
          <ChevronDown aria-hidden="true" className={`size-5 ${abierto ? "rotate-180" : ""}`} />
        </button>
        <ul
          id={listaId}
          role="listbox"
          aria-label="Programas académicos disponibles"
          hidden={!abierto || visibles.length === 0}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-[8px] border border-border-soft bg-surface py-1 shadow-[var(--shadow-soft)]"
          onMouseDown={(event) => event.preventDefault()}
        >
          {abierto && visibles.map((programa, indice) => (
            <li
              key={programa.id}
              id={`${listaId}-${indice}`}
              role="option"
              aria-selected={activo === indice || (activo === -1 && programa.id === value)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-[15px] text-text-primary hover:bg-navy/5 ${activo === indice ? "bg-navy/10 outline-2 -outline-offset-2 outline-navy" : ""}`}
              onClick={() => elegir(programa.id)}
            >
              <span className="flex-1">{programa.nombre}</span>
              {programa.id === value && <Check aria-hidden="true" className="size-4 shrink-0 text-navy" />}
            </li>
          ))}
        </ul>
        <div
          role="status"
          className={abierto && visibles.length === 0
            ? "absolute inset-x-0 top-full z-20 mt-1 rounded-[8px] border border-border-soft bg-surface p-3 text-[14px] text-text-secondary shadow-[var(--shadow-soft)]"
            : "sr-only"}
        >
          {abierto && visibles.length === 0 && (consulta
            ? "No se encontraron programas con ese nombre"
            : "No hay programas del catálogo verificados para esta combinación.")}
        </div>
      </div>
      {!faltaSeleccion && programas.length === 0 && (
        <span className="text-[12px] leading-4 text-text-secondary">
          No hay programas del catálogo verificados para esta combinación.
        </span>
      )}
      {value && (
        <button
          type="button"
          className="min-h-8 self-start rounded px-1 text-[13px] font-medium text-navy underline focus-visible:outline-2 focus-visible:outline-navy"
          onClick={() => elegir(undefined)}
        >
          Quitar selección
        </button>
      )}
      <span id={`${id}-ayuda`} className="text-[12px] leading-4 text-text-secondary">
        {faltaSeleccion || "Opcional. No asigna títulos ni modifica clasificación o puntaje."}
      </span>
    </div>
  );
}
