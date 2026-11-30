'use client';
import { NUMBER_LOCALE } from '@/lib/format-number';


import Link from 'next/link';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Category, DirectoryItem, LocalityPage } from '@/lib/types';
import { DIRECTORY_PAGE_SIZE, filterDirectoryMatches, type DirectorySort } from '@/lib/directory-state';
import { normalizeSearchFields, prepareSearchQuery, scoreNormalizedSearchFields } from '@/lib/search-ranking';
import { trackEvent } from '@/lib/analytics-client';
import { trackCompletedSearch } from '@/lib/search-tracking';
import { jobSearchIntent } from '@/lib/job-search';
import { isFamilySearchQuery, searchFamilyPages, type FamilySearchPage } from '@/lib/family-search';
import { ListingCard } from './listing-card';
import styles from './directory-explorer.module.css';

type SortMode = DirectorySort;

type FacetItem = {
  name: string;
  count: number;
};
const noFamilyPages: FamilySearchPage[] = [];

export function DirectoryExplorer({
  businesses,
  basePath,
  familyPages = noFamilyPages,
  categories: sourceCategories,
  localities: sourceLocalities,
  initialQuery = '',
  initialCategory = '',
  initialLocality = '',
  initialSort = 'recommended',
  initialPage = 1,
  lockedCategory = false,
  lockedLocality = false,
}: {
  businesses: DirectoryItem[];
  basePath: string;
  familyPages?: FamilySearchPage[];
  categories: Category[];
  localities: LocalityPage[];
  initialQuery?: string;
  initialCategory?: string;
  initialLocality?: string;
  initialSort?: SortMode;
  initialPage?: number;
  lockedCategory?: boolean;
  lockedLocality?: boolean;
}) {
  const categories = useMemo(() => sourceCategories.map(item => ({ ...item, count: businesses.filter(business => business.category === item.name).length })), [businesses, sourceCategories]);
  const localities = useMemo(() => sourceLocalities.map(item => ({ ...item, businessCount: businesses.filter(business => business.locality === item.name).length })), [businesses, sourceLocalities]);
  const routePath = `${basePath.replace(/\/+$/, '')}/`;
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [locality, setLocality] = useState(initialLocality);
  const [sort, setSort] = useState<SortMode>(initialSort);
  const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');
  const [page, setPage] = useState(initialPage);
  const [hydratedFromUrl, setHydratedFromUrl] = useState(false);
  const initialSearchTracked = useRef(false);
  const deferredQuery = useDeferredValue(query);
  const jobResult = jobSearchIntent(deferredQuery);
  const familyResults = useMemo(() => !category && !locality ? searchFamilyPages(deferredQuery, familyPages) : [], [category, deferredQuery, familyPages, locality]);
  const pageSize = DIRECTORY_PAGE_SIZE;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setQuery(initialQuery);
      setCategory(initialCategory);
      setLocality(initialLocality);
      setSort(initialSort);
      setPage(initialPage);
      setHydratedFromUrl(true);
    });

    return () => {
      cancelled = true;
    };
  }, [initialCategory, initialLocality, initialPage, initialQuery, initialSort, lockedCategory, lockedLocality]);

  const indexedBusinesses = useMemo(() => businesses.map((item) => ({
    item,
    normalized: normalizeSearchFields({
      title: item.name,
      category: item.category,
      subcategory: item.subcategory,
      locality: item.locality,
      address: item.address,
      auxiliary: [item.normalizedName, item.parentLocality].filter(Boolean).join(' '),
    }),
  })), [businesses]);

  const rankedQueryMatches = useMemo(() => {
    if (isFamilySearchQuery(deferredQuery) || jobSearchIntent(deferredQuery)) return [];
    const intent = prepareSearchQuery(deferredQuery, localities.map((item) => item.name));
    const { normalizedQuery, tokens } = intent;
    return indexedBusinesses
      .map(({ item, normalized }) => ({
        item,
        rank: tokens.length ? scoreNormalizedSearchFields(normalized, normalizedQuery, tokens, intent) : 0,
      }))
      .filter(({ rank }) => rank >= 0);
  }, [deferredQuery, indexedBusinesses, localities]);

  const filtered = useMemo(() => filterDirectoryMatches(rankedQueryMatches, {
    q: deferredQuery, category, locality, sort,
  }), [category, deferredQuery, locality, rankedQueryMatches, sort]);

  const facets = useMemo(() => {
    if (!deferredQuery.trim()) return { categories: [] as FacetItem[], localities: [] as FacetItem[] };

    const categoryCounts = new Map<string, number>();
    const localityCounts = new Map<string, number>();

    for (const { item } of rankedQueryMatches) {
      if (item.category) categoryCounts.set(item.category, (categoryCounts.get(item.category) || 0) + 1);
      const place = item.locality || 'مركز نقادة';
      localityCounts.set(place, (localityCounts.get(place) || 0) + 1);
    }

    const toTopFacets = (counts: Map<string, number>) => Array.from(counts, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar'))
      .slice(0, 5);

    return {
      categories: toTopFacets(categoryCounts),
      localities: toTopFacets(localityCounts),
    };
  }, [deferredQuery, rankedQueryMatches]);

  const categoryLabels = useMemo(() => new Map(categories.map((item) => [item.name, item.shortLabel])), [categories]);
  const resultCount = filtered.length + familyResults.length + (jobResult ? 1 : 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const trimmedQuery = query.trim();
  const hasActiveFilters = Boolean(trimmedQuery || category || locality);
  const filterConflict = Boolean(deferredQuery.trim()) && filtered.length === 0 && rankedQueryMatches.length > 0 && Boolean(category || locality);

  useEffect(() => {
    if (!hydratedFromUrl) return;
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (category && !lockedCategory) params.set('category', category);
    if (locality && !lockedLocality) params.set('locality', locality);
    if (sort !== 'recommended') params.set('sort', sort);
    if (currentPage > 1) params.set('page', String(currentPage));
    const suffix = params.toString();
    window.history.replaceState(null, '', `${routePath}${suffix ? `?${suffix}` : ''}`);
  }, [category, currentPage, hydratedFromUrl, locality, lockedCategory, lockedLocality, query, routePath, sort]);

  useEffect(() => {
    if (!hydratedFromUrl || initialSearchTracked.current || deferredQuery !== query) return;
    initialSearchTracked.current = true;
    if (query.trim().length >= 2) {
      trackCompletedSearch({ query, results: resultCount, category, locality });
    }
  }, [category, deferredQuery, hydratedFromUrl, locality, query, resultCount]);

  function recordSearch(nextCategory = category, nextLocality = locality) {
    if (query.trim().length < 2) return;
    // A submit can precede the deferred render. Count the submitted text and filters.
    const intent = prepareSearchQuery(query, localities.map((item) => item.name));
    const count = jobSearchIntent(query) ? 1 : isFamilySearchQuery(query) ? 0 : indexedBusinesses.filter(({ item, normalized }) =>
      (!nextCategory || item.category === nextCategory)
      && (!nextLocality || (item.locality || 'مركز نقادة') === nextLocality)
      && scoreNormalizedSearchFields(normalized, intent.normalizedQuery, intent.tokens, intent) >= 0).length;
    const families = !nextCategory && !nextLocality ? searchFamilyPages(query, familyPages).length : 0;
    trackCompletedSearch({ query, results: count + families, category: nextCategory, locality: nextLocality });
  }

  function reset() {
    setQuery('');
    if (!lockedCategory) setCategory('');
    if (!lockedLocality) setLocality('');
    setSort('recommended');
    setPage(1);
  }

  function clearResultFilters() {
    if (!lockedCategory) setCategory('');
    if (!lockedLocality) setLocality('');
    setPage(1);
  }

  const missingHref = `/contribute?type=missing${query ? `&q=${encodeURIComponent(query)}` : ''}`;

  function paginationHref(targetPage: number) {
    const params = new URLSearchParams();
    if (trimmedQuery) params.set('q', trimmedQuery);
    if (category && !lockedCategory) params.set('category', category);
    if (locality && !lockedLocality) params.set('locality', locality);
    if (sort !== 'recommended') params.set('sort', sort);
    if (targetPage > 1) params.set('page', String(targetPage));
    const suffix = params.toString();
    return `${routePath}${suffix ? `?${suffix}` : ''}`;
  }

  function preparePageNavigation() {
    window.requestAnimationFrame(() => document.querySelector('.results-bar')?.scrollIntoView({ behavior: 'smooth' }));
  }

  return (
    <div className={styles.explorer} data-view={viewMode}>
      <div className={styles.tools}>
        <form data-ui="directory-search" className={styles.searchField} role="search" onSubmit={(event) => { event.preventDefault(); recordSearch(); }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <label className="sr-only" htmlFor="directory-search-input">ابحث داخل الدليل</label>
          <input id="directory-search-input" value={query} onChange={(event) => { setQuery(event.target.value.slice(0, 100)); setPage(1); }} type="search" placeholder="ابحث باسم نشاط أو خدمة أو عنوان…" autoComplete="off" enterKeyHint="search" />
          <button className={styles.searchSubmit} type="submit">ابحث</button>
        </form>
        {!lockedLocality && <label className={styles.selectField}><span>المكان</span><select value={locality} onChange={(event) => { setLocality(event.target.value); setPage(1); recordSearch(category, event.target.value); }}><option value="">كل المناطق</option>{localities.filter((item) => item.businessCount > 0).map((item) => <option key={item.slug} value={item.name}>{item.name} ({item.businessCount.toLocaleString(NUMBER_LOCALE)})</option>)}</select></label>}
        {!lockedCategory && <label className={styles.selectField}><span>القسم</span><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); recordSearch(event.target.value, locality); }}><option value="">كل الأقسام</option>{categories.map((item) => <option key={item.slug} value={item.name}>{item.shortLabel} ({item.count.toLocaleString(NUMBER_LOCALE)})</option>)}</select></label>}
        <label className={styles.selectField}><span>الترتيب</span><select value={sort} onChange={(event) => { setSort(event.target.value as SortMode); setPage(1); }}><option value="recommended">الأكثر صلة</option><option value="rating">الأعلى تقييمًا</option><option value="name">الاسم أبجديًا</option></select></label>
      </div>

      <div className={styles.pills} aria-label="التصنيفات">
        {!lockedCategory && <button className={!category ? styles.active : ''} aria-pressed={!category} onClick={() => { setCategory(''); setPage(1); recordSearch('', locality); }} type="button">كل الأقسام</button>}
        {categories.filter(item => !lockedCategory || item.name === initialCategory).slice(0, 12).map((item) => <button key={item.slug} className={category === item.name ? styles.active : ''} aria-pressed={category === item.name} onClick={() => { setCategory(item.name); setPage(1); recordSearch(item.name, locality); }} type="button">{item.shortLabel} <small>{item.count.toLocaleString(NUMBER_LOCALE)}</small></button>)}
      </div>

      {hydratedFromUrl && hasActiveFilters ? (
        <section className={styles.context} aria-label="ملخص البحث">
          <div className={styles.contextHead}>
            <div className={styles.contextCopy}>
              <span>{trimmedQuery ? 'نتائج البحث عن' : 'نتائج مفلترة'}</span>
              <strong>{trimmedQuery ? `«${trimmedQuery}»` : [categoryLabels.get(category) || category, locality].filter(Boolean).join(' · ')}</strong>
              <small>{category ? `القسم: ${categoryLabels.get(category) || category}` : 'كل الأقسام'} · {locality ? `المكان: ${locality}` : 'كل المناطق'} · الترتيب: {sort === 'recommended' ? 'الأكثر صلة' : sort === 'rating' ? 'الأعلى تقييمًا' : 'أبجديًا'}</small>
            </div>
            <span className={styles.count}><b>{resultCount.toLocaleString(NUMBER_LOCALE)}</b><small>نتيجة</small></span>
          </div>

          {trimmedQuery && (facets.categories.length > 1 || facets.localities.length > 1) ? (
            <div className={styles.facets}>
              {!lockedCategory && facets.categories.length > 1 ? (
                <div className={styles.facetGroup}>
                  <span>ضيّق حسب نوع الخدمة</span>
                  <div className={styles.facetList}>
                    {facets.categories.map((item) => <button key={item.name} type="button" data-active={category === item.name} aria-pressed={category === item.name} onClick={() => { setCategory(category === item.name ? '' : item.name); setPage(1); recordSearch(category === item.name ? '' : item.name, locality); }}>{categoryLabels.get(item.name) || item.name}<small>{item.count.toLocaleString(NUMBER_LOCALE)}</small></button>)}
                  </div>
                </div>
              ) : null}
              {!lockedLocality && facets.localities.length > 1 ? (
                <div className={styles.facetGroup}>
                  <span>ضيّق حسب المكان</span>
                  <div className={styles.facetList}>
                    {facets.localities.map((item) => <button key={item.name} type="button" data-active={locality === item.name} aria-pressed={locality === item.name} onClick={() => { setLocality(locality === item.name ? '' : item.name); setPage(1); recordSearch(category, locality === item.name ? '' : item.name); }}>{item.name}<small>{item.count.toLocaleString(NUMBER_LOCALE)}</small></button>)}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className={styles.resultToolbar}>
        <div className="results-bar" aria-live="polite">
          <div><strong>{resultCount.toLocaleString(NUMBER_LOCALE)}</strong><span> نتيجة مطابقة</span></div>
          {(query || (!lockedCategory && category) || (!lockedLocality && locality)) && <button type="button" onClick={reset}>مسح الفلاتر</button>}
        </div>
        <div className={styles.viewToggle} role="group" aria-label="طريقة عرض الأنشطة">
          <button type="button" aria-label="عرض البطاقات" aria-pressed={viewMode === 'cards'} onClick={() => setViewMode('cards')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>بطاقات</button>
          <button type="button" aria-label="عرض مختصر" aria-pressed={viewMode === 'compact'} onClick={() => setViewMode('compact')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="4" height="6" rx="1" /><path d="M11 5h10M11 9h7" /><rect x="3" y="14" width="4" height="6" rx="1" /><path d="M11 15h10M11 19h7" /></svg>مختصر</button>
        </div>
      </div>

      {jobResult ? <section className={styles.context} aria-label="مسار البحث عن وظائف">
        <div className={styles.contextCopy}><span>الطلب يخص قسم الوظائف</span><strong>{jobResult.title}</strong><small>{jobResult.subtitle}</small></div>
        <div className="detail-actions"><Link prefetch={false} href={jobResult.href} className="button button--primary" onClick={() => recordSearch()}>افتح بحث الوظائف ←</Link></div>
      </section> : null}

      {familyResults.length ? <section className={styles.context} aria-label="نتائج سجل العائلات">
        <div className={styles.contextCopy}><span>من سجل العائلات</span><strong>نتائج موثقة بحسب الموضع</strong><small>السجل جزئي؛ افتح النتيجة لمراجعة المصدر وحدود الدليل.</small></div>
        <div className="detail-actions">{familyResults.map((item) => <Link prefetch={false} key={item.href} href={item.href} className="button button--ghost" onClick={() => recordSearch()}>{item.title} ←</Link>)}</div>
      </section> : null}

      {visible.length ? <div className="listing-grid" onClickCapture={(event) => { if ((event.target as Element).closest('a')) recordSearch(); }}>{visible.map((item) => <ListingCard key={item.id} listing={item} horizontal={viewMode === 'compact'} />)}</div> : (familyResults.length || jobResult) ? null : <div className="empty-state"><strong>{filterConflict ? 'العبارة موجودة لكن الفلاتر ضيّقت النتائج أكثر من اللازم' : 'لا توجد نتيجة مطابقة'}</strong><p>{filterConflict ? 'وسّع المكان أو القسم مع الاحتفاظ بعبارة البحث، وستظهر النتائج المطابقة المتاحة.' : 'جرّب اسمًا أقصر أو اختر منطقة وتصنيفًا مختلفين. وإذا كانت الخدمة أو النشاط غير موجودين، أخبرنا بما تبحث عنه.'}</p>{filterConflict ? <div className={styles.recovery}>{category && !lockedCategory ? <button type="button" onClick={() => { setCategory(''); setPage(1); }}>إزالة فلتر القسم</button> : null}{locality && !lockedLocality ? <button type="button" onClick={() => { setLocality(''); setPage(1); }}>إزالة فلتر المكان</button> : null}{category && locality && (!lockedCategory || !lockedLocality) ? <button type="button" onClick={clearResultFilters}>عرض كل نتائج العبارة</button> : null}</div> : null}<div className="detail-actions"><button className="button button--primary" onClick={reset} type="button">إعادة الضبط</button><Link prefetch={false} className="button button--ghost" href={missingHref} onClick={() => { recordSearch(); trackEvent('Missing Result Contribution Intent', { hasQuery: Boolean(query), locality: locality || 'all', category: category || 'all' }); }}>اقترح نتيجة مفقودة</Link></div></div>}

      {totalPages > 1 && <nav className="pagination" aria-label="صفحات النتائج">
        {currentPage > 1
          ? <Link prefetch={false} className="pagination__link" href={paginationHref(currentPage - 1)} rel="prev" scroll={false} onClick={preparePageNavigation}>السابق</Link>
          : <span className="pagination__link" aria-disabled="true">السابق</span>}
        <span>صفحة {currentPage.toLocaleString(NUMBER_LOCALE)} من {totalPages.toLocaleString(NUMBER_LOCALE)}</span>
        {currentPage < totalPages
          ? <Link prefetch={false} className="pagination__link" href={paginationHref(currentPage + 1)} rel="next" scroll={false} onClick={preparePageNavigation}>التالي</Link>
          : <span className="pagination__link" aria-disabled="true">التالي</span>}
      </nav>}
    </div>
  );
}
