"use client";

import { CornerDownLeft, LocateFixed, Search, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

export type NeighborhoodCommandItem = {
  code: string;
  name: string;
  rpa?: number;
  priorityPosition?: number;
  priorityScore?: number;
};

type NeighborhoodCommandProps = {
  items: NeighborhoodCommandItem[];
  selectedCode: string;
  onSelect: (code: string) => void;
  scope?: "district" | "neighborhood";
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

export function NeighborhoodCommand({ items, selectedCode, onSelect, scope = "neighborhood" }: NeighborhoodCommandProps) {
  const noun = scope === "district" ? "distrito sanitário" : "bairro";
  const plural = scope === "district" ? "distritos sanitários" : "bairros";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = items.find((item) => item.code === selectedCode) ?? items[0];
  const results = useMemo(() => {
    const normalized = normalize(query.trim());
    return (normalized ? items.filter((item) => normalize(item.name).includes(normalized)) : items).slice(0, 8);
  }, [items, query]);

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLocaleLowerCase() !== "f") return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, [contenteditable='true']") && target !== inputRef.current) return;
      event.preventDefault();
      setOpen(true);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function openCommand() {
    setQuery("");
    setHighlighted(0);
    setOpen(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }

  function closeCommand() {
    setOpen(false);
    setQuery("");
  }

  function updateQuery(value: string) {
    setQuery(value);
    setHighlighted(0);
    const normalized = normalize(value.trim());
    const firstMatch = normalized ? items.find((item) => normalize(item.name).includes(normalized)) : undefined;
    if (firstMatch && firstMatch.code !== selectedCode) onSelect(firstMatch.code);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCommand();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((current) => Math.min(current + 1, Math.max(0, results.length - 1)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter" && results[highlighted]) {
      event.preventDefault();
      onSelect(results[highlighted].code);
      closeCommand();
    }
  }

  return (
    <div className={`v2-neighborhood-command ${open ? "is-open" : ""}`}>
      <button type="button" className="v2-neighborhood-trigger" onClick={openCommand} aria-expanded={open} aria-haspopup="listbox" data-testid="v2-neighborhood-search">
        <span className="v2-neighborhood-trigger-icon"><LocateFixed size={16} /></span>
        <span><small>Localizar território</small><strong>{selected?.name ?? `Selecionar ${noun}`}</strong></span>
        <kbd>Ctrl F</kbd>
      </button>

      {open ? <>
        <button type="button" className="v2-command-backdrop" onClick={closeCommand} aria-label="Fechar busca territorial" />
        <div className="v2-neighborhood-popover" role="dialog" aria-label={`Buscar e navegar para um ${noun}`}>
          <div className="v2-neighborhood-searchbox">
            <Search size={18} />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded="true"
              aria-controls="v2-neighborhood-results"
              aria-autocomplete="list"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Digite um ${noun} do Recife`}
            />
            <button type="button" onClick={closeCommand} aria-label="Fechar busca"><X size={16} /></button>
          </div>
          <div className="v2-search-feedback" aria-live="polite">
            <span>{query ? `${results.length} correspondência${results.length === 1 ? "" : "s"}` : `${items.length} ${plural} disponíveis`}</span>
            <span>O mapa acompanha a busca</span>
          </div>
          <div id="v2-neighborhood-results" className="v2-neighborhood-results" role="listbox">
            {results.map((item, index) => (
              <button
                type="button"
                key={item.code}
                role="option"
                aria-selected={item.code === selectedCode}
                className={`${item.code === selectedCode ? "selected" : ""} ${index === highlighted ? "highlighted" : ""}`}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => { onSelect(item.code); closeCommand(); }}
              >
                <span><strong>{item.name}</strong><small>{scope === "neighborhood" ? `RPA ${item.rpa ?? "—"} · ` : ""}prioridade #{item.priorityPosition ?? "—"}</small></span>
                <em>{item.priorityScore ?? "—"}</em>
                <CornerDownLeft size={14} />
              </button>
            ))}
            {!results.length ? <p>Nenhum {noun} encontrado. Tente parte do nome.</p> : null}
          </div>
        </div>
      </> : null}
    </div>
  );
}

