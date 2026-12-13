import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const layout = read('app/layout.tsx');
const homepage = read('app/page.tsx');
const seoPriorities = read('lib/seo-priorities.ts');
const sitemap = read('app/sitemap.ts');
const robots = read('app/robots.ts');
const site = read('lib/site.ts');
const contribute = read('app/contribute/page.tsx');
const privacy = read('app/privacy/page.tsx');
const activities = read('app/activities/page.tsx');
const villages = read('app/villages/page.tsx');
const blog = read('app/blog/page.tsx');
const activityPage = read('app/activities/[slug]/page.tsx');
const activityData = read('lib/activity-landings.ts');
const listingPage = read('app/listing/[slug]/page.tsx');
const businesses05 = read('data/businesses-05.json');
const directoryPage = read('app/directory/public-document.tsx');
const directoryExplorer = read('components/directory-explorer.tsx');
const globalNotFound = read('app/global-not-found.tsx');
const nextConfig = read('next.config.ts');
const knowledge = read('lib/knowledge.ts');
const dataSource = read('lib/data.ts');
const knowledgePlacePage = read('app/knowledge/places/[slug]/page.tsx');
const villagePage = read('app/villages/[slug]/public-document.tsx');
const villageCategoryPage = read('app/villages/[slug]/[category]/public-document.tsx');
const villageArticleIndex = read('lib/village-articles/index.ts');

const officialOrigin = 'https://naqada-directory.vercel.app';
const verificationToken = 'a5AfDDI67VsUYxqSvx00gPy5bqSb1V9YoZ1DX8-GkxY';

test('official default origin and Search Console verification stay pinned', () => {
  assert.ok(site.includes(` : '${officialOrigin}'`));
  assert.ok(site.includes('url: siteOrigin'));
  assert.ok(site.includes('NEXT_PUBLIC_SITE_URL'));
  assert.ok(layout.includes(verificationToken));
  assert.ok(layout.includes('<html lang="ar-EG"'));
});

test('indexable pages expose unrestricted Google preview directives', () => {
  for (const source of [layout, site]) {
    assert.ok(source.includes("'max-image-preview': 'large'"));
    assert.ok(source.includes("'max-snippet': -1"));
    assert.ok(source.includes("'max-video-preview': -1"));
  }
  assert.ok(site.includes('robots: robots ?? defaultIndexRobots'));
  assert.ok(!layout.includes('index: true'));
  assert.ok(!site.includes('index: true'));
});

test('canonical URLs match the trailing-slash production URL shape', () => {
  assert.ok(site.includes('export function canonicalPath'));
  assert.ok(site.includes("return `${normalizedPath.replace(/\\/+$/, '')}/`;"));
  assert.ok(site.includes('alternates: { canonical: normalizedPath }'));
  assert.ok(activityPage.includes('const pageUrl = `${siteConfig.url}/activities/${encodeURIComponent(activity.slug)}/`;'));
  assert.ok(layout.includes("const homeUrl = absoluteUrl('/');"));
  assert.ok(listingPage.includes('const canonicalUrl = absoluteUrl(`/listing/${encodeURIComponent(listing.slug)}`);'));
});

test('global 404 metadata is isolated from indexable page metadata', () => {
  assert.ok(nextConfig.includes('globalNotFound: true'));
  assert.ok(globalNotFound.includes("title: { absolute: 'الصفحة غير موجودة | دليل نقادة' }"));
  assert.ok(globalNotFound.includes('robots: { index: false, follow: true }'));
  assert.ok(globalNotFound.includes('alternates: { canonical: null }'));
});

test('robots.txt stays crawlable and points at the canonical sitemap', () => {
  assert.ok(robots.includes("allow: ['/'"));
  assert.ok(robots.includes('`${siteConfig.url}/sitemap.xml`'));
});

test('utility workflows are noindex-follow and excluded from the sitemap', () => {
  for (const source of [contribute, privacy]) {
    assert.ok(source.includes('index: false'));
    assert.ok(source.includes('follow: true'));
  }
  assert.ok(!sitemap.includes("{ path: '/contribute'"));
  assert.ok(!sitemap.includes("{ path: '/privacy'"));
});

