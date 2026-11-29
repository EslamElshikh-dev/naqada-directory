import Link from 'next/link';
import styles from './entity-discovery.module.css';

export type DiscoveryLink = { name: string; href: string; context?: string };

export function EntityDiscovery({ id, title, description, links }: {
  id: string;
  title: string;
  description?: string;
  links: DiscoveryLink[];
}) {
  if (!links.length) return null;
  return <section className={styles.section} aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    {description ? <p>{description}</p> : null}
    <ul className={styles.links}>
      {links.map((link) => <li key={link.href}>
        <Link prefetch={false} href={link.href}>
          <strong>{link.name}</strong>
          {link.context ? <span>{link.context}</span> : null}
        </Link>
      </li>)}
    </ul>
  </section>;
}
