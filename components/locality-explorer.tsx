'use client';
import { NUMBER_LOCALE } from '@/lib/format-number';


import Link from 'next/link';
import { useState } from 'react';
import type { LocalityPage } from '@/lib/types';
import { normalizeArabic } from '@/lib/site';
import { ActionIcon } from './action-icon';
import styles from './locality-explorer.module.css';

export function LocalityExplorer({ localities }: { localities: LocalityPage[] }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const kinds = [...new Set(localities.map((item) => item.type))].sort((a, b) => a.localeCompare(b, 'ar'));
  const needle = normalizeArabic(query);
  const filtered = localities.filter((item) => (!kind || item.type === kind) && (!needle || normalizeArabic([item.name, item.type, item.classification, item.scope, item.notes].filter(Boolean).join(' ')).includes(needle)));

  return (
    <div className={styles.explorer}>
      <div className={styles.tools}>
        <label className={styles.search}><ActionIcon name="pin" /><span className="sr-only">ابحث عن قرية أو نجع</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن قرية أو نجع أو عزبة…" /></label>
        <label className={styles.select}><span>نوع المكان</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="">كل الأنواع</option>{kinds.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
      </div>
      <div className="results-bar"><div aria-live="polite"><strong>{filtered.length.toLocaleString(NUMBER_LOCALE)}</strong><span> موضعًا مطابقًا</span></div>{query || kind ? <button type="button" onClick={() => { setQuery(''); setKind(''); }}>مسح الفلاتر</button> : null}</div>
      {filtered.length ? <div className={styles.grid}>{filtered.map((item, index) => (
        <Link prefetch={false} href={`/villages/${item.slug}`} key={item.slug} className={styles.card} aria-label={`فتح دليل ${item.name} في نقادة`}>
          <div className={styles.cardHead}><span className={styles.marker}><ActionIcon name="pin" /></span><span className={styles.type}>{item.type}</span><span className={styles.index}>{String(index + 1).padStart(2, '0')}</span></div>
          <h2>دليل {item.name}</h2>
          <p>{item.notes || item.scope || `دليل ${item.name} ضمن مركز نقادة: الخدمات والأنشطة والمعلومات المحلية المنشورة عن المكان.`}</p>
          <div className={styles.meta}><span><b>{item.businessCount.toLocaleString(NUMBER_LOCALE)}</b> سجل خدمي</span><small>مركز نقادة · قنا</small></div>
          <span className={styles.cta}>استكشف {item.name}<ActionIcon name="arrow" /></span>
        </Link>
      ))}</div> : <div className="empty-state"><strong>لا يوجد موضع مطابق</strong><p>جرّب كتابة جزء من الاسم.</p></div>}
    </div>
  );
}
