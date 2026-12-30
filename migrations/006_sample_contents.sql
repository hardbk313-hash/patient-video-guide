-- Sample items for categories that otherwise start empty.
-- Stable ids and ON CONFLICT keep a rerun from duplicating rows.
-- Video and PDF bytes are attached later by the application seed.

insert into contents (
  id, category_id, department_id, title, description, sort_order, published,
  video_kind, video_file_id, video_url, pdf_kind, pdf_file_id, pdf_url
)
select
  'item-sample-mri',
  'cat-exam',
  dept.id,
  '（サンプル）MRI検査の流れ',
  'これはサンプル動画です。実際の説明は職員が登録します。',
  1,
  true,
  'upload',
  null,
  null,
  'none',
  null,
  null
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from categories where id = 'cat-exam')
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into contents (
  id, category_id, department_id, title, description, sort_order, published,
  video_kind, video_file_id, video_url, pdf_kind, pdf_file_id, pdf_url
)
select
  'item-sample-admission',
  'cat-admission',
  dept.id,
  '（サンプル）入院の持ち物と当日の流れ',
  'これはサンプル動画です。実際の説明は職員が登録します。',
  1,
  true,
  'upload',
  null,
  null,
  'none',
  null,
  null
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from categories where id = 'cat-admission')
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into contents (
  id, category_id, department_id, title, description, sort_order, published,
  video_kind, video_file_id, video_url, pdf_kind, pdf_file_id, pdf_url
)
select
  'item-sample-pdf',
  'cat-pdf',
  dept.id,
  '（サンプル）手術前後の注意点',
  'これはサンプル資料です。職員が差し替えるか削除してください。',
  1,
  true,
  'none',
  null,
  null,
  'upload',
  null,
  null
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from categories where id = 'cat-pdf')
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into faqs (id, department_id, question, answer, sort_order, published)
select
  'faq-sample-visit',
  dept.id,
  '（サンプル）面会時間は何時から何時までですか？',
  '面会時間は病院や病棟によって異なります。この回答はサンプルです。正確な時間は、病棟の職員に確認してください。',
  1,
  true
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into faqs (id, department_id, question, answer, sort_order, published)
select
  'faq-sample-belongings',
  dept.id,
  '（サンプル）入院のときに持っていくものは何ですか？',
  '持ち物は診療科や入院の内容によって変わります。この回答はサンプルです。必要なものは、案内された職員に確認してください。',
  2,
  true
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into faqs (id, department_id, question, answer, sort_order, published)
select
  'faq-sample-waiting',
  dept.id,
  '（サンプル）手術当日、家族はどこで待てばよいですか？',
  '待機場所は病院によって異なります。この回答はサンプルです。当日の案内は、受付または病棟の職員に確認してください。',
  3,
  true
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;

insert into faqs (id, department_id, question, answer, sort_order, published)
select
  'faq-sample-ask',
  dept.id,
  '（サンプル）わからないことがあったら、誰に聞けばよいですか？',
  'わからないことは、担当の看護師や受付の職員に尋ねてください。この回答はサンプルです。急ぎのときは、近くの職員にお声がけください。',
  4,
  true
from (
  select coalesce(
    (select department_id from contents where id = 'item-femur'),
    (select id from departments where id = 'dept-ortho'),
    (select id from departments order by sort_order, name, id limit 1)
  ) as id
) dept
where dept.id is not null
  and exists (select 1 from departments where id = dept.id)
on conflict (id) do nothing;
