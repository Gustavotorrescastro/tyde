"use client";

import { type ButtonHTMLAttributes, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

type HelpButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  explanation: string;
  helpTitle: string;
};

/** The same description is available on hover and keyboard focus. */
export function HelpButton({ explanation, helpTitle, children, onClick, ...props }: HelpButtonProps) {
  const id = useId();
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useRef(false);

  function cancelHide() {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }

  function hideSoon() {
    cancelHide();
    if (focused.current) return;
    hideTimer.current = setTimeout(() => setPosition(null), 120);
  }

  function show(button: HTMLButtonElement) {
    cancelHide();
    const rect = button.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const beside = rect.right + width + 20 < window.innerWidth && rect.width < 120;
    setPosition({
      left: Math.max(12, Math.min(beside ? rect.right + 10 : rect.left, window.innerWidth - width - 12)),
      top: Math.max(12, Math.min(beside ? rect.top : rect.bottom + 8, window.innerHeight - 220)),
    });
  }

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  useEffect(() => {
    if (!position) return;
    const dismiss = () => setPosition(null);
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      dismiss();
    }
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [position]);

  return <>
    <button {...props} aria-describedby={position ? id : undefined}
      onPointerEnter={(event) => { if (event.pointerType !== "touch") show(event.currentTarget); }}
      onPointerLeave={hideSoon} onFocus={(event) => { focused.current = true; show(event.currentTarget); }} onBlur={() => { focused.current = false; hideSoon(); }}
      onClick={(event) => { cancelHide(); setPosition(null); onClick?.(event); }}>
      {children}
    </button>
    {position ? createPortal(<div id={id} role="tooltip" className="v2-help-tooltip" style={position}
      onPointerEnter={cancelHide} onPointerLeave={hideSoon}>
      <strong>{helpTitle}</strong><span>{explanation}</span>
    </div>, document.body) : null}
  </>;
}
