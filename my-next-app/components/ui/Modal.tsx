'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

export default function Modal({ title, children, onClose, wide = false }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      style={wide ? { width: 'min(calc(100% - 2rem), 660px)' } : undefined}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="dialog-content">
        <header className="dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button className="action icon quiet close" type="button" onClick={onClose} aria-label="Đóng">×</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
