import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const base = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const origin = 'https://naqada-directory.vercel.app';
const reviews = JSON.parse(readFileSync(new URL('../data/knowledge/people-editorial.json', import.meta.url)));
const records = ['01', '02', '03'].flatMap(part => JSON.parse(readFileSync(new URL('../data/knowledge/people-' + part + '.json', import.meta.url))));
const published = records.filter(record => reviews[record.id]?.editorialStatus === 'published');
const mainDocument = html => html.match(/<main\b[^>]*\bid="main-content"[^>]*>([\s\S]*?)<\/main>/)?.[1] || '';
const normalizedPath = href => decodeURIComponent(new URL(href, origin).pathname).replace(/\/$/, '') || '/';
const links = html => new Set([...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => normalizedPath(match[1].replaceAll('&amp;', '&'))));
const schemas = html => [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
async function page(path) {
  const response = await fetch(new URL(path, base), { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, path);
  const html = await response.text();
  const canonical = html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  assert.equal(decodeURIComponent(canonical || ''), decodeURIComponent(new URL(path, origin).href), path);
  const main = mainDocument(html);
  assert.ok(main, 'Missing initial main: ' + path);
  assert.equal((main.match(/<h1\b/g) || []).length, 1, path);
  const robots = [...html.matchAll(/<meta\b[^>]*name="(?:robots|googlebot)"[^>]*content="([^"]+)"/g)].map(match => match[1]).join(',') + ',' + (response.headers.get('x-robots-tag') || '');
  return { path, main, links: links(main), schemas: schemas(main), noindex: /\bnoindex\b/i.test(robots), html };
}
const [home, people, villages, stories, sitemapResponse] = await Promise.all([page('/'), page('/knowledge/people/'), page('/villages/'), page('/role-models/'), fetch(base + '/sitemap.xml')]);
assert.equal(sitemapResponse.status, 200);
const sitemap = await sitemapResponse.text();
const sitemapPaths = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => normalizedPath(match[1])));
for (const hub of [home, people, villages, stories]) assert.equal(hub.noindex, false, hub.path);
for (const path of ['/knowledge/people/', '/knowledge/places/', '/role-models/', '/villages/']) assert.ok(home.links.has(normalizedPath(path)), path);
const storyCollection = stories.schemas.find(item => item['@type'] === 'CollectionPage');
const storyEntries = storyCollection.mainEntity.itemListElement;
for (const story of storyEntries) assert.ok(home.links.has(normalizedPath(story.url)), 'Published story not linked in homepage main HTML: ' + story.name);
const peopleCollection = people.schemas.find(item => item['@type'] === 'CollectionPage');
assert.equal(peopleCollection.mainEntity.numberOfItems, records.length);
const biographyResults = [];
for (const record of published) {
  const path = '/knowledge/people/' + encodeURIComponent(record.slug) + '/';
  const biography = await page(path);
  assert.equal(biography.noindex, false, path);
  assert.ok(home.links.has(normalizedPath(path)), path);
  assert.ok(people.links.has(normalizedPath(path)), path);
  assert.ok(sitemapPaths.has(normalizedPath(path)), path);
  const entityPage = biography.schemas.find(item => item['@type'] === 'WebPage' && item.mainEntity?.['@type'] === 'Person');
  assert.equal(entityPage?.mainEntity?.name, record.name);
  for (const source of reviews[record.id].sourceReferences) assert.ok(biography.html.includes(source.title), source.title);
  biographyResults.push({ path: decodeURIComponent(path), name: record.name, status: 200, noindex: false, homepageLink: true, sitemap: true });
}
const pendingRecords = records.filter(record => reviews[record.id]?.editorialStatus !== 'published');
assert.ok(pendingRecords.length, 'Source-only references remain distinct from reviewed biographies');
assert.ok(pendingRecords.some(record => record.id === 'person-012'), 'The unapproved biography must remain pending');
assert.ok(pendingRecords.some(record => record.id === 'person-057'), 'The duplicate record must remain pending');
for (const pending of pendingRecords) {
  const pendingPath = '/knowledge/people/' + encodeURIComponent(pending.id === 'person-057' ? 'دسوقي-الخطاري-فن-الواو' : pending.slug) + '/';
  const reference = await page(pendingPath);
  assert.equal(reference.noindex, false, 'Confirmed source references are indexable: ' + pending.id);
  assert.ok(sitemapPaths.has(normalizedPath(pendingPath)), 'Confirmed reference missing from sitemap: ' + pending.id);
  assert.ok(people.links.has(normalizedPath(pendingPath)), 'Reference missing from its hub: ' + pending.id);
  assert.ok(!reference.schemas.some(item => item['@type'] === 'WebPage' && item.mainEntity?.['@type'] === 'Person'), 'Reference must not claim a reviewed biography: ' + pending.id);
}
const villagesCollection = villages.schemas.find(item => item['@type'] === 'CollectionPage');
const localityEntries = villagesCollection.mainEntity.itemListElement;
const localities = [];
for (let index = 0; index < localityEntries.length; index += 4) {
  const batch = await Promise.all(localityEntries.slice(index, index + 4).map(async item => {
    const path = new URL(item.url).pathname;
    assert.ok(villages.links.has(normalizedPath(path)), 'Locality missing from initial hub HTML: ' + item.name);
    const document = await page(path);
    assert.equal(document.noindex, !sitemapPaths.has(normalizedPath(path)), 'Locality robots and sitemap disagree: ' + item.name);
    return { name: item.name, path: decodeURIComponent(path), status: 200, noindex: document.noindex, sitemap: sitemapPaths.has(normalizedPath(path)) };
  }));
  localities.push(...batch);
}
const bashlaw = await page('/villages/بشلاو/');
const bashlawStories = [];
for (const slug of ['ahmed-sayed-ahmed-farrag', 'aya-refai-abdelshafi']) {
  const story = storyEntries.find(item => normalizedPath(item.url) === '/role-models/' + slug);
  if (!story) continue; // Respect an intentional withdrawal through the editor.
  const storyPath = normalizedPath(story.url);
  assert.ok(bashlaw.links.has(storyPath), 'Explicit locality must link its published story: ' + slug);
  const anchor = [...bashlaw.main.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)].find(match => normalizedPath(match[1]) === storyPath);
  assert.ok(anchor, 'The locality discovery link must be an HTML anchor: ' + slug);
  assert.doesNotMatch(anchor[0], /\brel="[^"]*\bnofollow\b/i, 'Locality discovery must allow following: ' + slug);
  const article = await page(new URL(story.url).pathname);
  assert.equal(article.noindex, false, slug);
  assert.ok(sitemapPaths.has(storyPath), 'Published story must remain in the sitemap: ' + slug);
  assert.ok(article.links.has(normalizedPath('/villages/بشلاو/')), 'Story must link its explicit locality');
  bashlawStories.push(slug);
}
console.log(JSON.stringify({ checked: 'public entity discovery and technical indexability; not Google indexing', homepageStoryLinks: storyEntries.length, bashlawStories, sourceReviewedBiographies: biographyResults, sourceReferencesIndexable: pendingRecords.length, editorialStatePreserved: true, localityPages: localities.length, localityIndexable: localities.filter(item => !item.noindex).length, localities, }, null, 2));

