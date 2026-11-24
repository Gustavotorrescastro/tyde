"use client";

import { ArrowLeft, ArrowRight, BookOpen, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { track } from "../../../lib/analytics/client";

const STEPS = [
  { target: ".v2-neighborhood-command", title: "Comece pelo território", text: "Use a busca para localizar um distrito sanitário ou bairro. Ao selecionar um território no mapa ou na fila, os indicadores do painel acompanham a sua escolha." },
  { target: ".v2-decision-dock", title: "Os dados principais, no topo", text: "Veja o Índice Tyde, o saneamento, a chuva em 24 horas, o histórico epidemiológico e a maré. O índice organiza a atenção relativa; não é um alerta oficial. A maré é uma referência única para todo o Recife." },
  { target: ".v2-rail-layer-list", title: "Explore as camadas do mapa", text: "Alterne entre prioridade, saneamento, chuva e maré para mudar a leitura do mapa. A legenda explica as cores. Passe o mouse ou navegue pelo teclado nos botões para ler uma explicação." },
  { target: ".v2-priority-toolbar", title: "Escolha a escala e abra a fila", text: "Alterne entre os 8 distritos sanitários e os 94 bairros. A fila de prioridades aparece à esquerda: busque um território, selecione uma linha, arraste a barra para mover a lista ou feche-a para ampliar a área livre do mapa." },
  { target: ".v2-rail-tool-list", title: "Organize o acompanhamento", text: "Em Gestão, registre ações, acompanhe a progressão, defina metas e consulte o Histórico epidemiológico no botão de relógio. Monitor e Comunicação reúnem os recursos de acompanhamento e comunicação territorial." },
  { target: ".v2-rail-source", title: "Confira a origem dos dados", text: "Fontes reúne as bases, datas de referência e limitações de cada indicador. Confira a atualização antes de interpretar os valores. Você pode abrir este tutorial novamente a qualquer momento." },
];

export function DashboardTutorial({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  function changeStep(next: number) {
    if (next === step) return;
    const ids = ["territory", "indicators", "layers", "scope_queue", "management", "sources"];
    track("tutorial_step_changed", { feature_id: "onboarding_reference", step_id: ids[next] });
    setStep(next);
  }
  const [layout, setLayout] = useState<{ target: { left: number; top: number; width: number; height: number }; card: { left: number; top: number } } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const scroll = { x: window.scrollX, y: window.scrollY };
    dialog?.showModal();
    return () => {
      dialog?.close();
      previousFocus?.focus({ preventScroll: true });
      window.scrollTo(scroll.x, scroll.y);
    };
  }, []);

  useEffect(() => {
    const target = document.querySelector<HTMLElement>(STEPS[step].target);
    target?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    function measure() {
      const rect = target?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(400, window.innerWidth - 32);
      const height = cardRef.current?.offsetHeight ?? 320;
      const beside = rect.right + width + 32 < window.innerWidth;
      const top = beside ? rect.top : rect.bottom + 18;
      setLayout({
        target: { left: Math.max(4, rect.left - 4), top: Math.max(4, rect.top - 4), width: Math.min(rect.width + 8, window.innerWidth - 8), height: rect.height + 8 },
        card: { left: Math.max(16, Math.min(beside ? rect.right + 20 : rect.left, window.innerWidth - width - 16)), top: Math.max(16, Math.min(top, window.innerHeight - height - 16)) },
      });
    }
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    if (cardRef.current) observer.observe(cardRef.current);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [step]);

  return <dialog ref={dialogRef} className="v2-tutorial" aria-labelledby="v2-tutorial-title" aria-describedby="v2-tutorial-text"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); onClose(); } }}>
    {layout ? <div className="v2-tutorial-highlight" style={layout.target} aria-hidden="true" /> : null}
    <div ref={cardRef} className="v2-tutorial-card" style={layout?.card}>
      <header><span><BookOpen size={18} /> Conheça o Tyde</span><button type="button" onClick={onClose} aria-label="Fechar tutorial"><X size={20} /></button></header>
      <div aria-live="polite" aria-atomic="true"><small>Passo {step + 1} de {STEPS.length}</small><h2 id="v2-tutorial-title">{STEPS[step].title}</h2><p id="v2-tutorial-text">{STEPS[step].text}</p></div>
      <div className="v2-tutorial-dots" aria-hidden="true">{STEPS.map((item, index) => <i key={item.title} className={index === step ? "active" : ""} />)}</div>
      <footer><button type="button" onClick={() => { if (step) changeStep(step - 1); else onClose(); }}>{step ? <><ArrowLeft size={16} /> Voltar</> : "Pular tutorial"}</button><button type="button" className="v2-tutorial-next" onClick={() => { if (step < STEPS.length - 1) changeStep(step + 1); else onClose(); }}>{step < STEPS.length - 1 ? <>Próximo <ArrowRight size={16} /></> : "Concluir"}</button></footer>
    </div>
  </dialog>;
}
