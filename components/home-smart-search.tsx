'use client';
import { NUMBER_LOCALE } from '@/lib/format-number';


import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { trackEvent } from '@/lib/analytics-client';
import { trackCompletedSearch } from '@/lib/search-tracking';
import type { SearchRecoverySuggestion, SiteSearchKind } from '@/lib/site-search';
import styles from './home-smart-search.module.css';

type SearchItem = {
  kind: SiteSearchKind;
  title: string;
  subtitle: string;
  href: string;
  badge: string;
};

type SearchResponse = { items?: SearchItem[]; suggestions?: SearchRecoverySuggestion[]; error?: string };

type DiscoveryLink = {
  label: string;
  href: string;
};

type DiscoveryShortcut = DiscoveryLink & {
  type: 'service' | 'place';
};

const discoveryServices: DiscoveryLink[] = [
  { label: 'صيدليات', href: '/activities/صيدليات' },
  { label: 'أطباء وعيادات', href: '/activities/اطباء-وعيادات' },
  { label: 'مدارس ومعاهد', href: '/activities/مدارس-ومعاهد' },
  { label: 'مطاعم ومقاهي', href: '/activities/مطاعم-ومقاهي' },
  { label: 'معامل تحاليل', href: '/activities/معامل-تحاليل' },
  { label: 'موبايلات وكمبيوتر', href: '/activities/محلات-موبايلات-وكمبيوتر' },
];

const discoveryPlaces: DiscoveryLink[] = [
  { label: 'مدينة نقادة', href: '/villages/مدينه-نقاده' },
  { label: 'بشلاو', href: '/villages/بشلاو' },
  { label: 'الأوسط قمولا', href: '/villages/الاوسط-قمولا' },
  { label: 'طوخ', href: '/villages/طوخ' },
  { label: 'الخطارة', href: '/villages/الخطاره' },
  { label: 'دنفيق', href: '/villages/دنفيق' },
];

const oneClickShortcuts: DiscoveryShortcut[] = [
  { label: 'صيدليات', href: '/activities/صيدليات', type: 'service' },
  { label: 'أطباء', href: '/activities/اطباء-وعيادات', type: 'service' },
  { label: 'مطاعم', href: '/activities/مطاعم-ومقاهي', type: 'service' },
  { label: 'بشلاو', href: '/villages/بشلاو', type: 'place' },
  { label: 'الأوسط قمولا', href: '/villages/الاوسط-قمولا', type: 'place' },
  { label: 'مدينة نقادة', href: '/villages/مدينه-نقاده', type: 'place' },
];

function resultGlyph(kind: SearchItem['kind']) {
  if (kind === 'listing') return '⌖';
  if (kind === 'category') return '▦';
  if (kind === 'locality' || kind === 'knowledge-place') return '⌂';
  if (kind === 'knowledge-person') return '◉';
  if (kind === 'landmark' || kind === 'knowledge-heritage') return '◇';
  return '↗';
}

