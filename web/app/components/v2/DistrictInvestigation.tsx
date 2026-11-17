"use client";

import { ArrowUpRight, FileUp, GripHorizontal, MapPinned, RotateCcw, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CIVIL_DEFENSE_CATEGORIES } from "../../../lib/civil-defense-occurrences.js";

export type OccurrenceEvidence = {
  year: number;
  matchedRecords: number;
  unmatchedRecords: number;
  lastRecordDate: string | null;
  records: Array<{ code: string; total: number; categories: Record<string, number> }>;
  source: { name: string; url: string; importedAt: string; granularity: string };
};

export type InvestigationNeighborhood = {
  code: string;
  name: string;
  population2022: number;
  sanitationIndex: number;
  rainfall24hMm: number;
  priorityPosition: number;
  priorityScore: number;
};

export function countForCategory(record: OccurrenceEvidence["records"][number] | undefined, category: string) {
  return category === "all" ? record?.total ?? 0 : record?.categories[category] ?? 0;
}

type Props = {
  districtName: string;
  neighborhoods: InvestigationNeighborhood[];
  evidence: OccurrenceEvidence | null;
  year: number;
  years: number[];
  category: string;
  selectedCode: string | null;
  onYearChange: (year: number) => void;
  onCategoryChange: (category: string) => void;
  onSelect: (code: string) => void;
  onCreateAction: (code: string) => void;
  onImport: (file: File) => Promise<void>;
  onClearImport: () => void;
  onClose: () => void;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

function formatConsultationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "data não identificada" : date.toLocaleString("pt-BR");
}

