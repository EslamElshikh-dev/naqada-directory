import '@/app/route-styles/knowledge-people.css';
import { NUMBER_LOCALE } from '@/lib/format-number';
import { absoluteUrl, buildPageMetadata, jsonLdStringify } from '@/lib/site';
import Link from 'next/link';
import { KnowledgeSectionNav } from '@/components/knowledge-section-nav';
import { EntityDiscovery } from '@/components/entity-discovery';
import { hasPublishedKnowledgeSummary, knowledgePeople, primaryKnowledgeContributor, publishedKnowledgePeople } from '@/lib/knowledge';
import styles from '../knowledge.module.css';
import v3Styles from '../knowledge-v3.module.css';

export const metadata = buildPageMetadata({
  title: 'أعلام وشخصيات نقادة | العلماء والشعراء والمشاهير',
  description: 'أعلام وشخصيات نقادة: أسماء العلماء والكتّاب والشعراء وفناني الواو الواردة في المصادر، مع نبذات موثقة وروابط القرى والنجوع وقصص أبناء مركز نقادة.',
  path: '/knowledge/people',
});

export default function KnowledgePeoplePage() {
  const groups = [...new Set(knowledgePeople.map((item) => item.group))].map((group) => ({
    name: group,
    people: knowledgePeople.filter((item) => item.group === group),
  }));
  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'أعلام وشخصيات نقادة',
    url: absoluteUrl('/knowledge/people'),
    inLanguage: 'ar-EG',
    isPartOf: { '@id': absoluteUrl('/') + '#website' },
    about: { '@type': 'Place', name: 'مركز نقادة، محافظة قنا، مصر' },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: knowledgePeople.length,
      itemListElement: knowledgePeople.map((person, index) => ({
        '@type': 'ListItem', position: index + 1, name: person.name,
        url: absoluteUrl(`/knowledge/people/${encodeURIComponent(person.slug)}`),
      })),
    },
  };

  return <main id="main-content" className="page-main">
    <section className={styles.hero}><div className={`shell ${styles.heroGrid}`}>
      <div><span className={styles.eyebrow}>العلماء والكتّاب والشعراء وفن الواو</span><h1>أعلام وشخصيات <em>نقادة</em></h1><p>تعرّف على الأسماء الواردة في مصادر نقادة المحلية، واقرأ النبذات التي استُكملت مراجعتها بمصادرها. تبقى السجلات الأولية متاحة للقراءة إلى أن يكتمل توثيق تفاصيلها.</p></div>
      <aside className={styles.stats}><span><b>{knowledgePeople.length.toLocaleString(NUMBER_LOCALE)}</b><small>سجلًا مرجعيًا</small></span><span><b>{publishedKnowledgePeople.length.toLocaleString(NUMBER_LOCALE)}</b><small>نبذة منشورة بالمصادر</small></span></aside>
    </div></section>
    <div className={`shell ${v3Styles.navWrap}`}><KnowledgeSectionNav current="people" /></div>
    <div className={`shell ${styles.wrap}`}>
      <Link prefetch={false} className={styles.back} href="/knowledge">موسوعة نقادة</Link>
      <section className={styles.attribution}><div className={styles.seal}>أد</div><div><h2>إسناد السجل</h2><p>{primaryKnowledgeContributor.attributionFull}</p></div></section>
      <EntityDiscovery id="people-published-title" title="نبذات منشورة عن أعلام نقادة" links={publishedKnowledgePeople.map(person => ({ name: person.name, href: `/knowledge/people/${encodeURIComponent(person.slug)}/`, context: person.professionTags.join(' · ') }))} />
      <nav className={v3Styles.jumpRail} aria-label="مجموعات الأعلام">{groups.map((group, index) => <a key={group.name} href={`#people-group-${index + 1}`}><span>{group.name}</span><small>{group.people.length.toLocaleString(NUMBER_LOCALE)}</small></a>)}</nav>
      {groups.map((group, index) => <section className={v3Styles.groupSection} id={`people-group-${index + 1}`} key={group.name}>
        <div className={v3Styles.groupHeader}><div><span>مجموعة من السجل المرجعي</span><h2>{group.name}</h2></div><div className={v3Styles.groupCount}>{group.people.length.toLocaleString(NUMBER_LOCALE)} سجلًا</div></div>
        <div className={styles.grid}>{group.people.map((person) => <article className={styles.card} key={person.id}>
          <div className={styles.cardTop}><span className={styles.cardBadge}>{person.group}</span></div>
          <h3>{person.name}</h3>
          {hasPublishedKnowledgeSummary(person) ? <p>{person.summary}</p> : null}
          <div className={styles.tags}>{person.professionTags.map((tag) => <span className={styles.tag} key={tag}>{tag}</span>)}{person.placeTags.map((tag) => <span className={styles.tag} key={tag}>{tag}</span>)}</div>
          <Link prefetch={false} href={`/knowledge/people/${encodeURIComponent(person.slug)}/`}>{hasPublishedKnowledgeSummary(person) ? `اقرأ نبذة ${person.name}` : `سجل ${person.name}`}</Link>
        </article>)}</div>
      </section>)}
      <EntityDiscovery id="people-place-guides-title" title="اكتشف المكان وحكايات أهله" links={[
        { name: 'قرى ونجوع نقادة', href: '/villages/', context: 'معلومات الأماكن والخدمات المنشورة' },
        { name: 'نماذج مشرفة من أهل نقادة', href: '/role-models/', context: 'قصص أشخاص من المركز مع مصادر كل قصة' },
      ]} />
    </div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdStringify(collection) }} />
  </main>;
}

export const revalidate = 3600;