test('sitemap remains focused on canonical content collections and listings', () => {
  assert.ok(sitemap.includes('...indexableCategories.map'));
  assert.ok(sitemap.includes('indexableActivities'));
  assert.ok(sitemap.includes('getBusinessesForActivity(activity, businesses).length >= 2'));
  assert.ok(sitemap.includes('...indexableLocalities.map'));
  assert.ok(sitemap.includes('item.count >= 3'));
  assert.ok(sitemap.includes("...businesses.filter((item) => !item.id.startsWith('owner:')).map"));
  assert.ok(sitemap.includes('...indexableKnowledgePlaces.map'));
});

test('reference place completeness is separate from technical indexability', () => {
  assert.ok(knowledge.includes('export function isKnowledgePlaceIndexable'));
  assert.ok(knowledge.includes('export const indexableKnowledgePlaces'));
  assert.ok(knowledge.includes('export function hasKnowledgePlaceDetails'));
  assert.ok(knowledgePlacePage.includes('robots: { index: false, follow: true }'));
  assert.ok(knowledgePlacePage.includes('سجل مرجعي قابل للاستكمال'));
  assert.ok(!knowledgePlacePage.includes('لن تدخل نتائج البحث'));
});

test('directory pagination has server state and crawlable links', () => {
  assert.ok(directoryPage.includes('searchParams: Promise<DirectorySearchParams>'));
  assert.ok(directoryPage.includes('initialPage={state.page}'));
  assert.ok(directoryPage.includes('pagination: hasFilters ? undefined'));
  assert.ok(directoryExplorer.includes('className="pagination__link"'));
  assert.ok(directoryExplorer.includes('rel="next"'));
  assert.ok(directoryExplorer.includes("params.set('page', String(targetPage))"));
});

test('retired duplicate listing URLs permanently redirect to their canonical records', () => {
  for (const slug of [
    'ورشه-الاخوه-الثلاثه-طريق-اسمنت-بشلاو',
    'ستديو-البرنس-طريق-بشلاو-دراو',
    'حضانه-المهندس-عبدالصبور-سمري-طريق-بشلاو-دراو',
  ]) {
    assert.ok(dataSource.includes(slug));
  }
  assert.ok(dataSource.includes('export function getCanonicalBusinessSlugAlias'));
  assert.ok(listingPage.includes('permanentRedirect(`/listing/${encodeURIComponent(canonicalAlias)}/`)'));
});

test('search landing pages connect activity intent to published business names', () => {
  assert.ok(activities.includes('buildPageMetadata({'));
  assert.ok(activities.includes("path: '/activities/'"));
  assert.ok(activities.includes("title: 'دليل خدمات وأنشطة نقادة | صيدليات وأطباء ومدارس ومطاعم'"));
  assert.ok(activities.includes('دليل خدمات وأنشطة <em>نقادة</em>'));
  assert.ok(activities.includes('activityLandings.map'));
  assert.ok(activityPage.includes("export const revalidate = 3600"));
  assert.ok(activityPage.includes("'@type': 'ItemList'"));
  assert.ok(activityPage.includes('activityKeywords(activity.name, activity.searchLabel)'));
  assert.ok(activityPage.includes('<h2>دليل {activity.name}: الأسماء والعناوين</h2>'));
  assert.ok(activityData.includes("name: 'صيدليات نقادة'"));
  assert.ok(activityData.includes("name: 'مدارس ومعاهد نقادة'"));
  assert.ok(activityData.includes("name: 'محلات وأسواق نقادة'"));
  assert.ok(activityData.includes("name: 'نظارات وبصريات في نقادة'"));
  assert.ok(listingPage.includes('businessSummary({ ...listing, locality })'));
  assert.ok(listingPage.includes('title: `${listing.name} في ${locality}`'));
});

test('villages hub owns generic village-directory intent', () => {
  assert.ok(villages.includes('buildPageMetadata({'));
  assert.ok(villages.includes("path: '/villages/'"));
  assert.ok(villages.includes("title: 'دليل قرى ونجوع نقادة | القرى والعزب والخدمات'"));
  assert.ok(villages.includes('دليل قرى ونجوع <em>نقادة</em>'));
  assert.ok(villages.includes('name: `دليل ${item.name}`'));
  assert.ok(villages.includes('دليل بشلاو ودليل الأوسط قمولا'));
});

