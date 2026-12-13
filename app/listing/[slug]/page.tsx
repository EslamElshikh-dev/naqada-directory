import { getPublicBusinessCatalog } from '@/lib/curated-content';
import '@/app/route-styles/listing-slug.css';
import { directoryAggregateRating, fullTimeHours, verifiedMapCoordinates } from '@/lib/business-schema';
import { getListingRatingSummary } from '@/lib/listing-rating-summary';
import { NUMBER_LOCALE } from '@/lib/format-number';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { BusinessMedia } from '@/components/business-media';
import { ListingCard } from '@/components/listing-card';
import { ListingPrimaryActions } from '@/components/listing-primary-actions';
import { ListingRating } from '@/components/listing-rating';
import { ShareActions } from '@/components/share-actions';
import { getBusinessMedia } from '@/lib/business-media';
import { canonicalLocalityName, getCanonicalBusinessSlugAlias, relatedBusinesses } from '@/lib/data';
import { getEffectiveBusiness } from '@/lib/curated-content';
import { hasListingMap } from '@/lib/activity-map';
import { absoluteUrl, buildPageMetadata, businessSummary, cleanPhone, formatDate, isSafeExternalUrl, jsonLdStringify, localityContext, schemaTypeForBusiness, siteConfig, slugify, truncateMetaDescription, verificationLabel, whatsappUrl } from '@/lib/site';
import styles from './listing-detail.module.css';

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 3600;

function resolveSeoKeywordSearch(keyword: string) {
  const isNurseryKeyword = /حضان|أطفال|رياض/.test(keyword);
  const isLocal = isNurseryKeyword && keyword.includes('الخطارة');

  if (!isNurseryKeyword) return { searchTerm: keyword, isLocal: false };

  const searchTerm = keyword === 'حضانة' || keyword.includes('نقادة') || isLocal
    ? 'حضانة'
    : keyword.includes('أطفال') || keyword.includes('رياض') ? 'أطفال' : keyword;

  return { searchTerm, isLocal };
}


export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getEffectiveBusiness(slug);
  if (!listing) return { title: { absolute: 'الصفحة غير موجودة | دليل نقادة' }, robots: { index: false, follow: true }, alternates: { canonical: null } };
  const locality = canonicalLocalityName(listing.locality);
  const description = truncateMetaDescription(listing.description || businessSummary({ ...listing, locality }));
  return buildPageMetadata({
    title: `${listing.name} في ${locality}`,
    description,
    path: `/listing/${listing.slug}`,
    socialImage: { url: absoluteUrl('/listing/' + encodeURIComponent(listing.slug)) + 'opengraph-image/', alt: listing.name, width: 1200, height: 630, type: 'image/jpeg' },
  });
}

