"use client";

import { AlertTriangle, ArrowUpRight, FileUp, MapPinned, RefreshCw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
  loading: boolean;
  error: string | null;
  year: number;
  category: string;
  selectedCode: string | null;
  onYearChange: (year: number) => void;
  onCategoryChange: (category: string) => void;
  onSelect: (code: string) => void;
  onCreateAction: (code: string) => void;
  onRetry: () => void;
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

export function DistrictInvestigation({ districtName, neighborhoods, evidence, loading, error, year, category, selectedCode, onYearChange, onCategoryChange, onSelect, onCreateAction, onRetry, onImport, onClearImport, onClose }: Props) {
  const [importError, setImportError] = useState<string | null>(null);
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector(".v2-provenance-layer")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    }
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [onClose]);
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

  return <aside className="v2-investigation-panel" aria-label={`Investigação de ${districtName}`} data-testid="v2-investigation-panel">
    <header>
      <div className="v2-panel-heading"><span><MapPinned size={18} /></span><div><small>Recorte territorial</small><h2>{districtName}</h2></div></div>
      <button type="button" onClick={onClose} aria-label="Fechar investigação"><X size={18} /></button>
    </header>
    <p className="v2-investigation-intro">Compare a prioridade dos bairros com atendimentos registrados pela Defesa Civil.</p>
    <div className="v2-investigation-filters">
      <label>Ano<select value={year} onChange={(event) => onYearChange(Number(event.target.value))} aria-label="Ano dos atendimentos"><option value={2024}>2024</option><option value={2023}>2023</option></select></label>
      <label>Tipo<select value={category} onChange={(event) => onCategoryChange(event.target.value)} aria-label="Tipo de atendimento"><option value="all">Todos os atendimentos</option>{CIVIL_DEFENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
    </div>
    {loading ? <p className="v2-investigation-message" role="status"><RefreshCw size={15} className="is-spinning" /> Consultando a base oficial de {year}…</p> : null}
    {error ? <div className="v2-investigation-error" role="alert"><AlertTriangle size={16} /><span>{error}</span><button type="button" onClick={onRetry}>Tentar novamente</button></div> : null}
    <div className="v2-investigation-import"><FileUp size={15} /><span>Tem o CSV oficial de {year}?</span><label>Importar arquivo<input type="file" accept=".csv,text/csv" aria-label={`Importar CSV de atendimentos de ${year}`} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ""; }} /></label></div>
    {evidence?.year === year && evidence.source.name.startsWith("CSV importado") ? <button type="button" className="v2-investigation-clear" onClick={onClearImport}>Remover importação local</button> : null}
    {importError ? <p className="v2-investigation-import-error" role="alert">{importError}</p> : null}
    {evidence && evidence.year === year ? <>
      <div className="v2-investigation-summary"><div><small>Registros no distrito</small><strong>{formatNumber(total)}</strong></div><div><small>Bairros com registros</small><strong>{neighborhoodsWithRecords}/{neighborhoods.length}</strong></div></div>
      <div className="v2-investigation-list-heading"><strong>Bairros do distrito</strong><span>Registros · prioridade Tyde</span></div>
      <div className="v2-investigation-list">{rows.map((item) => <button type="button" key={item.code} className={item.code === selectedCode ? "active" : ""} onClick={() => onSelect(item.code)} aria-pressed={item.code === selectedCode} data-testid={`v2-investigation-neighborhood-${item.code}`}><span><strong>{item.name}</strong><small>#{item.priorityPosition} na fila de bairros · índice {item.priorityScore}/100</small></span><b>{formatNumber(item.count)}</b></button>)}</div>
      {selected ? <div className="v2-investigation-detail"><strong>{selected.name}</strong><span>{formatNumber(selected.count)} registros em {year} · {selected.population2022 ? formatNumber(selected.count / selected.population2022 * 10_000) : "—"} por 10 mil habitantes</span><small>Saneamento: {selected.sanitationIndex.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% · chuva atual em 24 h: {selected.rainfall24hMm.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm. Períodos diferentes; esta comparação não estabelece causalidade.</small><button type="button" className="v2-investigation-action-link" onClick={() => onCreateAction(selected.code)}>Registrar ação neste bairro <ArrowUpRight size={12} /></button></div> : null}
    </> : <div className="v2-investigation-empty">{loading ? "" : "Nenhum registro carregado para este ano. Consulte a fonte ou importe o CSV oficial."}</div>}
    <footer><a href={sourceUrl} target="_blank" rel="noreferrer">Fonte: Defesa Civil do Recife <ArrowUpRight size={12} /></a>{evidence?.year === year ? <span>{evidence.source.name.startsWith("CSV importado") ? "CSV importado localmente" : "Base oficial consultada pela Tyde"} em {formatConsultationDate(evidence.source.importedAt)} · Último registro com bairro reconhecido: {evidence.lastRecordDate ? new Date(`${evidence.lastRecordDate}T12:00:00`).toLocaleDateString("pt-BR") : "data não identificada"} · {formatNumber(evidence.unmatchedRecords)} linhas sem bairro compatível.</span> : <span>Dados históricos por bairro informado no registro.</span>}<small>O arquivo não traz coordenadas; as cores representam contagens por bairro. Tipos agrupados por palavras-chave; os registros não alteram o índice Tyde.</small></footer>
  </aside>;
}
