import Link from 'next/link';
import { ActionIcon } from './action-icon';
import styles from './entity-discovery.module.css';

export type DiscoveryLink = { name: string; href: string; context?: string };

export function EntityDiscovery({ id, title, description, links }: {
  id: string;
  title: string;
  description?: string;
  links: DiscoveryLink[];
}) {
  if (!links.length) return null;
  return <section className={`page-section entity-discovery ${styles.section}`} aria-labelledby={id}>
    <div className={styles.heading}>
      <h2 id={id}>{title}</h2>
      {description ? <p>{description}</p> : null}
    </div>
    <ul className={styles.grid} data-density={links.length > 8 ? 'compact' : 'comfortable'}>
      {links.map((link) => <li key={link.href}>
        <Link prefetch={false} className={styles.link} href={link.href}>
          <span><strong>{link.name}</strong>
            {link.context ? <small>{link.context}</small> : null}
          </span>
          <ActionIcon name="arrow" />
        </Link>
      </li>)}
    </ul>
  </section>;
}
