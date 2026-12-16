import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import './feedback.css';

// If a page crashes while drawing, show a friendly message instead of a blank
// white screen. The layout gives it a new key on every page change, so moving
// to another page clears the error.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash-card">
        <span className="crash-icon"><AlertTriangle size={26} /></span>
        <h2>Something went wrong on this page</h2>
        <p>Try again — if it keeps happening, tell the team what you were doing.</p>
        <button type="button" onClick={() => window.location.reload()}>Reload the page</button>
      </div>
    );
  }
}
