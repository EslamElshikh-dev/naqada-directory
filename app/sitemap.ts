import { ownerActivityHref } from '@/lib/activity-path';
import type { MetadataRoute } from 'next';
import { canonicalLocalityName, categories, localities } from '@/lib/data';
import { getPublicBusinessCatalog } from '@/lib/curated-content';
import { getPublicCurated } from '@/lib/auth/moderator';
import { getPublicEditorialPosts, getPublicRoleModels } from '@/lib/article-content';
import { readArticleDocument } from '@/lib/article-document';
import { absoluteUrl } from '@/lib/site';
import { getVillageArticle } from '@/lib/village-articles';
import { activityLandings, getBusinessesForActivity } from '@/lib/activity-landings';
import { hasKnowledgePlaceDetails, indexableKnowledgePlaces, indexableKnowledgeHeritage, indexableKnowledgePeople, knowledgePlaceForLocality, publishedKnowledgePeopleForLocality, primaryKnowledgeContributor } from '@/lib/knowledge';
import { getPublishedOwnerListings } from '@/lib/owner-listings';
import { getHomeLastModified } from '@/lib/home-content';
import { localitiesWithPublicCounts } from '@/lib/public-localities';
import { roleModelsForLocality } from '@/lib/local-entity-links';

export const dynamic = 'force-dynamic';

const fallbackDate = new Date('2026-09-04T00:00:00.000Z');
const knowledgeDate = new Date('2026-10-20T00:00:00+03:00');
// The sparse-place reference notice changed with the indexing policy release.
const knowledgeReferenceDocumentDate = new Date('2026-12-04T00:00:00+03:00');
// Actual releases that changed initial document content and visible links.
// PR #225: server-rendered public directory documents; PR #226: entity discovery.
const publicDirectoryDocumentDate = new Date('2026-11-28T03:08:54.000Z');
const localEntityDocumentDate = new Date('2026-11-29T02:51:41.000Z');
const peopleDate = new Date(Math.max(knowledgeDate.getTime(), ...indexableKnowledgePeople.flatMap((person) => person.modifiedAt ? [Date.parse(person.modifiedAt)] : [])));

function latestDate(items: Array<{ checked: string | null }>, ...documentDates: Array<Date | string | undefined>) {
  const timestamps = [
    ...items.map((item) => item.checked ? Date.parse(item.checked) : Number.NaN),
    ...documentDates.map(value => value instanceof Date ? value.getTime() : value ? Date.parse(value) : Number.NaN),
  ].filter(Number.isFinite);
  return timestamps.length ? new Date(Math.max(...timestamps)) : fallbackDate;
}

