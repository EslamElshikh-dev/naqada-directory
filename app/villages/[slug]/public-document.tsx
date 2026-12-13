
import '@/app/route-styles/villages-slug.css';
import { ShareActions } from '@/components/share-actions';
import { NUMBER_LOCALE } from '@/lib/format-number';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { DirectoryExplorer } from '@/components/directory-explorer';
import { BrandMark } from '@/components/brand-mark';
import { EntityDiscovery } from '@/components/entity-discovery';
import { getPublicRoleModels } from '@/lib/article-content';
import { roleModelsForLocality } from '@/lib/local-entity-links';
import { canonicalLocalityName, categories, getCanonicalLocalitySlugAlias, getLocalityBySlug, localities } from '@/lib/data';
import { getPublicBusinessCatalog } from '@/lib/curated-content';
import { publicBusinessHref } from '@/lib/business-links';
import { aliasesForPlace, childrenForPlace, knowledgePeopleForLocality, knowledgePlaceForLocality, primaryKnowledgeContributor, publishedKnowledgePeopleForLocality, sourceById } from '@/lib/knowledge';
import { absoluteUrl, buildPageMetadata, isSafeExternalUrl, jsonLdStringify, siteConfig } from '@/lib/site';
import { getVillageArticle, villageArticleAuthor } from '@/lib/village-articles';
import styles from './article.module.css';
import knowledgeStyles from './reference.module.css';
import pageStyles from './village-hero.module.css';

import { DIRECTORY_PAGE_SIZE, directoryPageMetadata, directoryQuerySuffix, directoryResults, resolveDirectoryState, type DirectorySearchParams } from '@/lib/directory-state';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<DirectorySearchParams> };
export const revalidate = 3600;


export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locality = getLocalityBySlug(slug);
  if (!locality) return {};
  if (locality.name === 'مركز نقادة') return { title: 'قرى مركز نقادة', alternates: { canonical: '/villages/' } };
  const article = getVillageArticle(locality.name);
  const { directoryBusinesses } = await getPublicBusinessCatalog();
  const scoped = directoryBusinesses.filter(item => canonicalLocalityName(item.locality) === locality.name);
  const state = resolveDirectoryState(await searchParams, scoped, { categories, localities, lockedLocality: locality.name });
  const path = `/villages/${locality.slug}`;
  const socialImage = { url: siteConfig.url + '/villages/' + encodeURIComponent(locality.slug) + '/opengraph-image/', alt: locality.name, width: 1200, height: 630, type: 'image/jpeg' };

  if (article) {
    return directoryPageMetadata(buildPageMetadata({
      title: `${state.page > 1 ? `صفحة ${state.page} — ` : ''}${article.seoTitle}`,
      description: article.description,
      path, socialImage,
    }), path, state);
  }

  const description = `الخدمات والأنشطة المنشورة في ${locality.name} ضمن مركز نقادة بمحافظة قنا، مع معلومات الموضع وروابط الوصول.`;
  return directoryPageMetadata(buildPageMetadata({
    title: `${state.page > 1 ? `صفحة ${state.page} — ` : ''}دليل ${locality.name} — مركز نقادة`,
    description,
    path, socialImage,
    robots: scoped.length > 0 ? { index: true, follow: true } : { index: false, follow: true },
  }), path, state);
}