test('hub pages emit page-specific Open Graph and Twitter metadata', () => {
  for (const source of [activities, villages]) {
    assert.ok(source.includes('buildPageMetadata({'));
  }
  assert.ok(site.includes('openGraph: {'));
  assert.ok(site.includes('twitter: {'));
  assert.ok(site.includes('title,'));
  assert.ok(site.includes('description,'));
});

test('homepage routes priority locality and service intent to canonical landing pages', () => {
  assert.ok(homepage.includes("import { priorityActivityNames, priorityLocalityNames } from '@/lib/seo-priorities'"));
  assert.ok(seoPriorities.includes("const priorityLocalityNames = ['بشلاو', 'الأوسط قمولا', 'طوخ', 'الخطارة', 'دنفيق'];"));
  assert.ok(seoPriorities.includes("const priorityActivityNames = ['صيدليات نقادة', 'أطباء وعيادات نقادة', 'مدارس ومعاهد نقادة', 'مطاعم ومقاهي نقادة', 'محلات وأسواق نقادة'];"));
  assert.ok(homepage.includes('<strong>دليل {item.name}</strong>'));
  assert.ok(homepage.includes('صيدليات وأطباء ومدارس ومطاعم ومحلات في نقادة'));
  assert.ok(homepage.includes('href={`/activities/${activity.slug}`}'));
  assert.ok(homepage.includes('href={`/villages/${item.slug}`}'));
});

test('homepage editorial preview uses real blog posts instead of village directory pages', () => {
  assert.ok(homepage.includes("getPublicEditorialPosts"));
  assert.ok(homepage.includes('const featuredArticles = allEditorialPosts.slice(0, 4);'));
  assert.ok(homepage.includes('href={`/blog/${article.slug}`}'));
  assert.ok(!homepage.includes('getVillageArticle'));
  assert.ok(!homepage.includes('villageArticles.slice(0, 4)'));
});

test('village pages explicitly own directory and locality search intent', () => {
  assert.ok(villageArticleIndex.includes('function strengthenDirectoryIntent'));
  assert.ok(villageArticleIndex.includes('`دليل ${locality}`'));
  assert.ok(villageArticleIndex.includes('`${locality} نقادة`'));
  assert.ok(villageArticleIndex.includes('`خدمات ${locality}`'));
  assert.ok(villageArticleIndex.includes('`أنشطة ${locality}`'));
  assert.ok(villageArticleIndex.includes('seoTitle: `دليل ${locality} في نقادة | خدمات وأنشطة ${locality} | دليل نقادة`'));
});

test('blog schema contains editorial posts only and routes directory intent to villages', () => {
  assert.ok(blog.includes('const totalPosts = displayPosts.length + originalPosts.length;'));
  assert.ok(blog.includes('blogPost: [...displayPosts.map'));
  assert.ok(blog.includes('...originalPosts.map'));
  assert.ok(!blog.includes('...villageArticles.map'));
  assert.ok(blog.includes('عبارة «دليل + اسم القرية» مملوكة لصفحة القرية نفسها'));
  assert.ok(blog.includes('دليل بشلاو'));
  assert.match(blog, /<Link\b[^>]*\bhref="\/villages"/);
});

test('listing SEO keyword routing only rewrites nursery intent', () => {
  assert.ok(businesses05.includes('"مطور اندرويد نقادة"'));
  assert.ok(listingPage.includes("const isNurseryKeyword = /حضان|أطفال|رياض/.test(keyword);"));
  assert.ok(listingPage.includes("if (!isNurseryKeyword) return { searchTerm: keyword, isLocal: false };"));
  assert.ok(listingPage.includes('const { searchTerm, isLocal } = resolveSeoKeywordSearch(keyword);'));
  assert.ok(!listingPage.includes("const isLocal = keyword.includes('الخطارة');\n            const searchTerm = keyword === 'حضانة' || keyword.includes('نقادة') || isLocal"));
});

test('legacy village names redirect with header-safe canonical URLs', () => {
  for (const source of [villagePage, villageCategoryPage]) {
    assert.ok(source.includes('getCanonicalLocalitySlugAlias'));
    assert.ok(source.includes('encodeURIComponent(canonicalAlias)'));
  }
});

test('WebSite declares the real directory search without promising a Google sitelinks box', () => {
  assert.ok(layout.includes("'@type': 'SearchAction'"));
  assert.ok(layout.includes('/directory/?q={search_term_string}'));
});
