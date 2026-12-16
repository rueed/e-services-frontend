// Shared page heading used on every page with the sidebar, so all pages
// match the Administration pages: small uppercase section label, title,
// short description. Children (status badges, links) sit on the left,
// right next to the title.
export default function PageHeader({ section, title, description, children }) {
  return (
    <div className="page-head">
      <div className="page-head-text">
        {section && <p className="page-eyebrow">{section}</p>}
        <div className="page-title-row">
          <h1 className="page-title">{title}</h1>
          {children}
        </div>
        {description && <p className="page-desc">{description}</p>}
      </div>
    </div>
  );
}
