type JobIdentity = { source_url: string; title: string; organization: string; locality: string; source_published_at: string; description?: string; source_name?: string | null; governorate?: string };

const normalize = (value: string) => value.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[\u064b-\u065f\u0670]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

function urlKey(value: string) {
  try {
    const url = new URL(value);
    // Forasna keeps the ID when it changes the employer/title slug. A renamed
    // URL must not duplicate a live job or revive a moderated one.
    const forasnaId = url.hostname === 'forasna.com' && /^\/job\/p\/.*-(\d+)\/?$/.exec(url.pathname)?.[1];
    if (forasnaId) return `https://forasna.com/job/p/${forasnaId}`;
    for (const key of [...url.searchParams.keys()]) if (/^(?:utm_|fbclid$|gclid$|ref$)/i.test(key)) url.searchParams.delete(key);
    return url.href.replace(/\/$/, '');
  } catch { return value; }
}

function contentKey(job: JobIdentity) {
  const company = normalize(job.organization);
  // Anonymous employers and channel names are not a company identity. Two
  // different shops advertising a cashier must remain separate opportunities.
  if (company.length < 3 || /جه[هة]|غير (?:مفصح|معلن)|كبرى|شهيره|confidential|المصدر|تيليجرام|فيسبوك|وظائف|Google|Bing/i.test(company)) return null;
  const title = normalize(job.title).replace(/^(?:مطلوب|وظائف (?:قنا|الاقصر))\s+/, '');
  const locality = normalize(job.locality).replace(/^(?:مدينه|محافظه)\s+/, '');
  const date = job.source_published_at.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return `${company}|${title}|${locality}|${date}`;
}

const cairoDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' });

// A publisher can post the same advert under different IDs across UTC midnight.
// Match the full copy only for this publisher. A title alone cannot identify
// anonymous employers, and two adverts with different shifts should both stay.
export function repeatedPostingKey(job: {
  title: string; organization: string | null; locality: string; governorate?: string;
  source_name?: string | null; description?: string;
}, publishedAt: string) {
  if (job.source_name !== 'وظائف العرب' || !job.description || job.description.trim().length < 80) return null;
  const stamp = Date.parse(publishedAt);
  if (!Number.isFinite(stamp)) return null;
  return JSON.stringify([cairoDate.format(stamp), job.governorate, job.locality, job.organization,
    job.title.trim(), job.description.trim().replace(/\s+/g, ' ')]);
}

export function dedupeJobs<T extends JobIdentity>(incoming: T[], existing: JobIdentity[] = []) {
  const urls = new Set(existing.map((job) => urlKey(job.source_url)));
  const copies = new Set(existing.map(job => repeatedPostingKey(job, job.source_published_at)).filter(Boolean));
  const identities = new Set(existing.map(contentKey).filter((key): key is string => key !== null));
  return incoming.filter((job) => {
    const url = urlKey(job.source_url);
    const identity = contentKey(job);
    const copy = repeatedPostingKey(job, job.source_published_at);
    if (urls.has(url) || (identity && identities.has(identity)) || (copy && copies.has(copy))) return false;
    if (copy) copies.add(copy);
    urls.add(url);
    if (identity) identities.add(identity);
    return true;
  });
}
