import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Read-only HTTP checks against a running production build or the public site.
// BASE_URL changes the fetch target; canonical URLs must retain the public origin.
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3000');
const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://naqada-directory.vercel.app').origin;
const dataDirectory = new URL('../data/knowledge/', import.meta.url);
const concurrency = 6;
const timeout = 30_000;

function readJson(name) {
  return JSON.parse(readFileSync(new URL(name, dataDirectory), 'utf8'));
}

function readParts(family) {
  const pattern = new RegExp(`^${family}-\\d+\\.json$`);
  const files = readdirSync(dataDirectory).filter(name => pattern.test(name)).sort();
  assert.ok(files.length, `Missing ${family} source files`);
  return files.flatMap(readJson);
}

function decodeEntities(value) {
  const named = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (entity, code) => {
    if (!code.startsWith('#')) return named[code.toLowerCase()];
    const hexadecimal = code[1].toLowerCase() === 'x';
    const point = Number.parseInt(code.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

// Inspect real server-rendered tags, including streamed metadata in the body.
// Ignore script payloads/comments so serialized React strings cannot pass a check.
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
}

function tags(html, name) {
  const found = [];
  for (const match of html.matchAll(/<([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    if (match[1].toLowerCase() !== name) continue;
    const attributes = {};
    for (const attribute of match[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attributes[attribute[1].toLowerCase()] = decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
    }
    found.push(attributes);
  }
  return found;
}

function textContent(html) {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function pathKey(value) {
  return decodeURIComponent(new URL(value, origin).pathname).replace(/\/+$/, '') + '/';
}

function documentLinks(html) {
  const paths = new Set();
  for (const anchor of tags(html, 'a')) {
    if (!anchor.href) continue;
    const url = new URL(anchor.href, origin);
    if ([origin, base.origin].includes(url.origin) && !url.search) paths.add(pathKey(url));
  }
  return paths;
}

function detailPath(family, record) {
  return `/knowledge/${family}/${encodeURIComponent(record.slug)}/`;
}

function assertSamePaths(actual, expected, context) {
  const missing = [...expected].filter(path => !actual.has(path));
  const unexpected = [...actual].filter(path => !expected.has(path));
  assert.ok(!missing.length && !unexpected.length,
    `${context}: ${missing.length} missing, ${unexpected.length} unexpected; `
    + JSON.stringify({ missing: missing.slice(0, 5), unexpected: unexpected.slice(0, 5) }));
}

async function fetchDocument(path) {
  const response = await fetch(new URL(path, base), {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeout),
  });
  const html = markup(await response.text());
  const rules = tags(html, 'meta')
    .filter(tag => ['robots', 'googlebot'].includes(tag.name?.toLowerCase()))
    .map(tag => tag.content || '');
  rules.push(response.headers.get('x-robots-tag') || '');
  return { response, html, noindex: /\b(?:noindex|none)\b/i.test(rules.join(',')) };
}

function assertIndexable(document, path) {
  assert.equal(document.response.status, 200, `${path}: HTTP status (redirects are not accepted)`);
  assert.equal(document.noindex, false, `${path}: noindex/none found in an applicable tag or response header`);
  const canonicals = tags(document.html, 'link').filter(tag => /(?:^|\s)canonical(?:\s|$)/i.test(tag.rel || ''));
  assert.equal(canonicals.length, 1, `${path}: expected exactly one canonical tag`);
  const canonical = new URL(canonicals[0].href);
  assert.equal(canonical.origin, origin, `${path}: canonical must use the production origin`);
  assert.equal(decodeURIComponent(canonical.href), decodeURIComponent(new URL(path, origin).href), `${path}: canonical must be self-referential`);
  const main = document.html.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1];
  assert.ok(main, `${path}: missing initial main HTML`);
  assert.equal(tags(main, 'h1').length, 1, `${path}: expected one main heading`);
  return main;
}

function assertPeopleEditorial(main, record, published) {
  const text = textContent(main);
  const referenceNotice = 'هذا السجل يثبت ورود الاسم';
  if (published) {
    assert.ok(text.includes(textContent(record.summary)), `${record.id}: published summary missing from initial HTML`);
    assert.ok(!text.includes(referenceNotice), `${record.id}: published biography mislabeled as a reference-only record`);
    assert.ok(text.includes('مصادر النبذة'), `${record.id}: published source section missing`);
    for (const source of record.sourceReferences || []) {
      assert.ok(tags(main, 'a').some(anchor => anchor.href === source.url), `${record.id}: source link missing: ${source.title}`);
    }
  } else {
    assert.equal(record.editorialStatus, 'summary_pending', `${record.id}: unexpected reference editorial status`);
    assert.ok(text.includes(referenceNotice), `${record.id}: reference-only notice missing`);
    assert.ok(!text.includes('مصادر النبذة') && !text.includes('مراجعة النبذة'), `${record.id}: reference-only record presented as a reviewed biography`);
  }
}

function assertPeopleHubEditorial(main, publishedPaths) {
  const counters = [...main.matchAll(/<b\b[^>]*>([\s\S]*?)<\/b>\s*<small\b[^>]*>([\s\S]*?)<\/small>/gi)];
  const publishedCounter = counters.find(match => textContent(match[2]) === 'نبذة منشورة بالمصادر');
  assert.ok(publishedCounter, 'People hub: published biography counter missing');
  const digits = textContent(publishedCounter[1])
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[,٬]/g, '');
  assert.equal(Number(digits), publishedPaths.size, 'People hub: indexable records must not inflate the published biography count');
  const publishedSection = main.match(/<section\b[^>]*\baria-labelledby=["']people-published-title["'][^>]*>([\s\S]*?)<\/section\s*>/i)?.[1];
  assert.ok(publishedSection, 'People hub: published biography discovery section missing');
  const paths = new Set([...documentLinks(publishedSection)].filter(path => path.startsWith('/knowledge/people/')));
  assertSamePaths(paths, publishedPaths, 'People hub: published biography section');
}

async function runLimited(items, worker) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  }));
}

async function main() {
  assert.ok(['http:', 'https:'].includes(base.protocol), 'BASE_URL must be HTTP or HTTPS');
  assert.equal(base.pathname, '/', 'BASE_URL must point to the site root');
  assert.ok(origin.startsWith('https://'), 'The production origin must use HTTPS');

  const reviews = readJson('people-editorial.json');
  const people = readParts('people').map(record => ({
    ...record,
    // Mirrors the public slug disambiguation in lib/knowledge.ts.
    ...(record.id === 'person-057' ? { slug: 'دسوقي-الخطاري-فن-الواو' } : {}),
    ...reviews[record.id],
  }));
  const families = { people, places: readParts('places'), heritage: readJson('heritage.json') };
  const published = people.filter(record => record.editorialStatus === 'published' && record.summary?.trim());
  const publishedPaths = new Set(published.map(record => pathKey(detailPath('people', record))));
  const publishedIds = new Set(published.map(record => record.id));
  const expectedPaths = {};
  const counts = {};
  for (const [family, records] of Object.entries(families)) {
    assert.ok(records.length, `${family}: no source records`);
    assert.equal(new Set(records.map(record => record.id)).size, records.length, `${family}: duplicate source IDs`);
    assert.ok(records.every(record => record.name?.trim() && record.slug?.trim()), `${family}: missing name or slug`);
    expectedPaths[family] = new Set(records.map(record => pathKey(detailPath(family, record))));
    assert.equal(expectedPaths[family].size, records.length, `${family}: colliding detail URLs`);
    counts[family] = { source: records.length, sitemap: 0, pagesPassed: 0, hubLinks: 0 };
  }

  const failures = [];
  let failureCount = 0;
  function fail(context, error) {
    failureCount++;
    if (failures.length < 20) failures.push({ context, error: error.message });
  }
  function check(context, operation) {
    try { operation(); } catch (error) { fail(context, error); }
  }

  const sitemapResponse = await fetch(new URL('/sitemap.xml', base), { redirect: 'manual', signal: AbortSignal.timeout(timeout) });
  assert.equal(sitemapResponse.status, 200, 'sitemap.xml: HTTP status');
  const sitemap = await sitemapResponse.text();
  assert.match(sitemap, /<urlset\b/, 'Expected a URL sitemap at /sitemap.xml');
  const urls = [...sitemap.matchAll(/<loc\b[^>]*>([^<]+)<\/loc>/g)].map(match => new URL(decodeEntities(match[1].trim())));
  assert.ok(urls.length, 'sitemap.xml: no URLs');
  const sitemapPaths = new Set();
  for (const url of urls) {
    check('sitemap', () => {
      assert.equal(url.origin, origin, 'Sitemap URL must use the production origin: ' + url.href);
      assert.ok(!url.search && !url.hash, 'Sitemap URL must have no query or fragment: ' + url.href);
      assert.ok(!url.pathname.includes('//'), 'Sitemap path must not contain duplicate slashes: ' + decodeURIComponent(url.href));
      assert.ok(url.pathname.endsWith('/'), 'Sitemap page URL must end in one slash: ' + decodeURIComponent(url.href));
      assert.ok(!sitemapPaths.has(pathKey(url)), 'Duplicate sitemap URL: ' + decodeURIComponent(url.href));
    });
    sitemapPaths.add(pathKey(url));
  }
  for (const family of Object.keys(families)) {
    const familyPaths = new Set([...sitemapPaths].filter(path => new RegExp(`^/knowledge/${family}/[^/]+/$`).test(path)));
    counts[family].sitemap = familyPaths.size;
    check(`sitemap:${family}`, () => assertSamePaths(familyPaths, expectedPaths[family], `${family} sitemap versus JSON source`));
  }

  const jobs = Object.entries(families).flatMap(([family, records]) => [
    { kind: 'hub', family, path: `/knowledge/${family}/` },
    ...records.map(record => ({ kind: 'detail', family, record, path: detailPath(family, record) })),
    { kind: 'missing', family, path: `/knowledge/${family}/__missing-knowledge-indexing-record__/` },
  ]);
  let missingPassed = 0;
  await runLimited(jobs, async job => {
    try {
      const document = await fetchDocument(job.path);
      if (job.kind === 'missing') {
        assert.equal(document.response.status, 404, `${job.path}: unknown record must return HTTP 404`);
        assert.equal(document.noindex, true, `${job.path}: unknown record must retain noindex`);
        missingPassed++;
        return;
      }
      const main = assertIndexable(document, job.path);
      if (job.kind === 'hub') {
        const links = documentLinks(main);
        const paths = new Set([...links].filter(path => new RegExp(`^/knowledge/${job.family}/[^/]+/$`).test(path)));
        counts[job.family].hubLinks = paths.size;
        assertSamePaths(paths, expectedPaths[job.family], `${job.family} initial hub HTML links`);
        if (job.family === 'people') assertPeopleHubEditorial(main, publishedPaths);
      } else {
        const heading = main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
        assert.equal(textContent(heading), job.record.name, `${job.record.id}: wrong record heading`);
        if (job.family === 'people') assertPeopleEditorial(main, job.record, publishedIds.has(job.record.id));
        counts[job.family].pagesPassed++;
      }
    } catch (error) {
      fail(decodeURIComponent(job.path), error);
    }
  });

  console.log(JSON.stringify({
    ok: failureCount === 0,
    checked: 'server HTML, technical indexability, discovery and editorial labels; not Google index status',
    baseUrl: base.origin,
    canonicalOrigin: origin,
    concurrency,
    sitemapUrls: urls.length,
    families: counts,
    editorial: { publishedPeople: published.length, referenceOnlyPeople: people.length - published.length },
    invalidSlugs: { expected: Object.keys(families).length, passed: missingPassed },
    failureCount,
    ...(failureCount ? { failures, failuresTruncated: failureCount > failures.length } : {}),
  }, null, 2));
  if (failureCount) process.exitCode = 1;
}

main().catch(error => {
  console.error(JSON.stringify({ ok: false, error: error.message }));
  process.exitCode = 1;
});
