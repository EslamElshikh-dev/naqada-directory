import { NUMBER_LOCALE } from '@/lib/format-number';
import Link from 'next/link';
import { canonicalLocalityName } from '@/lib/locality-name';
import type { DirectoryItem } from '@/lib/types';
import { cleanPhone, isSafeExternalUrl, localityContext, slugify, verificationLabel, whatsappUrl } from '@/lib/site';
import { BusinessMedia } from './business-media';
import { CategoryVisual } from './category-visual';
import { ActionIcon } from './action-icon';
import { ListingCardActions } from './listing-card-actions';
import { ListingCover } from './listing-cover';
import { publicBusinessHref } from '@/lib/business-links';
import styles from './listing-card.module.css';

export function ListingCard({ listing, compact = false, horizontal = false }: { listing: DirectoryItem; compact?: boolean; horizontal?: boolean }) {
  const phone = cleanPhone(listing.phone);
  const whatsapp = whatsappUrl(listing.phone);
  const locality = canonicalLocalityName(listing.locality);
  const hasMapReference = isSafeExternalUrl(listing.mapsUrl);
  const mapsUrl = hasMapReference ? listing.mapsUrl : null;
  const detailHref = listing.detailHref || publicBusinessHref(listing);
  const categoryHref = `/directory/${slugify(listing.category)}`;
  const localityHref = `/villages/${slugify(locality)}`;
  const similarHref = listing.subcategory
    ? `/directory?q=${encodeURIComponent(listing.subcategory)}&locality=${encodeURIComponent(locality)}`
    : `/directory?category=${encodeURIComponent(listing.category)}&locality=${encodeURIComponent(locality)}`;

  return (
    <article data-ui="listing-card" className={`${styles.card}${compact ? ` ${styles.compact}` : ''}${horizontal ? ` ${styles.horizontal}` : ''}`}>
      <div className={styles.cover}>
        {listing.imageUrl || listing.id.startsWith('owner-') ? <ListingCover src={listing.imageUrl} name={listing.name} category={listing.category} locality={locality} /> :
          <BusinessMedia businessId={listing.id} fallbackCategory={listing.category} businessName={listing.name} subcategory={listing.subcategory} locality={locality} />}
        <Link prefetch={false} className={styles.coverLink} href={detailHref} aria-label={`عرض تفاصيل ${listing.name}`} />
        <Link prefetch={false} className={styles.categoryMark} href={categoryHref} aria-label={`استكشف قسم ${listing.category}`}>
          <CategoryVisual category={listing.category} size="sm" />
        </Link>
        {hasMapReference && <span className={styles.source}><i /> موقع على الخريطة</span>}
      </div>
      <div className={styles.head}>
        <div className={styles.eyebrow}>
          <div><Link prefetch={false} data-ui="card-category" href={categoryHref}>{listing.subcategory || listing.category}</Link><small>{listing.subcategory ? listing.category : `دليل ${locality}`}</small></div>
        </div>
      </div>
      <div className={styles.body}>
        <h3><Link prefetch={false} href={detailHref}>{listing.name}</Link></h3>
        <p className={styles.location}><ActionIcon name="map" /> <span>{listing.address || `${localityContext(locality, '، ')}، قنا`}</span></p>
        <div className={styles.meta}>
          <Link prefetch={false} href={localityHref}>{locality}</Link>
          {typeof listing.rating === 'number' && <span className={styles.rating} title="التقييم لدى مصدر البيانات؛ التفاصيل في صفحة النشاط" aria-label={`التقييم لدى المصدر ${listing.rating} من 5`}>★ {listing.rating.toLocaleString(NUMBER_LOCALE)}{listing.reviews ? ` (${listing.reviews.toLocaleString(NUMBER_LOCALE)})` : ''}</span>}
          <Link prefetch={false} href="/about" title={verificationLabel(listing.verification)}>مصدر البيانات</Link>
        </div>
      </div>
      <div className={styles.actions}><ListingCardActions
        detailHref={detailHref}
        phone={phone}
        whatsapp={whatsapp}
        mapsUrl={mapsUrl}
        localityHref={localityHref}
        similarHref={similarHref}
        locality={locality}
        category={listing.category}
        listingSlug={listing.slug}
        listingName={listing.name}
      /></div>
    </article>
  );
}