function sitemapUrl(path = '') { return absoluteUrl(path); }

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [catalog, curatedArticles, curatedNews, ownerListings, roleModels, publicPosts] = await Promise.all([
    getPublicBusinessCatalog(), getPublicCurated('article'), getPublicCurated('news'), getPublishedOwnerListings(), getPublicRoleModels(), getPublicEditorialPosts(),
  ]);
  const businesses = catalog.businesses;
  const hiddenArticles = new Set(curatedArticles.filter((row) => row.status === 'hidden').map((row) => row.slug));
  const editorialPosts = publicPosts.filter((post) => !hiddenArticles.has(post.slug));
  const newArticles = curatedArticles.filter((row) => row.origin === 'original' && row.status === 'published' && !readArticleDocument(row.payload));
  const newNews = curatedNews.filter((row) => row.origin === 'original' && row.status === 'published');
  const latestBusinessDate = latestDate(businesses);
  const latestEditorialDate = editorialPosts.length ? new Date(Math.max(...editorialPosts.map((post) => Date.parse(post.modifiedAt)), ...newArticles.map((post) => Date.parse(post.updatedAt)))) : fallbackDate;
  const baseRoutes: Array<{ path: string; lastModified?: Date }> = [
    { path: '', lastModified: getHomeLastModified(editorialPosts, roleModels, businesses) },
    { path: '/directory', lastModified: latestDate(businesses, publicDirectoryDocumentDate) },
    { path: '/activities', lastModified: latestBusinessDate },
    { path: '/news' },
    { path: '/news/archive' },
    { path: '/jobs' },
    { path: '/blog', lastModified: latestEditorialDate },
    { path: '/role-models', lastModified: new Date(Math.max(Date.parse('2026-09-04'), ...roleModels.map((person) => Date.parse(person.modifiedAt)))) },
    { path: '/villages', lastModified: latestDate(businesses, localEntityDocumentDate) },
    { path: '/families' },
    { path: '/heritage' },
    { path: '/landmarks', lastModified: fallbackDate },
    { path: '/knowledge', lastModified: peopleDate },
    { path: '/knowledge/places', lastModified: knowledgeDate },
    { path: '/knowledge/people', lastModified: peopleDate },
    { path: '/knowledge/heritage', lastModified: knowledgeDate },
    { path: '/knowledge/references', lastModified: knowledgeDate },
    { path: '/knowledge/fieldwork', lastModified: knowledgeDate },
    { path: '/developer', lastModified: new Date('2026-09-24T00:00:00.000Z') },
    { path: `/contributors/${primaryKnowledgeContributor.slug}`, lastModified: knowledgeDate },
    { path: '/updates', lastModified: latestBusinessDate },
    { path: '/coverage', lastModified: latestBusinessDate },
    { path: '/emergency' },
    { path: '/about' },
    { path: '/install' },
  ];
  const indexableLocalities = localitiesWithPublicCounts(localities, businesses).filter((item) => item.name !== 'مركز نقادة' && (item.businessCount > 0 || Boolean(getVillageArticle(item.name))));
  const indexableActivities = activityLandings.filter((activity) => getBusinessesForActivity(activity, businesses).length >= 2);
  const indexableCategories = categories.filter((category) => businesses.some((business) => business.category === category.name));
  const comboCounts = new Map<string, { localitySlug: string; categorySlug: string; count: number; lastModified: Date }>();

  for (const business of businesses) {
    const locality = localities.find((item) => item.name === canonicalLocalityName(business.locality));
    const category = categories.find((item) => item.name === business.category);
    if (!locality || !category) continue;
    const key = `${locality.slug}::${category.slug}`;
    const current = comboCounts.get(key);
    const businessDate = business.checked ? new Date(business.checked) : fallbackDate;
    comboCounts.set(key, { localitySlug: locality.slug, categorySlug: category.slug, count: (current?.count || 0) + 1, lastModified: current && current.lastModified > businessDate ? current.lastModified : businessDate });
  }

  const localCategoryPages = [...comboCounts.values()].filter((item) => item.count >= 3);

  return [
    ...baseRoutes.map(({ path, lastModified }) => ({ url: sitemapUrl(path), ...(lastModified ? { lastModified } : {}) })),
    ...indexableKnowledgePlaces.map((item) => ({ url: sitemapUrl(`/knowledge/places/${encodeURIComponent(item.slug)}`), lastModified: hasKnowledgePlaceDetails(item) ? knowledgeDate : knowledgeReferenceDocumentDate })),
    ...indexableKnowledgePeople.map((item) => ({ url: sitemapUrl(`/knowledge/people/${encodeURIComponent(item.slug)}`), lastModified: item.modifiedAt ? new Date(item.modifiedAt) : knowledgeDate })),
    ...indexableKnowledgeHeritage.map((item) => ({ url: sitemapUrl(`/knowledge/heritage/${encodeURIComponent(item.slug)}`), lastModified: knowledgeDate })),
    ...editorialPosts.map((post) => ({ url: sitemapUrl(`/blog/${encodeURIComponent(post.slug)}`), lastModified: new Date(post.modifiedAt) })),
    ...newArticles.map((post) => ({ url: sitemapUrl(`/blog/${encodeURIComponent(post.slug)}`), lastModified: new Date(post.updatedAt) })),
    ...newNews.map((post) => ({ url: sitemapUrl(`/news/${encodeURIComponent(post.slug)}`), lastModified: new Date(post.updatedAt) })),
    ...roleModels.map((person) => ({ url: sitemapUrl('/role-models/' + encodeURIComponent(person.slug)), lastModified: latestDate([], person.modifiedAt, localEntityDocumentDate) })),
    ...indexableCategories.map((item) => ({ url: sitemapUrl(`/directory/${encodeURIComponent(item.slug)}`), lastModified: latestDate(businesses.filter((business) => business.category === item.name), publicDirectoryDocumentDate) })),
    ...indexableActivities.map((activity) => ({ url: sitemapUrl(`/activities/${encodeURIComponent(activity.slug)}`), lastModified: latestDate(getBusinessesForActivity(activity, businesses)) })),
    ...indexableLocalities.map((item) => {
      const article = getVillageArticle(item.name);
      const knowledgePlace = knowledgePlaceForLocality(item.name);
      const people = publishedKnowledgePeopleForLocality(knowledgePlace?.name || item.name);
      const stories = roleModelsForLocality(roleModels, item.name);
      return {
        url: sitemapUrl(`/villages/${encodeURIComponent(item.slug)}`),
        lastModified: latestDate(businesses.filter((business) => canonicalLocalityName(business.locality) === item.name),
          publicDirectoryDocumentDate, article?.modifiedAt,
          people.length || stories.length ? localEntityDocumentDate : undefined,
          ...people.map(person => person.modifiedAt), ...stories.map(person => person.modifiedAt)),
      };
    }),
    ...localCategoryPages.map((item) => ({ url: sitemapUrl(`/villages/${encodeURIComponent(item.localitySlug)}/${encodeURIComponent(item.categorySlug)}`), lastModified: latestDate([], item.lastModified, publicDirectoryDocumentDate) })),
    ...businesses.filter((item) => !item.id.startsWith('owner:')).map((item) => ({ url: sitemapUrl(`/listing/${encodeURIComponent(item.slug)}`), lastModified: item.checked ? new Date(item.checked) : fallbackDate })),
    ...ownerListings.filter(item => item.reviewed_at && item.copy_reviewed_at).map((item) => ({ url: sitemapUrl(ownerActivityHref(item)), lastModified: new Date(item.updated_at) })),
  ];
}
