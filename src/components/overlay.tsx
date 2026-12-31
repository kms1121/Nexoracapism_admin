import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';

import { Button, Field } from './ui.tsx';

// Dialogs use the browser's own <dialog>: it traps focus, closes on Escape and gives focus back.
function useDialog(open: boolean): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return ref;
}

/** A panel from the side, for looking at one thing without leaving the list. */
export function Drawer({ open, title, onClose, children, footer, side = 'right' }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; side?: 'left' | 'right' }) {
  const ref = useDialog(open);
  return (
    <dialog ref={ref} className={`sheet ${side}`} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && <>
        <header className="sheet-head"><h2>{title}</h2><Button small kind="quiet" icon={X} aria-label="Close" onClick={onClose} /></header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </>}
    </dialog>
  );
}

export type Ask = {
  title: string;
  text: ReactNode;
  action: string;
  danger?: boolean;
  /** Asks for a written reason, with a few ready-made ones. */
  reason?: { label: string; hint: string; ideas: string[] };
};

/** Asks before anything that changes someone's account, post or money. */
export function Confirm({ ask, busy, onClose, onYes }: { ask: Ask | null; busy?: boolean; onClose: () => void; onYes: (reason: string) => void }) {
  const ref = useDialog(ask !== null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  // The question is rebuilt on every render, so start afresh only when it is a different one.
  useEffect(() => { setReason(''); setTried(false); }, [ask?.title]);
  const short = !!ask?.reason && reason.trim().length < 5;
  return (
    <dialog ref={ref} className="box" aria-label={ask?.title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {ask && (
        <form onSubmit={(e) => { e.preventDefault(); setTried(true); if (!short) onYes(reason.trim()); }}>
          <div className="box-body">
            <h2>{ask.title}</h2>
            <div className="muted">{ask.text}</div>
            {ask.reason && <>
              <Field label={ask.reason.label} hint={ask.reason.hint} error={tried && short ? 'Write a short reason first.' : undefined}>
                {(props) => <textarea className="input" {...props} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}
              </Field>
              <div className="row wrap">{ask.reason.ideas.map((idea) => <Button key={idea} small onClick={() => setReason(idea)}>{idea}</Button>)}</div>
            </>}
          </div>
          <footer className="box-foot">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" kind={ask.danger ? 'danger' : 'primary'} busy={busy}>{ask.action}</Button>
          </footer>
        </form>
      )}
    </dialog>
  );
}

/** A small menu that closes on Escape, on a click outside and when an item is chosen. */
export function Menu({ button, children }: { button: (props: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return <div className="anchor" ref={ref}>{button({ onClick: () => setOpen(!open), 'aria-expanded': open })}{open && <div className="pop">{children(() => setOpen(false))}</div>}</div>;
}

// Toasts ------------------------------------------------------------------------------------------
type Toast = { id: number; text: string; tone: 'good' | 'bad' };
let toasts: Toast[] = [];
let last = 0;
const listeners = new Set<() => void>();
const change = (next: Toast[]) => { toasts = next; listeners.forEach((run) => run()); };

export function toast(text: string, tone: Toast['tone'] = 'good') {
  const id = ++last;
  change([...toasts.slice(-2), { id, text, tone }]);
  setTimeout(() => change(toasts.filter((t) => t.id !== id)), tone === 'bad' ? 7000 : 4000);
}

export function Toasts() {
  const list = useSyncExternalStore((run) => { listeners.add(run); return () => listeners.delete(run); }, () => toasts);
  const ref = useRef<HTMLDivElement>(null);
  // A popover sits above open dialogs. Showing it again moves it to the very top.
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    if (box.matches(':popover-open')) box.hidePopover();
    if (list.length) box.showPopover();
  }, [list]);
  return (
    <div ref={ref} popover="manual" className="toasts" role="status" aria-live="polite">
      {list.map((t) => <div key={t.id} className="toast">{t.tone === 'good' ? <CircleCheck size={18} aria-hidden /> : <CircleAlert size={18} aria-hidden />}{t.text}</div>)}
    </div>
  );
}
