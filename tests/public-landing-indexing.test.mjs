import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const nodeRequire = createRequire(import.meta.url);
function loader(stubs = {}) {
  const modules = new Map();
  function load(name, parent = root) {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    if (name.endsWith('.css')) return {};
    if (!name.startsWith('.') && !name.startsWith('@/')) return nodeRequire(name);
    const target = name.startsWith('@/') ? resolve(root, name.slice(2)) : resolve(parent, name);
    const path = [target, `${target}.ts`, `${target}.tsx`, `${target}.json`].find(existsSync);
    if (!path) throw Error(`Missing test dependency: ${name}`);
    if (path.endsWith('.json')) return JSON.parse(readFileSync(path, 'utf8'));
    if (modules.has(path)) return modules.get(path).exports;
    const record = { exports: {} }; modules.set(path, record);
    const output = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(output, { module: record, exports: record.exports, URL, URLSearchParams, console,
      require: dependency => load(dependency, dirname(path)),
    }, { filename: path });
    return record.exports;
  }
  return load;
}

const actual = loader();
const site = actual('./lib/site');
const activity = actual('./lib/activity-landings');
const date = actual('./lib/home-content');
// The sample catalog predates the December listings, even after a real data release.
const fixtureHome = loader({ './data': { meta: { updatedAt: '2026-10-02' } } })('./lib/home-content');
const places = [
  { name: 'موضع قديم', slug: 'old-place', businessCount: 20 },
  { name: 'موضع جديد', slug: 'new-place', businessCount: 0 },
  { name: 'موضع موثق', slug: 'guide-place', businessCount: 0 },
];
const categories = [{ name: 'قسم قديم', slug: 'old' }, { name: 'قسم جديد', slug: 'new' }, { name: 'قسم المرجع', slug: 'guide' }];
const landings = categories.slice(0, 2).map(item => ({ ...item, searchLabel: item.name, visualCategory: item.name, description: item.name, categories: [item.name] }));
const listing = (id, locality, category, checked) => ({ id, slug: id, name: id, locality, category, checked, subcategory: null });
const historical = [listing('old-1', places[0].name, categories[0].name, '2026-09-04'), listing('old-2', places[0].name, categories[0].name, '2026-09-04')];
const current = [listing('new-1', places[1].name, categories[1].name, '2026-12-01'), listing('new-2', places[1].name, categories[1].name, '2026-11-30'), listing('guide-1', places[2].name, categories[2].name, '2026-12-02')];
const article = name => name === places[2].name ? { modifiedAt: '2026-09-04', seoTitle: 'دليل موضع موثق', description: 'مادة محلية موثقة' } : null;

function harness(businesses, { people = [], stories = [], ownerListings = [], knowledgeCatalog } = {}) {
  const load = loader({
    '@/lib/data': { categories, localities: places, canonicalLocalityName: actual('./lib/data').canonicalLocalityName, getLocalityBySlug: slug => places.find(item => item.slug === slug), getCategoryBySlug: slug => categories.find(item => item.slug === slug) },
    '@/lib/curated-content': { getPublicBusinessCatalog: async () => ({ businesses, directoryBusinesses: businesses }) },
    '@/lib/auth/moderator': { getPublicCurated: async () => [] },
    '@/lib/article-content': { getPublicEditorialPosts: async () => [], getPublicRoleModels: async () => stories },
    '@/lib/article-document': { readArticleDocument: () => null },
    '@/lib/village-articles': { getVillageArticle: article },
    '@/lib/activity-landings': { activityLandings: landings, getBusinessesForActivity: (item, source = historical) => activity.getBusinessesForActivity(item, source) },
    '@/lib/knowledge': knowledgeCatalog ?? { indexableKnowledgePlaces: [], indexableKnowledgeHeritage: [], indexableKnowledgePeople: people, primaryKnowledgeContributor: { slug: 'source' }, knowledgePlaceForLocality: () => undefined, publishedKnowledgePeopleForLocality: name => people.filter(person => person.placeTags.includes(name)) },
    '@/lib/local-entity-links': { roleModelsForLocality: (items, name) => items.filter(person => person.locality === name) },
    '@/lib/owner-listings': { getPublishedOwnerListings: async () => ownerListings },
    '@/lib/home-content': fixtureHome,
    '@/lib/site': site,
    '@/components/directory-explorer': {}, '@/components/brand-mark': {}, '@/components/share-actions': {},
    '@/components/service-locality-discovery': {}, '@/components/utility-page-header': {},
    '@/components/knowledge-section-nav': {}, '@/components/related-knowledge': {},
  });
  return {
    sitemap: load('./app/sitemap').default,
    villageMetadata: load('./app/villages/[slug]/public-document').generateMetadata,
    categoryMetadata: load('./app/directory/[category]/public-document').generateMetadata,
    knowledgeMetadata: (kind, slug) => load(`./app/knowledge/${kind}/[slug]/page`).generateMetadata({ params: Promise.resolve({ slug }) }),
  };
}

