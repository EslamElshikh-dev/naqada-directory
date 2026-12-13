import test from 'node:test';
import assert from 'node:assert/strict';
import { readFeed } from '../supabase/functions/naqada-jobs/rss.ts';
import { dedupeJobs } from '../supabase/functions/naqada-jobs/job-dedupe.ts';

test('generic RSS descriptions cannot turn news into job adverts', () => {
  const read = title => readFeed(`<rss><item><title>${title}</title><description>أحدث وظائف الصعيد</description>
    <link>https://example.org/post</link><pubDate>Sat, 12 Dec 2026 08:00:00 GMT</pubDate></item></rss>`,
    'أخبار', Date.parse('2026-12-13'));
  for (const title of ['الأوراق المطلوبة للتقديم على عداد بقنا', 'ضبط مطلوبين لتنفيذ أحكام في نقادة',
    'ملتقى التوظيف في قنا', 'ملتقى التوظيف يتيح فرص عمل جديدة في الأقصر',
    'فتاة تستعيد وظائف وجمال أسنانها بعد عملية ناجحة في إسنا', 'خطة لتوفير فرص عمل في الأقصر']) assert.equal(read(title).length, 0);
  assert.equal(read('العمل تعلن عن وظائف جديدة بمستشفيات في الأقصر').length, 1);
  assert.equal(read('وزارة العمل تعلن فرص عمل جديدة في مجال طب وجراحة العيون بالأقصر').length, 1);
});

test('identical Jobs Arab copies in one Cairo day do not hide different roles or employers', () => {
  const base = { title: 'مدرس مساعد لمادة الرياضيات', organization: 'confidential', locality: 'قنا',
    governorate: 'قنا', source_name: 'وظائف العرب', source_url: 'https://www.jobs-arab.com/eg/jobs/1/',
    source_published_at: '2026-12-01T23:00:05.817Z',
    description: 'تعلن الجهة عن فتح باب التقديم لمدرسي الحصة في مادة الرياضيات لمرحلة التعليم الأساسي في محافظة قنا' };
  const copy = { ...base, source_url: 'https://www.jobs-arab.com/eg/jobs/2/', source_published_at: '2026-12-02T00:31:33Z' };
  assert.equal(dedupeJobs([base, copy]).length, 1);
  assert.equal(dedupeJobs([copy], [base]).length, 0);
  for (const change of [{ locality: 'نقادة' }, { organization: 'مدرسة محلية' }, { description: copy.description + ' مساءً' },
    { source_published_at: '2026-12-03T04:00:00Z' }, { source_name: 'مصدر آخر' }]) {
    assert.equal(dedupeJobs([base, { ...copy, ...change }]).length, 2);
  }
});
