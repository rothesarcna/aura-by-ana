import { useEffect, useRef, useId } from "react";
import { createPortal } from "react-dom";
import "./Modal.css";

export default function Modal({ title, children, onClose, busy = false, drawer = false }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => { if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open"); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return createPortal(
    <dialog ref={ref} className={`aura-dialog ${drawer ? "aura-drawer" : ""}`} aria-labelledby={id}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className="aura-dialog-header"><h3 id={id}>{title}</h3>
        <button type="button" className="btn ghost small" aria-label="Close dialog" disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="aura-dialog-body">{children}</div>
    </dialog>, document.querySelector(".dash") || document.body
  );
}
