import {useTranslation} from "react-i18next";
import "./Modal.i18n";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CircleX } from "lucide-react";
import {
  getFocusableElements,
  isTopLayer,
  nextFocusIndex,
  registerModal,
} from "./modal.helpers";
import "./modal.css";

type ModalProps = {
  title: string;
  close: () => void;
  children: ReactNode;
  size?: "standard" | "wide" | "compact";
  expanded?: boolean;
  scrollResetKey?: number;
  closeDisabled?: boolean;
};

const Modal: FC<ModalProps> = ({
  title,
  close,
  children,
  size = "standard",
  expanded = false,
  scrollResetKey,
  closeDisabled = false,
}) => {
  const {t}=useTranslation("components.modal");
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(close);
  const closeDisabledRef = useRef(closeDisabled);
  const pointerOnBackdrop = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);

  useLayoutEffect(() => {
    closeRef.current = close;
    closeDisabledRef.current = closeDisabled;
  }, [close,closeDisabled]);

  const syncViewport = useCallback(() => {
    const layer = layerRef.current;
    const viewport = window.visualViewport;
    if (!layer || !viewport) return;
    layer.style.setProperty("--modal-viewport-height", `${viewport.height}px`);
    layer.style.setProperty("--modal-viewport-top", `${viewport.offsetTop}px`);
  }, []);

  useLayoutEffect(() => {
    if (!expanded || !scrollResetKey) return;
    syncViewport();
    closeButtonRef.current?.focus({ preventScroll: true });
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    // The native file picker may restore the visual viewport after React renders.
    const frame = requestAnimationFrame(syncViewport);
    return () => cancelAnimationFrame(frame);
  }, [expanded, scrollResetKey, syncViewport]);

  const requestClose = useCallback(() => {
    if (timer.current !== null || closeDisabledRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      closeRef.current();
      return;
    }
    setClosing(true);
    timer.current = setTimeout(() => closeRef.current(), 180);
  }, []);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const panel = panelRef.current;
    if (!layer || !panel) return;
    const previous = document.activeElement as HTMLElement | null;
    const unregister = registerModal(layer);
    closeButtonRef.current?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (!isTopLayer(layer)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
      } else if (event.key === "Tab") {
        const elements = getFocusableElements(panel);
        const active = elements.indexOf(document.activeElement as HTMLElement);
        const next = nextFocusIndex(elements.length, active, event.shiftKey);
        if (next === -1) {
          event.preventDefault();
          panel.focus({ preventScroll: true });
        } else if (active < 0 || (event.shiftKey && active === 0) ||
          (!event.shiftKey && active === elements.length - 1)) {
          event.preventDefault();
          elements[next]?.focus();
        }
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (isTopLayer(layer) && event.target instanceof Node && !panel.contains(event.target))
        (getFocusableElements(panel)[0] ?? panel).focus({ preventScroll: true });
    };
    const viewport = window.visualViewport;
    const resize = syncViewport;
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    window.addEventListener("focus", resize);
    window.addEventListener("pageshow", resize);
    document.addEventListener("visibilitychange", resize);
    resize();
    return () => {
      const wasTop = isTopLayer(layer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      window.removeEventListener("focus", resize);
      window.removeEventListener("pageshow", resize);
      document.removeEventListener("visibilitychange", resize);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      unregister();
      if (wasTop && previous?.isConnected && !previous.closest("[inert]")) previous.focus({ preventScroll: true });
    };
  }, [requestClose, syncViewport]);

  return createPortal(
    <div
      ref={layerRef}
      className={`modal-layer${closing ? " modal-layer-closing" : ""}`}
      onPointerDown={(event) => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (pointerOnBackdrop.current && event.target === event.currentTarget) requestClose();
        pointerOnBackdrop.current = false;
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`modal-panel modal-panel-${size}${expanded ? " modal-panel-expanded" : ""}`}
      >
        <header className="modal-header" style={{position:"relative"}}>
          <span className="modal-handle" aria-hidden="true" />
          <h2 id={titleId} style={{textAlign:"center",width:"100%",paddingInline:44,boxSizing:"border-box"}}>{title}</h2>
          <button ref={closeButtonRef} type="button" disabled={closeDisabled} className="modal-close icon-btn" style={{position:"absolute",right:16,top:"50%",transform:"translateY(-50%)"}} aria-label={t("close")} onClick={requestClose}>
            <CircleX size={22} aria-hidden="true" />
          </button>
        </header>
        <div ref={bodyRef} className="modal-body">{children}</div>
      </section>
    </div>,
    document.body,
  );
};
export default Modal;
