"use client";

import { GripHorizontal, RotateCcw, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

const initialPosition = { x: 12, y: 54 };

export function PriorityDrawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const drawerRef = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [position, setPosition] = useState(initialPosition);
  const [dragging, setDragging] = useState(false);

  function constrain(x: number, y: number) {
    const drawer = drawerRef.current;
    const stage = drawer?.parentElement;
    if (!drawer || !stage) return { x, y };
    return {
      x: Math.max(10, Math.min(x, stage.clientWidth - drawer.offsetWidth - 10)),
      y: Math.max(initialPosition.y, Math.min(y, stage.clientHeight - drawer.offsetHeight - 10)),
    };
  }

  useEffect(() => {
    const stage = drawerRef.current?.parentElement;
    if (!stage || !open) return;
    const observer = new ResizeObserver(() => {
      setPosition((current) => {
        const next = constrain(current.x, current.y);
        return next.x === current.x && next.y === current.y ? current : next;
      });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [open]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
    setDragging(true);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return;
    setPosition(constrain(drag.current.left + event.clientX - drag.current.x, drag.current.top + event.clientY - drag.current.y));
  }

  function stopDrag() {
    drag.current = null;
    setDragging(false);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const deltas: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    setPosition((current) => constrain(current.x + delta[0], current.y + delta[1]));
  }

  return <aside ref={drawerRef} id="v2-priority-queue" className={`v2-priority-drawer ${open ? "is-open" : ""} ${dragging ? "is-dragging" : ""}`}
    hidden={!open} aria-label="Onde agir primeiro" style={{ left: position.x, top: position.y }}>
    <header>
      <div><span>Triagem operacional</span><h2>Prioridades territoriais</h2></div>
      <button type="button" onClick={onClose} aria-label="Fechar fila de prioridade"><X size={18} /></button>
    </header>
    <div className="v2-queue-move-bar">
      <button type="button" className="v2-queue-drag-handle" aria-label="Mover fila de prioridade. Arraste ou use as setas do teclado."
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={moveWithKeyboard}>
        <GripHorizontal size={18} /><span>Arraste para mover</span>
      </button>
      <button type="button" onClick={() => setPosition(constrain(initialPosition.x, initialPosition.y))} aria-label="Reposicionar fila à esquerda" title="Reposicionar à esquerda"><RotateCcw size={15} /></button>
    </div>
    {children}
  </aside>;
}