export function HomeSmartSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [suggestions, setSuggestions] = useState<SearchRecoverySuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const trimmedQuery = query.trim();
  const canSearch = trimmedQuery.length >= 2;

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  useEffect(() => {
    if (!canSearch) {
      requestRef.current?.abort();
      const resetTimer = window.setTimeout(() => {
        setItems([]);
        setSuggestions([]);
        setLoading(false);
        setError('');
        setActiveIndex(-1);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(`/api/site-search/?q=${encodeURIComponent(trimmedQuery)}`, {
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({})) as SearchResponse;
        if (!response.ok) throw new Error(payload.error || 'تعذر تنفيذ البحث الآن.');
        if (controller.signal.aborted) return;
        setItems(Array.isArray(payload.items) ? payload.items.slice(0, 5) : []);
        setSuggestions(Array.isArray(payload.suggestions) ? payload.suggestions : []);
        setActiveIndex(-1);
        setOpen(true);
      } catch (cause) {
        if (controller.signal.aborted || (cause as Error)?.name === 'AbortError') return;
        setItems([]);
        setSuggestions([]);
        setError(cause instanceof Error ? cause.message : 'تعذر تنفيذ البحث الآن.');
        setOpen(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [canSearch, trimmedQuery]);

  function changeQuery(value: string) {
    setQuery(value.slice(0, 100));
    setItems([]);
    setSuggestions([]);
    setError('');
    setActiveIndex(-1);
  }

  function navigate(href: string) {
    if (items.some((item) => item.href === href)) trackCompletedSearch({ query: trimmedQuery, results: items.length });
    setOpen(false);
    setActiveIndex(-1);
    router.push(href);
  }

  function unifiedSearchHref() {
    return trimmedQuery ? `/search?q=${encodeURIComponent(trimmedQuery)}` : '/search';
  }

  function handleDiscoveryShortcut(type: 'service' | 'place' | 'index', label: string) {
    setOpen(false);
    trackEvent('Home Discovery Shortcut', { type, label });
  }

  function applySuggestion(suggestion: SearchRecoverySuggestion) {
    changeQuery(suggestion.query);
    setSuggestions([]);
    setActiveIndex(-1);
    setOpen(true);
    trackEvent('Home Search Assist', { reason: suggestion.reason, query: suggestion.query, count: suggestion.count });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedQuery) {
      setOpen(true);
      return;
    }
    if (activeIndex >= 0 && items[activeIndex]) navigate(items[activeIndex].href);
    else navigate(unifiedSearchHref());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!canSearch || !items.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((value) => value >= items.length - 1 ? 0 : value + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((value) => value <= 0 ? items.length - 1 : value - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(items.length - 1);
    }
  }

  const showPanel = open && (!compact || canSearch);

  return (
    <div ref={rootRef} className={styles.root}>
      <form className={`hero-search ${styles.form}`} role="search" onSubmit={submit}>
        <span className="hero-search__brand" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        </span>
        <label className="sr-only" htmlFor="home-search">ابحث في دليل وموسوعة نقادة</label>
        <input
          id="home-search"
          name="q"
          role="combobox"
          value={query}
          onChange={(event) => { changeQuery(event.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="ابحث باسم خدمة أو نشاط أو قرية…"
          autoComplete="off"
          inputMode="search"
          aria-expanded={showPanel}
          aria-haspopup={canSearch ? 'listbox' : undefined}
          aria-controls="home-smart-search-results"
          aria-activedescendant={canSearch && activeIndex >= 0 ? `home-search-result-${activeIndex}` : undefined}
          aria-autocomplete={canSearch ? 'list' : undefined}
        />
        {query ? <button type="button" className={styles.clear} onClick={() => { changeQuery(''); setOpen(true); }}>مسح</button> : null}
        <button type="submit"><span>ابحث</span><b aria-hidden="true">←</b></button>
      </form>

      {!compact ? <nav className={styles.shortcutRail} aria-label="اختصارات مباشرة من الصفحة الرئيسية">
        <span>الأكثر طلبًا</span>
        <div>
          {oneClickShortcuts.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              data-type={item.type}
              onClick={() => handleDiscoveryShortcut(item.type, item.label)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav> : null}

      {showPanel ? (
        <div
          id="home-smart-search-results"
          className={styles.panel}
          role={canSearch ? 'listbox' : undefined}
          aria-label={canSearch ? 'نتائج البحث المقترحة' : 'وصول مباشر للخدمات والقرى'}
          aria-busy={canSearch ? loading : undefined}
        >
          {canSearch ? (
            <>
              <div className={styles.panelHead}>
                <span>{loading ? 'جارٍ البحث في الدليل والموسوعة…' : error ? 'تعذر البحث السريع' : items.length ? `${items.length.toLocaleString(NUMBER_LOCALE)} اقتراحات مباشرة` : suggestions.length ? 'وجدنا اقتراحًا قريبًا' : 'لا توجد نتيجة مباشرة'}</span>
                <button type="button" onClick={() => navigate(unifiedSearchHref())}>كل النتائج ←</button>
              </div>

              {loading ? (
                <div className={styles.loading} aria-hidden="true"><span /><span /><span /></div>
              ) : error ? (
                <div className={styles.empty}><strong>البحث السريع غير متاح الآن</strong><span>يمكنك متابعة البحث من صفحة النتائج الموحدة.</span></div>
              ) : items.length ? (
                <div className={styles.results}>
                  {items.map((item, index) => (
                    <button
                      key={`${item.kind}-${item.href}`}
                      id={`home-search-result-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activeIndex === index}
                      className={`${styles.result}${activeIndex === index ? ` ${styles.active}` : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => navigate(item.href)}
                    >
                      <span className={styles.icon} aria-hidden="true">{resultGlyph(item.kind)}</span>
                      <span className={styles.copy}><strong>{item.title}</strong><small>{item.subtitle}</small></span>
                      <i>{item.badge}</i>
                    </button>
                  ))}
                </div>
              ) : suggestions.length ? (
                <div className={styles.assist} aria-label="اقتراحات البحث">
                  <div className={styles.assistIntro}><strong>هل تقصد واحدًا من دول؟</strong><span>التصحيح لا يُطبّق تلقائيًا؛ اختاره لو هو المقصود.</span></div>
                  {suggestions.map((suggestion) => (
                    <button key={`${suggestion.reason}-${suggestion.query}`} type="button" onClick={() => applySuggestion(suggestion)}>
                      <span>{suggestion.reason}</span>
                      <strong>«{suggestion.query}»</strong>
                      <small>{suggestion.count.toLocaleString(NUMBER_LOCALE)} نتيجة</small>
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.empty}><strong>جرّب عبارة أقصر أو مختلفة</strong><span>أو افتح صفحة البحث الموحد لرؤية كل الأنواع في مكان واحد.</span></div>
              )}

              <button type="button" className={styles.expanded} onClick={() => navigate(unifiedSearchHref())}>
                كل نتائج «{trimmedQuery}»
                <span aria-hidden="true">←</span>
              </button>
            </>
          ) : (
            <div className={styles.discovery}>
              <div className={styles.discoveryIntro}>
                <div><span>{trimmedQuery ? 'اكتب حرفًا آخر للبحث الذكي' : 'ابدأ مباشرة بدون كتابة'}</span><strong>اختر خدمة أو قرية ووصل لها بضغطة واحدة</strong></div>

              </div>

              <div className={styles.discoveryColumns}>
                <section className={styles.discoveryGroup} aria-label="خدمات سريعة">
                  <div className={styles.discoveryGroupHead}><strong>خدمات شائعة</strong><Link href="/activities" prefetch={false} onClick={() => handleDiscoveryShortcut('index', 'كل الخدمات')}>كل الخدمات ←</Link></div>
                  <div className={styles.discoveryLinks}>
                    {discoveryServices.map((item) => <Link key={item.href} href={item.href} prefetch={false} className={styles.discoveryLink} data-type="service" onClick={() => handleDiscoveryShortcut('service', item.label)}>{item.label}</Link>)}
                  </div>
                </section>

                <section className={styles.discoveryGroup} aria-label="قرى سريعة">
                  <div className={styles.discoveryGroupHead}><strong>أماكن مباشرة</strong><Link href="/villages" prefetch={false} onClick={() => handleDiscoveryShortcut('index', 'كل القرى')}>كل القرى ←</Link></div>
                  <div className={styles.discoveryLinks}>
                    {discoveryPlaces.map((item) => <Link key={item.href} href={item.href} prefetch={false} className={styles.discoveryLink} data-type="place" onClick={() => handleDiscoveryShortcut('place', item.label)}>{item.label}</Link>)}
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
