import './feedback.css';

// Grey placeholder blocks shown while a page loads, in the shape of the page
// (number cards on top, panels below) so nothing jumps when the data arrives.
export default function PageSkeleton({ cards = 4, panels = 2 }) {
  return (
    <div className="skeleton-page" aria-busy="true" aria-label="Loading">
      {cards > 0 && (
        <div className="skeleton-row">
          {Array.from({ length: cards }, (_, i) => <div key={i} className="skeleton skeleton-card" />)}
        </div>
      )}
      <div className="skeleton-row">
        {Array.from({ length: panels }, (_, i) => <div key={i} className="skeleton skeleton-panel" />)}
      </div>
    </div>
  );
}

// a few grey lines (for small places like the history drawer)
export function LineSkeleton({ lines = 4 }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton skeleton-line" />)}
    </div>
  );
}
