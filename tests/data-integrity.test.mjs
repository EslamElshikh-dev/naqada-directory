import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const dataDirectory = new URL('../data/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, dataDirectory), 'utf8'));
const loadJsonFile = (name) => JSON.parse(readFileSync(new URL(name, dataDirectory), 'utf8'));

const businessFiles = readdirSync(dataDirectory)
  .filter((name) => /^businesses-\d+\.json$/.test(name))
  .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));

const catalog = load('catalog');
const businesses = businessFiles.flatMap(loadJsonFile);
const localities = load('localities');
const families = load('families');
const people = load('people');
const landmarks = load('landmarks');

const canonicalLocality = (value) => {
  const raw = value?.trim() || 'مركز نقادة';
  return raw.split('/')[0]?.trim() || raw;
};

const mergedLocality = (value) => ({
  'كوم الضبع': 'نجع كوم الضبع',
  'شرق الترعة': 'نجع شرق الترعة',
}[canonicalLocality(value)] || canonicalLocality(value));

test('all published business shards are discovered automatically', () => {
  assert.ok(businessFiles.length > 0, 'expected at least one businesses-NN.json shard');
  assert.equal(businesses.length, catalog.meta.businessCount);
});

test('published datasets match the declared catalog totals', () => {
  assert.equal(localities.length, catalog.meta.localityCount);
  assert.equal(families.length, catalog.meta.familyCount);
  assert.equal(people.length, catalog.meta.peopleCount);
  assert.equal(landmarks.length, catalog.meta.landmarkCount);
});

test('business identifiers, public slugs, and publication states are safe', () => {
  assert.equal(new Set(businesses.map((item) => item.id)).size, businesses.length);
  assert.equal(new Set(businesses.map((item) => item.slug)).size, businesses.length);

  const allowedStatuses = new Set(['ready', 'ready_with_caution']);
  const allowedVerificationGrades = new Set(['A', 'A-', 'B+', 'B']);
  const unexpectedStatuses = [...new Set(
    businesses.map((item) => item.status).filter((status) => !allowedStatuses.has(status)),
  )];
  const unexpectedVerificationGrades = [...new Set(
    businesses.map((item) => item.verification).filter((grade) => !allowedVerificationGrades.has(grade)),
  )];

  assert.deepEqual(unexpectedStatuses, [], `unexpected public business statuses: ${unexpectedStatuses.join(', ')}`);
  assert.deepEqual(
    unexpectedVerificationGrades,
    [],
    `unexpected public business verification grades: ${unexpectedVerificationGrades.join(', ')}`,
  );
});

test('a named business and public phone resolve to one canonical listing', () => {
  const normalizeIdentity = (value) => value
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();
  const identities = businesses
    .filter((item) => item.phone)
    .map((item) => `${normalizeIdentity(item.name)}|${item.phone.replace(/\D/g, '')}`);

  assert.equal(new Set(identities).size, identities.length);
});

test('catalog category definitions cover every published business', () => {
  const declaredCategories = new Set(catalog.categoryCounts.map((item) => item.name));
  const publishedCategories = new Set(businesses.map((item) => item.category));
  const missingCategories = [...publishedCategories].filter((name) => !declaredCategories.has(name));

  assert.deepEqual(missingCategories, []);
  assert.equal(
    [...publishedCategories].reduce(
      (sum, category) => sum + businesses.filter((item) => item.category === category).length,
      0,
    ),
    businesses.length,
  );
});

test('nested activity localities collapse to one canonical route name', () => {
  const nested = businesses.filter((item) => item.locality?.includes('/'));
  assert.ok(nested.length > 0, 'expected at least one nested locality fixture');
  assert.ok(nested.every((item) => !canonicalLocality(item.locality).includes('/')));
  assert.ok(nested.every((item) => canonicalLocality(item.locality).length > 0));
});

test('canonical locality normalization preserves all published businesses', () => {
  const canonicalCounts = new Map();
  for (const business of businesses) {
    const locality = canonicalLocality(business.locality);
    canonicalCounts.set(locality, (canonicalCounts.get(locality) || 0) + 1);
  }
  const canonicalTotal = [...canonicalCounts.values()].reduce((sum, count) => sum + count, 0);
  assert.equal(canonicalTotal, businesses.length);
});

test('known locality naming variants resolve to one canonical place', () => {
  assert.equal(mergedLocality('كوم الضبع'), 'نجع كوم الضبع');
  assert.equal(mergedLocality('شرق الترعة'), 'نجع شرق الترعة');
});

test('restricted review states and grade C are absent from public records', () => {
  const publicRecords = [...families, ...people, ...landmarks];
  assert.ok(publicRecords.every((item) => !['manual_review', 'official_review', 'research_only'].includes(item.status)));
  assert.ok(publicRecords.every((item) => item.grade !== 'C'));
});

test('web source links use https', () => {
  const references = [
    ...businesses.flatMap((item) => [item.mapsUrl].filter(Boolean)),
    ...localities.flatMap((item) => [item.source].filter(Boolean)),
    ...families.flatMap((item) => [item.source1, item.source2].filter(Boolean)),
    ...people.flatMap((item) => [item.source1, item.source2].filter(Boolean)),
    ...landmarks.flatMap((item) => [item.source1, item.source2].filter(Boolean)),
  ];
  const webUrls = references.filter((url) => /^https?:\/\//.test(url));
  assert.ok(webUrls.length > 0);
  assert.ok(webUrls.every((url) => url.startsWith('https://')));
});

test('source category and locality totals track every imported business shard', () => {
  for (const field of ['category', 'locality']) {
    const groups = catalog[field + 'Counts'];
    assert.equal(groups.reduce((sum, item) => sum + item.count, 0), businesses.length);
    for (const group of groups) {
      assert.equal(group.count, businesses.filter(item => item[field] === group.name).length, group.name);
    }
  }
});