export default async function ListingPage({ params }: Props) {
  const { slug } = await params;
  const canonicalAlias = getCanonicalBusinessSlugAlias(slug);
  if (canonicalAlias) permanentRedirect(`/listing/${encodeURIComponent(canonicalAlias)}/`);
  const listing = await getEffectiveBusiness(slug);
  if (!listing) notFound();
  if (listing.id.startsWith('owner:')) permanentRedirect(`/activity/${listing.id.slice(6)}/`);
  const ratingSummary = await getListingRatingSummary(listing.slug);
  const media = getBusinessMedia(listing.id);
  const ownerPhotoPaths = listing.ownerPhotoPaths || [];
  const locality = canonicalLocalityName(listing.locality);
  const parentLocality = listing.parentLocality || (listing.locality?.includes('/') ? listing.locality.split('/').slice(1).join('/').trim() : null);
  const phone = cleanPhone(listing.phone);
  const whatsapp = whatsappUrl(listing.phone);
  const safeMapsUrl = hasListingMap(listing.mapsUrl) ? listing.mapsUrl : null;
  const safeRecordSourceUrl = isSafeExternalUrl(listing.sourceUrl || null) ? listing.sourceUrl : null;
  const recordReferences = listing.sourceReferences?.filter((source) => isSafeExternalUrl(source.url)) || [];
  const safeMediaSourceUrl = media && isSafeExternalUrl(media.sourceUrl) ? media.sourceUrl : null;
  const related = relatedBusinesses(listing);
  const canonicalUrl = absoluteUrl(`/listing/${encodeURIComponent(listing.slug)}`);
  const categoryUrl = absoluteUrl(`/directory/${encodeURIComponent(slugify(listing.category))}`);
  const correctionUrl = `/contribute?type=correction&name=${encodeURIComponent(listing.name)}&category=${encodeURIComponent(listing.category)}&locality=${encodeURIComponent(locality)}&listing=${encodeURIComponent(listing.slug)}`;
  const summary = listing.description || businessSummary({ ...listing, locality });
  const completenessSignals = [
    { label: 'عنوان تفصيلي', available: Boolean(listing.address) },
    { label: 'رقم هاتف', available: Boolean(phone) },
    { label: 'ساعات عمل', available: Boolean(listing.hours) },
    { label: 'رابط خريطة', available: Boolean(safeMapsUrl) },
    { label: 'صورة للنشاط', available: Boolean(media || ownerPhotoPaths.length) },
  ];
  const availableSignals = completenessSignals.filter((item) => item.available).length;
  const completenessPercent = Math.round((availableSignals / completenessSignals.length) * 100);
  const missingLabels = completenessSignals.filter((item) => !item.available).map((item) => item.label);
  const faqItems = [
    {
      question: `ما موقع ${listing.name}؟`,
      answer: listing.address
        ? `العنوان المنشور في دليل نقادة هو: ${listing.address}.`
        : `الموضع المنشور هو ${localityContext(locality, '، ')}، محافظة قنا، ولا يتوفر عنوان تفصيلي منشور حتى الآن.`,
    },
    {
      question: `هل يوجد رقم هاتف لـ ${listing.name}؟`,
      answer: phone
        ? `نعم، رقم الهاتف المنشور في السجل هو ${listing.phone}.`
        : 'لا يوجد رقم هاتف منشور في السجل الحالي. يمكن إرسال تصحيح موثق إذا توفر رقم عام للنشاط أو الجهة.',
    },
    {
      question: `ما مواعيد عمل ${listing.name}؟`,
      answer: listing.hours
        ? `ساعات العمل المنشورة هي: ${listing.hours}. يُفضّل التأكد من الموعد قبل الزيارة لأن المواعيد قد تتغير.`
        : 'لا توجد ساعات عمل منشورة في السجل الحالي. يُفضّل التحقق مباشرة قبل الزيارة إذا توفرت وسيلة اتصال.',
    },
    {
      question: `هل يتوفر موقع ${listing.name} على الخريطة؟`,
      answer: safeMapsUrl
        ? 'نعم، يتوفر رابط خريطة مرتبط بالسجل ويمكن فتحه من زر الخريطة في الصفحة.'
        : 'لا يوجد رابط خريطة منشور في السجل الحالي، لذلك يعرض الدليل العنوان النصي المتاح فقط.',
    },
  ];
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': schemaTypeForBusiness(listing),
        '@id': `${canonicalUrl}#entity`,
        name: listing.name,
        url: canonicalUrl,
        image: (media ? new URL(media.imageUrl, siteConfig.url).href : undefined) || (ownerPhotoPaths[0] ? `${siteConfig.url}/api/directory/photo?path=${encodeURIComponent(ownerPhotoPaths[0])}` : undefined),
        telephone: phone || undefined,
        openingHoursSpecification: fullTimeHours(listing.hours),
        geo: listing.latitude !== undefined && listing.longitude !== undefined ? { '@type': 'GeoCoordinates', latitude: listing.latitude, longitude: listing.longitude } : verifiedMapCoordinates(listing.mapsUrl),
        aggregateRating: directoryAggregateRating(ratingSummary),
        address: {
          '@type': 'PostalAddress',
          streetAddress: listing.address || undefined,
          addressLocality: locality,
          addressRegion: 'قنا',
          addressCountry: 'EG',
        },
        hasMap: safeMapsUrl || undefined,
        description: listing.description || (listing.subcategory ? `${listing.subcategory} ضمن ${listing.category} في ${localityContext(locality)}.` : `${listing.category} في ${localityContext(locality)}.`),
        mainEntityOfPage: canonicalUrl,
        areaServed: { '@type': 'AdministrativeArea', name: `${localityContext(locality, '، ')}، محافظة قنا` },
        dateModified: listing.checked || undefined,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'دليل نقادة', item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: listing.category, item: categoryUrl },
          { '@type': 'ListItem', position: 3, name: listing.name, item: canonicalUrl },
        ],
      },
    ],
  };
  return (
    <main id="main-content" className={`page-main ${styles.page}`}>
      <section className={styles.hero}>
        <div className={`shell ${styles.heroGrid}`}>
          <div>
            <nav className={styles.breadcrumbs} aria-label="مسار التنقل"><Link prefetch={false} href="/directory">الدليل</Link><span>/</span><Link prefetch={false} href={`/directory/${slugify(listing.category)}`}>{listing.category}</Link><span>/</span><span>{listing.name}</span></nav>
            <div className={styles.badges}><span>{listing.subcategory || listing.category}</span><Link prefetch={false} href={`/villages/${slugify(locality)}`}>{locality}</Link></div>
            <h1>{listing.name}</h1>
            <p>{listing.address || `${localityContext(locality, '، ')}، محافظة قنا`}</p>
            <ListingPrimaryActions phone={phone} whatsapp={whatsapp} mapsUrl={safeMapsUrl} locality={locality} category={listing.category} listingSlug={listing.slug} />
          </div>
          <aside className={styles.summary}>
            {ownerPhotoPaths[0] ? <div className={styles.ownerMedia}><Image src={`/api/directory/photo?path=${encodeURIComponent(ownerPhotoPaths[0])}`} alt={`صورة ${listing.name}`} fill sizes="(max-width: 800px) 95vw, 440px" /></div> : <BusinessMedia businessId={listing.id} variant="detail" fallbackCategory={listing.category} businessName={listing.name} subcategory={listing.subcategory} locality={locality} />}
            <span>ملخص التحقق</span><strong>{verificationLabel(listing.verification)}</strong><p>آخر مراجعة: {formatDate(listing.checked)}</p>
          </aside>
        </div>
      </section>

      <section className={`shell ${styles.layout}`}>
        <article className={styles.card}>
          <div className={styles.cardHeading}><span className={styles.eyebrow}>تفاصيل المكان</span><h2>المعلومات المتاحة</h2></div>
          <div className="detail-actions"><Link prefetch={false} className="button button--ghost" href={'/claim/' + encodeURIComponent(listing.slug) + '/'}>ده نشاطك؟</Link>
            {!phone && <Link prefetch={false} className="button button--ghost" href={correctionUrl + '&details=' + encodeURIComponent('رقم الهاتف المقترح: ')}>تعرف رقمه؟</Link>}
            {!safeMapsUrl && <Link prefetch={false} className="button button--ghost" href={correctionUrl + '&details=' + encodeURIComponent('رابط المكان على خرائط Google: ')}>اقترح موقعه على الخريطة</Link>}
          </div>
          <div className={styles.grid}>
            <div><span>التصنيف</span><strong>{listing.category}</strong></div>
            <div><span>نوع الخدمة</span><strong>{listing.subcategory || 'خدمة محلية'}</strong></div>
            <div><span>الموضع</span><strong>{locality}{parentLocality ? ` — ${parentLocality}` : ''}</strong></div>
            <div><span>العنوان</span><strong>{listing.address || 'لا يتوفر عنوان تفصيلي'}</strong></div>
            <div><span>الهاتف</span><strong dir="ltr">{listing.phone || 'غير منشور'}</strong></div>
            <div><span>ساعات العمل</span><strong>{listing.hours || 'غير متاحة'}</strong></div>
            <div><span>التقييم لدى المصدر</span><strong>{typeof listing.rating === 'number' ? `${listing.rating.toLocaleString(NUMBER_LOCALE)} من 5${listing.reviews ? ` · ${listing.reviews.toLocaleString(NUMBER_LOCALE)} مراجعة` : ''}` : 'غير متاح'}</strong></div>
            <div><span>آخر مراجعة للبيانات</span><strong>{formatDate(listing.checked)}</strong></div>
          </div>
          <section className={styles.description} aria-labelledby="listing-description-title">
            <span className={styles.eyebrow}>عن النشاط</span>
            <h2 id="listing-description-title">{listing.name}</h2>
            <p>{summary}</p>
          </section>
          {ownerPhotoPaths.length > 1 ? <section className={styles.ownerGallery} aria-label={`صور ${listing.name}`}>{ownerPhotoPaths.slice(1).map((path, index) => <div key={path}><Image src={`/api/directory/photo?path=${encodeURIComponent(path)}`} alt={`صورة ${index + 2} للنشاط ${listing.name}`} fill sizes="(max-width: 650px) 48vw, 260px" /></div>)}</section> : null}

          <section className={styles.trustSection} aria-labelledby="listing-completeness-title">
            <div className={styles.trustHeading}>
              <div>
                <span className={styles.eyebrow}>شفافية السجل</span>
                <h2 id="listing-completeness-title">اكتمال البيانات المنشورة</h2>
              </div>
              <div className={styles.score}><strong>{completenessPercent.toLocaleString(NUMBER_LOCALE)}٪</strong><span>{availableSignals.toLocaleString(NUMBER_LOCALE)} من {completenessSignals.length.toLocaleString(NUMBER_LOCALE)} عناصر أساسية</span></div>
            </div>
            <div className={styles.completenessBar} role="progressbar" aria-label="نسبة اكتمال البيانات المنشورة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completenessPercent}>
              <span style={{ width: `${completenessPercent}%` }} />
            </div>
            <div className={styles.signalGrid}>
              {completenessSignals.map((item) => <div key={item.label} className={`${styles.signal} ${item.available ? styles.signalAvailable : ''}`}><i aria-hidden="true" /><span>{item.label}</span></div>)}
            </div>
            <p className={styles.missingNote}>{missingLabels.length ? `غير منشور حتى الآن: ${missingLabels.join('، ')}. لا يضيف الدليل بيانات غير مؤكدة فقط لرفع نسبة الاكتمال.` : 'العناصر الأساسية الخمسة متاحة في السجل الحالي، مع بقاء ضرورة التحقق من أي تغيّر قبل الزيارة.'}</p>
          </section>

          <div className={styles.source}><span>مصدر الوصول</span><strong>{listing.placeId ? 'سجل مرتبط بمعرّف مكان على خرائط Google' : 'سجل محلي منشور'}</strong><p>{listing.notes || 'تم تنظيم البيانات من المصدر المتاح، وقد تتغير أوقات العمل أو وسائل الاتصال.'}</p><div className={styles.sourceLinks}>{safeMapsUrl && <a href={safeMapsUrl} target="_blank" rel="noreferrer">مراجعة المصدر على الخريطة ↗</a>}{recordReferences.length ? recordReferences.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.label} ↗</a>) : safeRecordSourceUrl && <a href={safeRecordSourceUrl} target="_blank" rel="noopener noreferrer">المصدر المنشور للبيانات ↗</a>}{safeMediaSourceUrl && <a href={safeMediaSourceUrl} target="_blank" rel="noreferrer">مصدر الصورة: {media?.sourceName} ↗</a>}</div></div>

          <section className={styles.faqSection} aria-labelledby="listing-faq-title">
            <span className={styles.eyebrow}>أسئلة مباشرة</span>
            <h2 id="listing-faq-title">أسئلة شائعة عن {listing.name}</h2>
            <p className={styles.faqIntro}>الإجابات التالية مبنية على البيانات المنشورة في السجل نفسه، وتوضح بوضوح ما هو متاح وما هو غير منشور.</p>
            <div className={styles.faqList}>
              {faqItems.map((item, index) => <details key={item.question} className={styles.faqItem} open={index === 0}><summary>{item.question}</summary><p>{item.answer}</p></details>)}
            </div>
          </section>

          <ListingRating listingSlug={listing.slug} listingName={listing.name} />
          <ShareActions title={listing.name} locality={locality} listingSlug={listing.slug} />
          <div className={styles.update} id="update-data"><div><span>هل وجدت معلومة تحتاج تصحيحًا؟</span><p>أرسل طلبًا منظمًا مع مصدر عام داعم لتسريع المراجعة.</p></div><Link prefetch={false} href={correctionUrl} className="button button--ghost">تصحيح البيانات</Link></div>
        </article>
        <aside className={styles.aside}>
          <span className={styles.eyebrow}>وصول سريع</span><h2>خدمات مرتبطة</h2>
          <div className={styles.asideLinks}><Link prefetch={false} href={`/directory/${slugify(listing.category)}`}>كل {listing.category}</Link><Link prefetch={false} href={`/villages/${slugify(locality)}`}>دليل {locality}</Link><Link prefetch={false} href="/updates">آخر تحديثات الدليل</Link><Link prefetch={false} href="/contribute">أضف نشاطًا أو صحح بيانات</Link><Link prefetch={false} href="/directory">البحث في كل الدليل</Link></div>
          <p className={styles.asideNote}>الدليل معلوماتي مستقل. تحقّق من السعر والمواعيد وتوفر الخدمة مباشرة مع مقدمها.</p>
        </aside>
      </section>

      {related.length > 0 && <section className={styles.relatedSection}><div className="shell"><div className="section-heading"><div><span className={styles.eyebrow}>قد يفيدك أيضًا</span><h2>خدمات وأنشطة من المجال نفسه</h2></div></div><div className="listing-grid">{related.map((item) => <ListingCard key={item.id} listing={item} compact />)}</div></div></section>}
      {listing.seoKeywords?.length ? <section className={styles.keywords} aria-labelledby="listing-keywords-title"><div className="shell">
        <span className={styles.eyebrow}>استكشف خدمات مشابهة</span>
        <h2 id="listing-keywords-title">كلمات مرتبطة بالنشاط</h2>
        <div className={styles.keywordLinks}>
          {listing.seoKeywords.map((keyword) => {
            const { searchTerm, isLocal } = resolveSeoKeywordSearch(keyword);
            const href = `/directory?q=${encodeURIComponent(searchTerm)}${isLocal ? `&locality=${encodeURIComponent(locality)}` : ''}`;
            return <Link prefetch={false} key={keyword} href={href}>{keyword}<span aria-hidden="true">←</span></Link>;
          })}
        </div>
      </div></section> : null}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdStringify(structuredData) }} />
    </main>
  );
}

export async function generateStaticParams() { const { businesses } = await getPublicBusinessCatalog(); return businesses.filter(item => !item.id.startsWith('owner:')).map(item => ({ slug: item.slug })); }