export function DistrictInvestigation({ districtName, neighborhoods, evidence, year, years, category, selectedCode, onYearChange, onCategoryChange, onSelect, onCreateAction, onImport, onClearImport, onClose }: Props) {
  const [importError, setImportError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [position, setPosition] = useState({ x: 16, y: 16 });
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector(".v2-provenance-layer")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    }
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [onClose]);

  const constrainPosition = useCallback((x: number, y: number) => {
    const panel = panelRef.current;
    const stage = panel?.parentElement;
    if (!panel || !stage) return { x, y };
    return {
      x: Math.max(10, Math.min(x, stage.clientWidth - panel.offsetWidth - 10)),
      y: Math.max(10, Math.min(y, stage.clientHeight - panel.offsetHeight - 10)),
    };
  }, []);

  useEffect(() => {
    const stage = panelRef.current?.parentElement;
    if (!stage || position === null) return;
    const observer = new ResizeObserver(() => {
      setPosition((current) => {
        if (!current) return current;
        const next = constrainPosition(current.x, current.y);
        return next.x === current.x && next.y === current.y ? current : next;
      });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [constrainPosition, position !== null]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const panel = panelRef.current;
    const stage = panel?.parentElement;
    if (!panel || !stage) return;
    const panelBounds = panel.getBoundingClientRect();
    const stageBounds = stage.getBoundingClientRect();
    const left = panelBounds.left - stageBounds.left;
    const top = panelBounds.top - stageBounds.top;
    dragRef.current = { x: event.clientX, y: event.clientY, left, top };
    setDragging(true);
    setPosition({ x: left, y: top });
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setPosition(constrainPosition(drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y));
  }

  function stopDrag() {
    dragRef.current = null;
    setDragging(false);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const deltas: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
    if (event.key === "Home") {
      event.preventDefault();
      setPosition(constrainPosition(16, 16));
      return;
    }
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    const panel = panelRef.current;
    const stage = panel?.parentElement;
    if (!panel || !stage) return;
    const panelBounds = panel.getBoundingClientRect();
    const stageBounds = stage.getBoundingClientRect();
    setPosition((current) => {
      const left = current?.x ?? panelBounds.left - stageBounds.left;
      const top = current?.y ?? panelBounds.top - stageBounds.top;
      return constrainPosition(left + delta[0], top + delta[1]);
    });
  }
  const counts = useMemo(() => new Map(evidence?.records.map((record) => [record.code, countForCategory(record, category)]) ?? []), [evidence, category]);
  const rows = useMemo(() => neighborhoods.map((item) => ({ ...item, count: counts.get(item.code) ?? 0 }))
    .sort((left, right) => right.count - left.count || left.priorityPosition - right.priorityPosition), [neighborhoods, counts]);
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  const neighborhoodsWithRecords = rows.filter((item) => item.count > 0).length;
  const selected = rows.find((item) => item.code === selectedCode);
  const sourceUrl = evidence?.source.url ?? "https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil";

  async function importFile(file: File) {
    setImportError(null);
    try { await onImport(file); }
    catch (cause) { setImportError(cause instanceof Error ? cause.message : "Não foi possível ler o CSV."); }
  }

  return <aside ref={panelRef} className={`v2-investigation-panel ${dragging ? "is-dragging" : ""}`} aria-label={`Investigação de ${districtName}`} data-testid="v2-investigation-panel" style={{ left: position.x, top: position.y, right: "auto" }}>
    <header>
      <div className="v2-panel-heading"><span><MapPinned size={18} /></span><div><small>Recorte territorial</small><h2>{districtName}</h2></div></div>
      <button type="button" onClick={onClose} aria-label="Fechar investigação"><X size={18} /></button>
    </header>
    <div className="v2-investigation-move-bar">
      <button type="button" className="v2-investigation-drag-handle" aria-label="Mover painel de investigação. Arraste ou use as setas do teclado. Pressione Home para voltar à posição inicial."
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={moveWithKeyboard}>
        <GripHorizontal size={18} /><span>Arraste para mover</span>
      </button>
      <button type="button" onClick={() => setPosition(constrainPosition(16, 16))} aria-label="Reposicionar painel" title="Voltar à posição inicial"><RotateCcw size={15} /></button>
    </div>
    <p className="v2-investigation-intro">Compare a prioridade dos bairros com atendimentos registrados pela Defesa Civil.</p>
    <div className="v2-investigation-filters">
      <label>Ano<select value={year} onChange={(event) => onYearChange(Number(event.target.value))} aria-label="Ano dos atendimentos">{years.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label>Tipo<select value={category} onChange={(event) => onCategoryChange(event.target.value)} aria-label="Tipo de atendimento"><option value="all">Todos os atendimentos</option>{CIVIL_DEFENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
    </div>
    <div className="v2-investigation-import"><FileUp size={15} /><span>Tem o CSV oficial de {year}?</span><label>Importar arquivo<input type="file" accept=".csv,text/csv" aria-label={`Importar CSV de atendimentos de ${year}`} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ""; }} /></label></div>
    {evidence?.year === year && evidence.source.name.startsWith("CSV importado") ? <button type="button" className="v2-investigation-clear" onClick={onClearImport}>Remover importação local</button> : null}
    {importError ? <p className="v2-investigation-import-error" role="alert">{importError}</p> : null}
    {evidence && evidence.year === year ? <>
      <div className="v2-investigation-summary"><div><small>Registros no distrito</small><strong>{formatNumber(total)}</strong></div><div><small>Bairros com registros</small><strong>{neighborhoodsWithRecords}/{neighborhoods.length}</strong></div></div>
      <div className="v2-investigation-list-heading"><strong>Bairros do distrito</strong><span>Registros · prioridade Tyde</span></div>
      <div className="v2-investigation-list">{rows.map((item) => <button type="button" key={item.code} className={item.code === selectedCode ? "active" : ""} onClick={() => onSelect(item.code)} aria-pressed={item.code === selectedCode} data-testid={`v2-investigation-neighborhood-${item.code}`}><span><strong>{item.name}</strong><small>#{item.priorityPosition} na fila de bairros · índice {item.priorityScore}/100</small></span><b>{formatNumber(item.count)}</b></button>)}</div>
      {selected ? <div className="v2-investigation-detail"><strong>{selected.name}</strong><span>{formatNumber(selected.count)} registros em {year} · {selected.population2022 ? formatNumber(selected.count / selected.population2022 * 10_000) : "—"} por 10 mil habitantes</span><small>Saneamento: {selected.sanitationIndex.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% · chuva atual em 24 h: {selected.rainfall24hMm.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm. Períodos diferentes; esta comparação não estabelece causalidade.</small><button type="button" className="v2-investigation-action-link" onClick={() => onCreateAction(selected.code)}>Registrar ação neste bairro <ArrowUpRight size={12} /></button></div> : null}
    </> : <div className="v2-investigation-empty">Nenhum registro carregado para este ano. Consulte a fonte ou importe o CSV oficial.</div>}
    <footer><a href={sourceUrl} target="_blank" rel="noreferrer">Fonte: Defesa Civil do Recife <ArrowUpRight size={12} /></a>{evidence?.year === year ? <span>{evidence.source.name.startsWith("CSV importado") ? "CSV importado localmente" : evidence.source.name.startsWith("Cópia agregada") ? "Cópia agregada da base oficial" : "Base oficial consultada pela Tyde"} em {formatConsultationDate(evidence.source.importedAt)} · Último registro com bairro reconhecido: {evidence.lastRecordDate ? new Date(`${evidence.lastRecordDate}T12:00:00`).toLocaleDateString("pt-BR") : "data não identificada"} · {formatNumber(evidence.unmatchedRecords)} linhas sem bairro compatível.</span> : <span>Dados históricos por bairro informado no registro.</span>}<small>O arquivo não traz coordenadas; as cores representam contagens por bairro. Tipos agrupados por palavras-chave; os registros não alteram o índice Tyde.</small></footer>
  </aside>;
}
