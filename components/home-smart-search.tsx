'use client';
import { NUMBER_LOCALE } from '@/lib/format-number';

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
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

function resultGlyph(kind: SearchItem['kind']) {
  if (kind === 'listing') return '⌖';
  if (kind === 'category') return '▦';
  if (kind === 'locality' || kind === 'knowledge-place') return '⌂';
  if (kind === 'knowledge-person') return '◉';
  if (kind === 'landmark' || kind === 'knowledge-heritage') return '◇';
  return '↗';
}

export function HomeSmartSearch() {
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

  const showPanel = open && canSearch;

  return (
    <div ref={rootRef} className={styles.root}>
      <form className={styles.form} data-ui="home-search" role="search" onSubmit={submit}>
        <span data-search-icon aria-hidden="true">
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

      {showPanel ? (
        <div
          id="home-smart-search-results"
          className={styles.panel}
          role="listbox"
          aria-label="نتائج البحث المقترحة"
          aria-busy={loading}
        >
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
        </div>
      ) : null}
    </div>
  );
}
