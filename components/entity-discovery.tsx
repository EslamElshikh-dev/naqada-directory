import Link from 'next/link';

export type DiscoveryLink = { name: string; href: string; context?: string };

export function EntityDiscovery({ id, title, description, links }: {
  id: string;
  title: string;
  description?: string;
  links: DiscoveryLink[];
}) {
  if (!links.length) return null;
  return <section className="page-section entity-discovery" aria-labelledby={id}>
    <div className="section-heading"><div>
      <h2 id={id}>{title}</h2>
      {description ? <p>{description}</p> : null}
    </div></div>
    <ul className="detail-actions">
      {links.map((link) => <li key={link.href}>
        <Link prefetch={false} className="button button--ghost" href={link.href}>
          <span><strong>{link.name}</strong>
            {link.context ? <><br /><span>{link.context}</span></> : null}
          </span>
        </Link>
      </li>)}
    </ul>
  </section>;
}