const villageProps = slug => ({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

test('sitemap follows published additions and withdrawals instead of historical counts', async () => {
  const { sitemap } = harness(current);
  const entries = await sitemap();
  const byPath = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
  assert.equal(byPath.has('/activities/old/'), false, 'Withdrawn historical activity leaves the sitemap');
  assert.equal(byPath.has('/activities/new/'), true, 'A newly published activity enters the sitemap');
  assert.equal(byPath.has('/villages/old-place/'), false, 'A historical count cannot keep an empty results page indexable');
  assert.equal(byPath.has('/villages/new-place/'), true, 'A published activity is sufficient for a new locality');
  assert.equal(byPath.has('/directory/old/'), false, 'Empty category leaves the sitemap');
  assert.equal(byPath.has('/directory/new/'), true);
  assert.equal(byPath.get('/activities/new/').lastModified.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(byPath.get('/villages/guide-place/').lastModified.toISOString(), '2026-12-02T00:00:00.000Z', 'A newly published listing updates the existing guide date');
  assert.equal(byPath.get('/').lastModified.toISOString(), '2026-12-02T00:00:00.000Z', 'Homepage public counts and recent listings are dated too');
});

test('the homepage also picks up a newer real catalog date without recent additions', () => {
  const effective = date.getHomeLastModified([], [], historical);
  assert.ok(effective.getTime() >= Date.parse(actual('./lib/data').meta.updatedAt));
});

test('village metadata and sitemap agree on newly populated and withdrawn localities', async () => {
  const { villageMetadata, sitemap } = harness(current);
  const old = await villageMetadata(villageProps('old-place'));
  const added = await villageMetadata(villageProps('new-place'));
  assert.equal(old.robots.index, false);
  assert.equal(added.robots.index, true);
  const urls = new Set((await sitemap()).map(entry => new URL(entry.url).pathname));
  assert.equal(urls.has(old.alternates.canonical), false);
  assert.equal(urls.has(added.alternates.canonical), true);
});

test('a locality with a documented article remains indexable without published listings', async () => {
  const { villageMetadata, sitemap } = harness([]);
  const guide = await villageMetadata(villageProps('guide-place'));
  assert.notEqual(guide.robots.index, false);
  assert.ok((await sitemap()).some(entry => new URL(entry.url).pathname === '/villages/guide-place/'));
});

test('empty categories are noindex while a one-listing category remains available to search', async () => {
  const { categoryMetadata } = harness(current);
  const props = category => ({ params: Promise.resolve({ category }), searchParams: Promise.resolve({}) });
  assert.equal((await categoryMetadata(props('old'))).robots.index, false);
  assert.notEqual((await categoryMetadata(props('guide'))).robots.index, false);
});

test('homepage modification dates ignore missing and invalid listing dates', () => {
  const baseline = date.getHomeLastModified([], []);
  assert.equal(date.getHomeLastModified([], [], [{ checked: null }, { checked: 'invalid' }]).getTime(), baseline.getTime());
});

test('public document changes update sitemap dates without re-dating untouched listing and activity content', async () => {
  const entries = await harness(historical.map(item => ({ ...item, checked: '2026-09-02' }))).sitemap();
  const byPath = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
  for (const path of ['/directory/', '/directory/old/', '/villages/old-place/', '/villages/guide-place/']) {
    assert.equal(byPath.get(path).lastModified.toISOString(), '2026-11-28T03:08:54.000Z', path);
  }
  assert.equal(byPath.get('/villages/').lastModified.toISOString(), '2026-11-29T02:51:41.000Z');
  for (const path of ['/listing/old-1/', '/activities/old/']) {
    assert.equal(byPath.get(path).lastModified.toISOString(), '2026-09-02T00:00:00.000Z', path);
  }
});

test('locality dates include changes to the biographies and stories actually linked in that locality', async () => {
  const people = [{ name: 'نبذة موثقة', slug: 'person', placeTags: [places[0].name], modifiedAt: '2026-11-30' }];
  const stories = [{ name: 'قصة موثقة', slug: 'story', locality: places[2].name, modifiedAt: '2026-10-16' }];
  const entries = await harness(historical, { people, stories }).sitemap();
  const byPath = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
  assert.equal(byPath.get('/villages/old-place/').lastModified.toISOString(), '2026-11-30T00:00:00.000Z');
  assert.equal(byPath.get('/villages/guide-place/').lastModified.toISOString(), '2026-11-29T02:51:41.000Z');
  assert.equal(byPath.get('/role-models/story/').lastModified.toISOString(), '2026-11-29T02:51:41.000Z');
});

test('reviewed owner activities enter the sitemap at their exact canonical URL with one trailing slash', async () => {
  const reviewed = { status: 'published', reviewed_at: '2026-10-17T12:00:00Z', copy_reviewed_at: '2026-10-18T12:00:00Z' };
  const ownerListings = [
    { ...reviewed, id: '7828410d-1d6b-4ab9-8394-6a266d0bcf2e', name: 'اسم لا يغيّر المسار المراجع', updated_at: '2026-10-18T12:30:00Z' },
    { ...reviewed, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Fresh Business', updated_at: '2026-11-20T09:00:00Z' },
    { ...reviewed, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'Awaiting review', updated_at: '2026-12-01T00:00:00Z', reviewed_at: null },
    { ...reviewed, id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Awaiting copy review', updated_at: '2026-12-01T00:00:00Z', copy_reviewed_at: null },
    { ...reviewed, id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', name: 'Awaiting both reviews', updated_at: '2026-12-01T00:00:00Z', reviewed_at: null, copy_reviewed_at: null },
  ];
  const entries = await harness([], { ownerListings }).sitemap();
  const activities = entries.filter(entry => new URL(entry.url).pathname.startsWith('/activity/'));
  assert.deepEqual(Array.from(activities, entry => entry.url), [
    `${site.siteConfig.url}/activity/${encodeURIComponent('تسويق-مدينه-نقاده')}/`,
    `${site.siteConfig.url}/activity/fresh-business-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/`,
  ], 'Only listings with both reviews belong in the sitemap, using the published canonical path');
  assert.deepEqual(Array.from(activities, entry => entry.lastModified.toISOString()), [
    '2026-10-18T12:30:00.000Z', '2026-11-20T09:00:00.000Z',
  ], 'URL normalization must not re-date owner content');
  assert.equal(entries.filter(entry => entry.url === `${site.siteConfig.url}/`).length, 1, 'Keep the root canonical exactly once');
  assert.ok(entries.every(entry => !new URL(entry.url).pathname.includes('//')), 'No sitemap path contains a double slash');
});

test('the eight failed December validation examples become indexable under the approved reference policy', async () => {
  const { sitemap, knowledgeMetadata } = harness([], { knowledgeCatalog: actual('./lib/knowledge') });
  const sitemapPaths = new Set((await sitemap()).map(entry => decodeURIComponent(new URL(entry.url).pathname)));
  // The owner approved indexing confirmed source records on 4 December 2026.
  // Eligibility no longer mislabels an incomplete summary as a published biography.
  const examples = [
    ['heritage', 'دير-رئيس-الملائكة-ميخائيل'],
    ['places', 'نجع-الخرابيش'],
    ['places', 'نجع-الصدر'],
    ['places', 'عزبة-عوض-الله-الجديدة'],
    ['places', 'نجع-الشيخ-نصر'],
    ['places', 'جزيرة-أحمد-سعد'],
    ['places', 'نجع-أبو-ضوى'],
    ['places', 'عزبة-عبد-الكريم'],
  ];
  for (const [kind, slug] of examples) {
    const path = `/knowledge/${kind}/${slug}/`;
    const metadata = await knowledgeMetadata(kind, slug);
    assert.equal(decodeURIComponent(metadata.alternates.canonical), path, 'The example must resolve to its own existing record');
    assert.notEqual(metadata.robots.index, false, path);
    assert.equal(sitemapPaths.has(path), true, path);
  }
});

test('all knowledge detail routes agree with the sitemap on confirmed record eligibility', async () => {
  const catalog = actual('./lib/knowledge');
  const { sitemap, knowledgeMetadata } = harness([], { knowledgeCatalog: catalog });
  const paths = (await sitemap()).map(entry => decodeURIComponent(new URL(entry.url).pathname));
  for (const [kind, records] of [['people', catalog.knowledgePeople], ['places', catalog.knowledgePlaces], ['heritage', catalog.knowledgeHeritage]]) {
    assert.equal(paths.filter(path => path.startsWith(`/knowledge/${kind}/`) && path.split('/').length === 5).length, records.length, kind);
    for (const record of records) {
      const path = `/knowledge/${kind}/${record.slug}/`;
      const metadata = await knowledgeMetadata(kind, record.slug);
      assert.equal(decodeURIComponent(metadata.alternates.canonical), path);
      assert.notEqual(metadata.robots.index, false, path);
      assert.equal(paths.filter(candidate => candidate === path).length, 1, path);
    }
    const missing = await knowledgeMetadata(kind, 'missing-reference-for-indexing-test');
    assert.equal(missing.robots.index, false);
    assert.equal(missing.alternates.canonical, null);
  }
});

test('people references are indexable without changing pending summaries into published biographies', async () => {
  const { sitemap, knowledgeMetadata } = harness([], { knowledgeCatalog: actual('./lib/knowledge') });
  const sitemapPaths = new Set((await sitemap()).map(entry => decodeURIComponent(new URL(entry.url).pathname)));
  for (const [slug, published] of [['الطيب-أديب', true], ['محمود-مسعود-شيبة', false], ['محمد-شوقي-كمال', false]]) {
    const path = `/knowledge/people/${slug}/`;
    const metadata = await knowledgeMetadata('people', slug);
    assert.equal(decodeURIComponent(metadata.alternates.canonical), path, 'The example must resolve to its own existing record');
    assert.notEqual(metadata.robots.index, false, path);
    assert.equal(sitemapPaths.has(path), true, path);
    const catalog = actual('./lib/knowledge');
    assert.equal(catalog.hasPublishedKnowledgeSummary(catalog.getKnowledgePerson(slug)), published, path);
  }
});

test('indexable source records do not expose pending draft summaries through metadata', async () => {
  const catalog = actual('./lib/knowledge');
  const original = catalog.getKnowledgePerson('محمود-مسعود-شيبة');
  const draft = { ...original, editorialStatus: 'summary_pending', summary: 'UNREVIEWED_DRAFT_MUST_NOT_BE_EXPOSED' };
  const { knowledgeMetadata } = harness([], { knowledgeCatalog: { ...catalog, getKnowledgePerson: () => draft } });
  const metadata = await knowledgeMetadata('people', draft.slug);
  assert.notEqual(metadata.robots.index, false);
  assert.ok(!metadata.description.includes(draft.summary));
});