export default async function LocalityPage({ params, searchParams }: Props) {
  const { slug } = await params;
  if (['مركز-نقاده','مركز-نقادة'].includes(decodeURIComponent(slug))) permanentRedirect('/villages/');
  const canonicalAlias = getCanonicalLocalitySlugAlias(slug);
  if (canonicalAlias) permanentRedirect(`/villages/${encodeURIComponent(canonicalAlias)}/${directoryQuerySuffix(await searchParams)}`);
  const locality = getLocalityBySlug(slug);
  if (!locality) notFound();
  const [{ businesses, directoryBusinesses }, publicPeople] = await Promise.all([
    getPublicBusinessCatalog(),
    getPublicRoleModels().catch(() => { console.error('LOCALITY_PUBLIC_PEOPLE_UNAVAILABLE'); return []; }),
  ]);
  const localStories = roleModelsForLocality(publicPeople, locality.name);
  const article = getVillageArticle(locality.name);
  const scoped = businesses.filter((item) => canonicalLocalityName(item.locality) === locality.name);
  const scopedDirectory = directoryBusinesses.filter((item) => canonicalLocalityName(item.locality) === locality.name);
  const categoryCount = new Set(scoped.map((item) => item.category)).size;
  const categoryCounts = new Map<string, number>();
  for (const item of scoped) categoryCounts.set(item.category, (categoryCounts.get(item.category) || 0) + 1);
  const topCategories = [...categoryCounts.entries()]
    .map(([name, count]) => ({ category: categories.find((item) => item.name === name), count }))
    .filter((item): item is { category: NonNullable<typeof item.category>; count: number } => Boolean(item.category))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const relatedPlaces = article
    ? localities.filter((item) => article.relatedLocalities.some((name) => item.name === name || getVillageArticle(item.name)?.locality === name)).slice(0, 6)
    : [];

  const knowledgePlace = knowledgePlaceForLocality(locality.name);
  const knowledgeAliases = knowledgePlace ? aliasesForPlace(knowledgePlace.name).slice(0, 8) : [];
  const knowledgeChildren = knowledgePlace ? childrenForPlace(knowledgePlace.name).slice(0, 8) : [];
  const knowledgePeople = knowledgePeopleForLocality(knowledgePlace?.name || locality.name, 6);
  const localBiographies = publishedKnowledgePeopleForLocality(knowledgePlace?.name || locality.name);
  const knowledgeSource = knowledgePlace ? sourceById(knowledgePlace.sourceId) : null;
  const hasHistoricStats = Boolean(knowledgePlace?.population1897 || knowledgePlace?.houses1897 || knowledgePlace?.population2014);

  const basePath = `/villages/${encodeURIComponent(locality.slug)}/`;
  const state = resolveDirectoryState(await searchParams, scopedDirectory, { categories, localities, lockedLocality: locality.name });
  const results = directoryResults(scopedDirectory, state, localities.map(item => item.name));
  const offset = (state.page - 1) * DIRECTORY_PAGE_SIZE;
  const canonicalUrl = absoluteUrl(basePath);
  const pageUrl = canonicalUrl + (!state.hasFilters && state.page > 1 ? `?page=${state.page}` : '');
  const contributorUrl = absoluteUrl(`/contributors/${primaryKnowledgeContributor.slug}`);
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Place',
      '@id': `${canonicalUrl}#place`,
      name: locality.name,
      containedInPlace: { '@type': 'AdministrativeArea', name: 'مركز نقادة، قنا، مصر' },
      url: canonicalUrl,
    },
    {
      '@type': 'ItemList',
      '@id': `${pageUrl}#results`,
      numberOfItems: results.length,
      itemListElement: results.slice(offset, offset + DIRECTORY_PAGE_SIZE).map((item, index) => ({
        '@type': 'ListItem',
        position: offset + index + 1,
        name: item.name,
        url: absoluteUrl(publicBusinessHref(item)),
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'دليل نقادة', item: absoluteUrl('/') },
        { '@type': 'ListItem', position: 2, name: 'القرى والنجوع', item: absoluteUrl('/villages/') },
        { '@type': 'ListItem', position: 3, name: locality.name, item: pageUrl },
      ],
    },
  ];

  if (article) {
    graph.push(
      {
        '@type': 'BlogPosting',
        '@id': `${canonicalUrl}#article`,
        headline: article.title,
        description: article.description,
        keywords: article.keywords.join(', '),
        inLanguage: 'ar-EG',
        datePublished: article.publishedAt,
        dateModified: article.modifiedAt,
        mainEntityOfPage: canonicalUrl,
        image: siteConfig.socialImage,
        about: { '@id': `${canonicalUrl}#place` },
        author: {
          '@type': 'Person',
          name: villageArticleAuthor.name,
          url: absoluteUrl(villageArticleAuthor.href),
        },
        ...(knowledgePlace ? {
          contributor: {
            '@type': 'Person',
            name: primaryKnowledgeContributor.name,
            url: contributorUrl,
          },
          citation: knowledgeSource?.title || primaryKnowledgeContributor.primaryWork,
        } : {}),
        publisher: {
          '@type': 'Organization',
          name: siteConfig.shortName,
          url: siteConfig.url,
          logo: { '@type': 'ImageObject', url: siteConfig.logoImage },
        },
      },
    );
  }

  if (knowledgePlace) {
    graph.push({
      '@type': 'CreativeWork',
      '@id': `${canonicalUrl}#reference-material`,
      name: `المادة المرجعية عن ${locality.name}`,
      isPartOf: { '@type': 'Book', name: knowledgeSource?.title || primaryKnowledgeContributor.primaryWork, author: { '@type': 'Person', name: primaryKnowledgeContributor.name } },
      contributor: { '@type': 'Person', name: primaryKnowledgeContributor.name, url: contributorUrl },
      about: { '@id': `${canonicalUrl}#place` },
    });
  }

  const structuredData = { '@context': 'https://schema.org', '@graph': graph };

  return (
    <main id="main-content" className="page-main">
      <section className={pageStyles.hero}>
        <div className={`shell ${pageStyles.heroGrid}`}>
          <div>
            <nav className={pageStyles.breadcrumbs}><Link prefetch={false} href="/villages">القرى والنجوع</Link><span>/</span><span>{locality.name}</span></nav>
            <div className={pageStyles.identity}>
              <BrandMark />
              <div><span className={pageStyles.eyebrow}>{article ? 'حكاية محلية من مركز نقادة' : `${locality.type} ضمن نطاق مركز نقادة`}</span><small>{locality.classification}</small></div>
            </div>
            <h1>{article?.title || locality.name}</h1>
            <p>{article?.intro[0] || locality.notes || locality.scope || 'موضع محلي ضمن مركز نقادة بمحافظة قنا.'}</p>
            <div className="detail-actions">
              {article ? <a href="#village-article" className={`button ${pageStyles.lightButton}`}>اقرأ حكاية المكان</a> : <a href="#locality-listings" className={`button ${pageStyles.lightButton}`}>عرض الأنشطة</a>}
              {knowledgePlace ? <a href="#reference-knowledge" className={`button ${pageStyles.outlineButton}`}>المادة المرجعية</a> : null}
              <a href="#locality-listings" className={`button ${pageStyles.outlineButton}`}>الخدمات والأنشطة</a>
            </div>
          </div>
          <aside className={pageStyles.summary}>
            <span>ملخص الموضع</span>
            <div className={pageStyles.metrics}>
              <span><b>{scoped.length.toLocaleString(NUMBER_LOCALE)}</b><small>سجلًا منشورًا</small></span>
              <span><b>{categoryCount.toLocaleString(NUMBER_LOCALE)}</b><small>قسمًا متاحًا</small></span>
              <span><b>{locality.verification || 'مراجع'}</b><small>حالة الإدراج</small></span>
            </div>
            {isSafeExternalUrl(locality.source) && <a href={locality.source || '#'} target="_blank" rel="noreferrer">مصدر الموضع ↗</a>}
          </aside>
        </div>
      </section>

      <section className={`shell page-section ${article ? styles.articleWrap : ''}`}>
        <div className={pageStyles.localitySummary}>
          <div><span>النوع</span><strong>{locality.type}</strong></div>
          <div><span>النطاق الإداري</span><strong>{locality.center || 'مركز نقادة'}</strong></div>
          <div><span>التصنيف</span><strong>{locality.classification || 'موضع محلي'}</strong></div>
        </div>

        {knowledgePlace && (
          <section id="reference-knowledge" className={knowledgeStyles.section}>
            <div className={knowledgeStyles.sectionHeader}><div><span>المادة المرجعية للمكان</span><h2>{locality.name} في موسوعة نقادة</h2></div><Link prefetch={false} href={`/knowledge/places/${knowledgePlace.slug}`}>فتح السجل المرجعي ←</Link></div>
            <div className={knowledgeStyles.attribution}>
              <div className={knowledgeStyles.seal}>أد</div>
              <div><h3>المصدر والمساهم</h3><p>وردت هذه الطبقة المعرفية في {knowledgeSource?.title ? `«${knowledgeSource.title}»` : `«${primaryKnowledgeContributor.primaryWork}»`}، للمؤلف الأستاذ <strong>{primaryKnowledgeContributor.name}</strong> — {primaryKnowledgeContributor.role}. <Link prefetch={false} href={`/contributors/${primaryKnowledgeContributor.slug}`}>عرض ملف المساهم ←</Link></p></div>
            </div>
            <div className={knowledgeStyles.grid}>
              {hasHistoricStats && <article className={knowledgeStyles.card}><span className={knowledgeStyles.cardBadge}>بيانات تاريخية</span><h3>أرقام وردت في المصدر</h3><p>{knowledgePlace.population1897 ? `سكان 1897: ${knowledgePlace.population1897.toLocaleString(NUMBER_LOCALE)}. ` : ''}{knowledgePlace.houses1897 ? `منازل 1897: ${knowledgePlace.houses1897.toLocaleString(NUMBER_LOCALE)}. ` : ''}{knowledgePlace.population2014 ? `سكان 2014: ${knowledgePlace.population2014.toLocaleString(NUMBER_LOCALE)}.` : ''}</p><small style={{ marginTop: 'auto', paddingTop: 14, color: 'var(--text-muted)' }}>هذه أرقام تاريخية من سنواتها وليست إحصاءً حاليًا.</small></article>}
              {knowledgeAliases.length > 0 && <article className={knowledgeStyles.card}><span className={knowledgeStyles.cardBadge}>أسماء وتهجئات</span><h3>أسماء مرتبطة بالموضع</h3><p>{knowledgeAliases.map((item) => item.alias).join('، ')}.</p><Link prefetch={false} href={`/knowledge/places/${knowledgePlace.slug}`}>تفاصيل الأسماء ←</Link></article>}
              {knowledgeChildren.length > 0 && <article className={knowledgeStyles.card}><span className={knowledgeStyles.cardBadge}>تقسيمات مرتبطة</span><h3>مواضع وردت تحت هذا النطاق</h3><p>{knowledgeChildren.map((item) => item.shortName || item.name).join('، ')}.</p><Link prefetch={false} href="/knowledge/places">خريطة الأماكن ←</Link></article>}
              {knowledgePeople.length > 0 && <article className={knowledgeStyles.card}><span className={knowledgeStyles.cardBadge}>أعلام مرتبطة بالمكان</span><h3>{knowledgePeople.length.toLocaleString(NUMBER_LOCALE)} أسماء في العرض المختصر</h3><p>{knowledgePeople.map((item) => item.name).join('، ')}.</p><Link prefetch={false} href="/knowledge/people">أعلام نقادة ←</Link></article>}
              <article className={knowledgeStyles.card}><span className={knowledgeStyles.cardBadge}>حالة المعلومة</span><h3>مؤكد من المصدر</h3><p>يعني أن المعلومة وردت في المادة المرجعية المنسوبة للمؤلف، ولا يعني تلقائيًا أنها تحقق ميداني حديث لعام 2026.</p><Link prefetch={false} href="/knowledge">منهج الموسوعة ←</Link></article>
            </div>
          </section>
        )}

        <EntityDiscovery id="locality-people-title" title={`شخصيات وقصص مرتبطة بـ${locality.name}`} description="نبذات وقصص يُذكر فيها المكان صراحة، مع إتاحة المصادر داخل كل صفحة." links={[
          ...localStories.map(person => ({ name: person.name, href: `/role-models/${person.slug}/`, context: person.shortTitle })),
          ...localBiographies.map(person => ({ name: person.name, href: `/knowledge/people/${encodeURIComponent(person.slug)}/`, context: person.professionTags.join(' · ') })),
        ]} />

        {article && (
          <article id="village-article" className={styles.article}>
            <div className={styles.metaRow}>
              <span>دليل القرية والنجع</span>
              <time dateTime={article.modifiedAt}>آخر تحديث: ٤ سبتمبر ٢٠٢٦</time>
              <span>قراءة محلية موثقة</span>
            </div>

            {article.intro.slice(1).length > 0 && (
              <div className={styles.lead}>
                {article.intro.slice(1).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            )}

            {article.sections.map((section, index) => (
              <section key={section.heading} id={`article-section-${index + 1}`} className={styles.section}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}

            {relatedPlaces.length > 0 && (
              <nav className={styles.related} aria-label={`أماكن مرتبطة بـ ${locality.name}`}>
                <span>اقرأ أيضًا عن أماكن قريبة ومرتبطة</span>
                <div className={styles.relatedLinks}>
                  {relatedPlaces.map((place) => <Link prefetch={false} key={place.slug} href={`/villages/${place.slug}`}>{place.name}</Link>)}
                </div>
              </nav>
            )}

            <div className={styles.directoryBridge}>
              <div>
                <span>من الحكاية إلى الحاجة اليومية</span>
                <strong>تبحث عن خدمة في {locality.name}؟</strong>
                <p>ستجد أسفل المقال الأنشطة المنشورة لهذا الموضع، ويمكنك توسيع البحث لبقية مركز نقادة حسب نوع الخدمة.</p>
              </div>
              <a href="#locality-listings">عرض الخدمات ↓</a>
            </div>

            <section className={styles.faq} aria-labelledby="faq-title">
              <h2 id="faq-title">أسئلة شائعة عن {locality.name}</h2>
              <p>إجابات مباشرة على أكثر الأسئلة التي تساعد في فهم المكان والبحث عنه.</p>
              <div className={styles.faqGrid}>
                {article.faqs.map((item, index) => (
                  <details key={item.question} className={styles.faqItem} open={index === 0}>
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>

            <footer className={styles.authorCard}>
              <div className={styles.authorMark} aria-hidden="true">إش</div>
              <div className={styles.authorCopy}>
                <span>كتب وحرّر هذا المقال</span>
                <strong>{villageArticleAuthor.name}</strong>
                <small>{villageArticleAuthor.role}</small>
                <p>{villageArticleAuthor.bio}</p>
                {knowledgePlace && <p>المادة المرجعية التاريخية والجغرافية الظاهرة في قسم «موسوعة نقادة» بهذه الصفحة بمساهمة الأستاذ <Link prefetch={false} href={`/contributors/${primaryKnowledgeContributor.slug}`}>{primaryKnowledgeContributor.name}</Link>.</p>}
                <Link prefetch={false} href={villageArticleAuthor.href}>عن دليل نقادة والكاتب ←</Link>
              </div>
            </footer>
          </article>
        )}
      </section>

      <section id="locality-listings" className="shell page-section">
        {topCategories.length > 0 && (
          <div className={pageStyles.categories} aria-label={`أشهر أقسام ${locality.name}`}>
            {topCategories.map(({ category, count }) => <Link prefetch={false} key={category.slug} href={count >= 3 ? `/villages/${locality.slug}/${category.slug}` : `/directory/${category.slug}?locality=${encodeURIComponent(locality.name)}`}>{category.shortLabel} <small>{count.toLocaleString(NUMBER_LOCALE)}</small></Link>)}
          </div>
        )}
        {scoped.length ? (
          <DirectoryExplorer key={`${state.q}|${state.category}|${state.sort}|${state.contact}|${state.page}`} basePath={basePath} businesses={scopedDirectory} categories={categories} localities={localities} initialQuery={state.q} initialCategory={state.category} initialLocality={state.locality} initialSort={state.sort} initialContact={state.contact} initialPage={state.page} lockedLocality />
        ) : (
          <div className="empty-state">
            <strong>لم تُنشر أنشطة مؤكدة لهذا الموضع بعد</strong>
            <p>{article ? 'المقال متاح للفهرسة والقراءة، وسيُضاف إليه كتالوج الخدمات فور توفر بيانات منشورة كافية.' : 'الموضع موجود في الهيكل الجغرافي، لكنه غير مفهرس كصفحة نتائج حتى تتوفر له بيانات منشورة كافية.'}</p>
            <Link prefetch={false} href="/directory" className="button button--primary">فتح الدليل الشامل</Link>
          </div>
        )}
      </section>

      <div className="shell page-section"><ShareActions title={locality.name} url={canonicalUrl} scope="content" /></div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdStringify(structuredData) }} />
    </main>
  );
}

export function generateStaticParams() { return localities.filter(item => item.name !== 'مركز نقادة').map(item => ({ slug: item.slug })); }
