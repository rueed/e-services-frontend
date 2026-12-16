// Shared page heading used on every page with the sidebar, so all pages
// match the Administration pages: small uppercase section label, bold
// title, short description, and optional badges/actions on the right.
export default function PageHeader({ section, title, description, children }) {
  return (
    <div className="page-head">
      <div className="page-head-text">
        {section && <p className="page-eyebrow">{section}</p>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {children && <div className="page-head-aside">{children}</div>}
    </div>
  );
}
