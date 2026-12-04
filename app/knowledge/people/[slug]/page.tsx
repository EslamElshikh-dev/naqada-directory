import '@/app/route-styles/knowledge-people-slug.css';
import type { Metadata } from 'next';
import { absoluteUrl, buildPageMetadata, jsonLdStringify } from '@/lib/site';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { KnowledgeSectionNav } from '@/components/knowledge-section-nav';
import { RelatedKnowledge } from '@/components/related-knowledge';
import { getKnowledgePerson, hasPublishedKnowledgeSummary, isKnowledgeRecordIndexable, knowledgeAttribution, knowledgePeople, sourceById } from '@/lib/knowledge';
import styles from '../../knowledge.module.css';
import v3Styles from '../../knowledge-v3.module.css';

type Props={params:Promise<{slug:string}>};
export function generateStaticParams(){return knowledgePeople.map((item)=>({slug:item.slug}));}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const person = getKnowledgePerson(slug);
  if (!person) return { robots: { index: false, follow: true }, alternates: { canonical: null } };
  return buildPageMetadata({
    title: `${person.name} — أعلام نقادة`,
    description: hasPublishedKnowledgeSummary(person) ? person.summary : `سجل ${person.name} كما ورد في المصدر المرجعي لموسوعة دليل نقادة.`,
    path: `/knowledge/people/${encodeURIComponent(person.slug)}`,
    ...(!isKnowledgeRecordIndexable(person) ? { robots: { index: false, follow: true } } : {}),
  });
}

export default async function PersonPage({params}:Props){
  const {slug}=await params;
  const person=getKnowledgePerson(slug);
  if(!person)notFound();
  const source=sourceById(person.sourceId);
  const published=hasPublishedKnowledgeSummary(person);
  const url=absoluteUrl(`/knowledge/people/${encodeURIComponent(person.slug)}`);
  const schema=published?{
    '@context':'https://schema.org',
    '@type':'WebPage',
    '@id':url+'#webpage',
    url,
    name:`${person.name} — أعلام نقادة`,
    description:person.summary,
    inLanguage:'ar-EG',
    isPartOf:{'@id':absoluteUrl('/')+'#website'},
    ...(person.modifiedAt?{dateModified:person.modifiedAt}:{}),
    citation:person.sourceReferences?.map((reference)=>reference.url),
    mainEntity:{'@type':'Person','@id':url+'#person',name:person.name,alternateName:person.alternateNames,description:person.summary,url},
  }:null;

  return <main id="main-content" className="page-main">
    <div className={`shell ${v3Styles.navWrap}`}><KnowledgeSectionNav current="people" /></div>
    <div className={`shell ${styles.wrap} ${styles.detail}`}>
      <Link prefetch={false} className={styles.back} href="/knowledge/people">← أعلام نقادة</Link>
      <article className={styles.detailCard}>
        <span className={styles.eyebrow}>{person.group} · مؤكد من المصدر</span>
        <h1>{person.name}</h1>
        {published ? <>
          <p>{person.summary}</p>
          {person.sections?.map((section)=><section key={section.heading}><h2>{section.heading}</h2>{section.paragraphs.map((paragraph)=><p key={paragraph}>{paragraph}</p>)}</section>)}
        </> : <p>هذا السجل يثبت ورود الاسم والتصنيفات المرفقة في المصدر. لا تُستنتج منه صلة عائلية أو نسب أو سيرة موسعة إلا بمصدر صريح إضافي.</p>}
        <div className={styles.tags}>{person.professionTags.map((tag)=><span className={styles.tag} key={tag}>{tag}</span>)}{person.placeTags.map((tag)=><span className={styles.tag} key={tag}>{tag}</span>)}</div>
        <div className={styles.sourceBox}><strong>الإسناد</strong><p>{knowledgeAttribution(person.contributorId)}</p><small>المصدر: {source?.title || 'مصدر موسوعة نقادة'}{source?.year ? ` · ${source.year}` : ''}</small></div>
        {published && person.sourceReferences?.length ? <section className={styles.sourceBox}><h2>مصادر النبذة</h2><ul>{person.sourceReferences.map((reference)=><li key={reference.url}><a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.title}</a></li>)}</ul>{person.modifiedAt?<small>مراجعة النبذة: <time dateTime={person.modifiedAt}>{person.modifiedAt}</time></small>:null}</section>:null}
        <RelatedKnowledge kind="person" item={person} />
      </article>
    </div>
    {schema?<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLdStringify(schema)}}/>:null}
  </main>;
}

export const revalidate = 86400;
