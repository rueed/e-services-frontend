import { PanelsTopLeft } from 'lucide-react';
import BrandMark from './BrandMark';
import { INACTIVE_TAB_MESSAGE } from '../auth/activeTab';
import './inactive-tab.css';

export default function InactiveTab({ onResume, storageError = false }) {
  return <main className="inactive-tab">
    <div className="inactive-brand"><BrandMark /> E-Services</div>
    <section aria-labelledby="inactive-title">
      <div className="inactive-icon"><PanelsTopLeft size={34} aria-hidden="true" /></div>
      <h1 id="inactive-title">{storageError ? 'Browser Storage Unavailable' : 'Session Opened in Another Tab'}</h1>
      <p role="status">{storageError
        ? 'Allow browser storage for E-Services and reload this page.'
        : INACTIVE_TAB_MESSAGE}</p>
      <button type="button" onClick={storageError ? () => window.location.reload() : onResume}>
        {storageError ? 'Reload' : 'Use this tab'}
      </button>
    </section>
  </main>;
}
