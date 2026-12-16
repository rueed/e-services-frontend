import Icon from '../../components/Icon';
import './services-management.css';

export default function AdminList({ title, label, description, icon, count, loading, error, success, retry, action, children }) {
  return <div className="service-page admin-list">
    <div className="log-heading">
      <div><p>ADMINISTRATION</p><h1>{title}</h1><span>{description}</span></div>
    </div>
    {success && <p className="admin-success" role="status">{success}</p>}
    <section className="service-card admin-panel" aria-busy={loading} aria-label={label}>
      <header>
        <Icon name={icon} size={30} />
        <div><h2>{label}</h2>
          {!loading && !error && <p>{count} total</p>}
        </div>
        {action}
      </header>
      {error ? <div className="admin-error" role="alert">{error} <button className="btn btn-secondary" onClick={retry}>Try again</button></div> : children}
    </section>
  </div>;
}
