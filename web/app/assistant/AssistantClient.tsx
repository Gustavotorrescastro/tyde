"use client";

import { ArrowLeft, ArrowUpRight, BookOpen, LoaderCircle, MessageCircleQuestion, Send } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { RAG_PERSONAS, type RagPersonaId } from "../../lib/rag/personas";
import type { RagAnswer } from "../../lib/rag/answer";

export default function AssistantClient({
  available,
  corpus,
}: {
  available: boolean;
  corpus: { title: string; snapshotDate: string; documentCount: number };
}) {
  const [persona, setPersona] = useState<RagPersonaId>("vigilancia");
  const [question, setQuestion] = useState<string>(RAG_PERSONAS[0].example);
  const [result, setResult] = useState<RagAnswer | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const selected = RAG_PERSONAS.find((item) => item.id === persona)!;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !available) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ question: question.trim(), persona }),
      });
      const data = await response.json() as RagAnswer & { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível responder.");
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível responder.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="rag-page">
    <div className="rag-shell">
      <header className="rag-header">
        <Link href="/" className="rag-back"><ArrowLeft size={17} /> Voltar à Tyde</Link>
        <span className="rag-brand">TYDE <span>/ Assistente</span></span>
      </header>
      <div className="rag-layout">
        <aside className="rag-sidebar">
          <span className="rag-kicker">Consulta documental</span>
          <h1>Pergunte à Tyde</h1>
          <p>Respostas fundamentadas no pacote de atualizações de 06/11/2026. Escolha o trabalho que mais se aproxima da sua pergunta.</p>
          <div className="rag-corpus-card">
            <BookOpen size={20} />
            <div><strong>{corpus.documentCount} documentos</strong><span>{corpus.title} · referência histórica</span></div>
          </div>
          <div className="rag-persona-label">Perspectiva de trabalho</div>
          <div className="rag-personas" role="group" aria-label="Perspectiva de trabalho">
            {RAG_PERSONAS.map((item) => <button key={item.id} type="button" className={item.id === persona ? "selected" : ""} aria-pressed={item.id === persona} onClick={() => { setPersona(item.id); setQuestion(item.example); setResult(null); setError(""); }}>
              <strong>{item.name}</strong><small>{item.goal}</small>
            </button>)}
          </div>
        </aside>
        <section className="rag-content" aria-label="Pergunta e resposta">
          <div className="rag-intro"><MessageCircleQuestion size={24} /><div><span>Perspectiva selecionada</span><h2>{selected.name}</h2></div></div>
          <form onSubmit={submit} className="rag-form">
            <label htmlFor="rag-question">Sua pergunta</label>
            <textarea id="rag-question" value={question} onChange={(event) => setQuestion(event.target.value)} minLength={8} maxLength={800} rows={5} placeholder="Pergunte sobre funções, limites, decisões ou analytics da Tyde..." disabled={!available || loading} required />
            <div className="rag-form-bottom">
              <span>Os documentos não fornecem dados ao vivo nem comprovam decisões institucionais.</span>
              <button type="submit" disabled={!available || loading || question.trim().length < 8}>
                {loading ? <LoaderCircle size={16} className="rag-spin" /> : <Send size={16} />}
                {loading ? "Consultando" : "Consultar"}
              </button>
            </div>
          </form>
          {!available && <div className="rag-state" role="status">O serviço de respostas ainda não está configurado neste ambiente.</div>}
          {error && <div className="rag-error" role="alert">{error}</div>}
          {result && <article className="rag-answer" aria-live="polite">
            <div className="rag-answer-heading"><span>Resposta fundamentada</span>{result.insufficientEvidence && <b>Evidência insuficiente</b>}</div>
            <p>{result.answer}</p>
            <div className="rag-answer-meta">Base documental de {new Date(result.corpus.snapshotDate + "T12:00:00").toLocaleDateString("pt-BR")} · não inclui dados em tempo real</div>
            <h3>Fontes utilizadas</h3>
            {result.sources.length ? <ol className="rag-sources">{result.sources.map((source) => <li key={source.id}>
              <a href={source.url} target="_blank" rel="noreferrer">{source.title} <ArrowUpRight size={14} /></a>
              <p>{source.excerpt}</p>
            </li>)}</ol> : <p className="rag-no-sources">Nenhuma passagem sustenta uma resposta específica.</p>}
          </article>}
        </section>
      </div>
    </div>
  </main>;
}
