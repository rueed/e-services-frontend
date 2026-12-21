import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import '../pages/evaluations/evaluations.css'; // the drawer look comes from the Performance history drawer
import './side-drawer.css';

// A right-side drawer with the same design as the Performance history drawer:
// eyebrow, title, optional subtitle, round close button, then the content.
// Use DrawerCard / DrawerFields / DrawerSection inside for the same card look.
export default function SideDrawer({ eyebrow, title, subtitle, onClose, busy = false, children }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) { event.stopImmediatePropagation(); onClose(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose, busy]);

  // the page behind does not scroll while the drawer is open
  useEffect(() => {
    const html = document.documentElement;
    const previous = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => { [html.style.overflow, document.body.style.overflow] = previous; };
  }, []);

  const target = document.querySelector('.hub-app') || document.body;
  return createPortal(
    <div className="history-overlay" onClick={(event) => { event.stopPropagation(); if (!busy) onClose(); }}>
      <aside className="history-drawer" role="dialog" aria-modal="true" aria-label={title}
        onClick={(event) => event.stopPropagation()}>
        <div className="history-drawer-head">
          <div>
            {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
            <h2>{title}</h2>
            {subtitle && <p className="muted-text">{subtitle}</p>}
          </div>
          <button type="button" className="history-drawer-close" onClick={onClose} disabled={busy} aria-label="Close" autoFocus>
            <X size={20} />
          </button>
        </div>
        {children}
      </aside>
    </div>,
    target,
  );
}

// Small tiles like the history drawer's event counts: [{ value, label }]
export function DrawerStats({ items }) {
  return <div className="history-stats">
    {items.map(({ value, label }) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
  </div>;
}

// A heading between cards, like the history drawer's day titles
export function DrawerSection({ title, children }) {
  return <section className="drawer-section">
    <h3 className="history-day-title">{title}</h3>
    {children}
  </section>;
}

// A white card, like one history event
export function DrawerCard({ children, className = '' }) {
  return <div className={`drawer-card ${className}`.trim()}>{children}</div>;
}

// Label / value rows inside a card: [[label, value], ...]
export function DrawerFields({ fields }) {
  return <dl className="drawer-fields">
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '–'}</dd></div>)}
  </dl>;
}
