export const INIT_MIGRATION_NAME = "001_init.sql";
export const STAFF_AUTH_MIGRATION_NAME = "002_staff_auth.sql";
export const VIEW_COUNT_MIGRATION_NAME = "003_view_count.sql";
export const UPLOAD_STORAGE_MIGRATION_NAME = "004_upload_storage.sql";
export const FAQ_DEPARTMENT_MIGRATION_NAME = "005_faq_department.sql";
export const SAMPLE_CONTENTS_MIGRATION_NAME = "006_sample_contents.sql";
export const FAQ_DEPARTMENT_SQL = `
insert into departments (id, name, sort_order)
select 'dept-unassigned', '未分類', 9999
where exists (select 1 from faqs where department_id is null)
  and not exists (select 1 from departments)
on conflict (id) do nothing;

update faqs
set department_id = (
  select d.id
  from departments d
  order by d.sort_order, d.name, d.id
  limit 1
)
where department_id is null;

alter table faqs alter column department_id set not null;

create index if not exists faqs_department_idx on faqs (department_id, sort_order);
`;
export const UPLOAD_STORAGE_SQL = `
alter table media_files add column if not exists storage_path text;
alter table media_files alter column bytes drop not null;
`;
export const VIEW_COUNT_SQL = `
alter table contents add column if not exists view_count integer not null default 0;

create table if not exists content_view_visits (
  item_id text not null,
  visit_id text not null,
  created_at timestamptz not null default now(),
  primary key (item_id, visit_id)
);
`;

export const STAFF_AUTH_SQL = `
create table if not exists staff_password (
  id integer primary key,
  salt text not null,
  hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists staff_sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);
`;

export const INIT_SQL = `
create table if not exists app_kv (
  key text primary key,
  value text not null
);

create table if not exists categories (
  id text primary key,
  slug text not null unique,
  name text not null,
  kind text not null,
  sort_order integer not null default 0
);

create table if not exists departments (
  id text primary key,
  name text not null,
  sort_order integer not null default 0
);

create table if not exists media_files (
  id text primary key,
  filename text not null,
  mime text not null,
  size integer not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists contents (
  id text primary key,
  category_id text not null references categories(id),
  department_id text not null references departments(id),
  title text not null,
  description text not null default '',
  sort_order integer not null default 0,
  published boolean not null default false,
  video_kind text not null default 'none',
  video_file_id text references media_files(id),
  video_url text,
  pdf_kind text not null default 'none',
  pdf_file_id text references media_files(id),
  pdf_url text,
  updated_at timestamptz not null default now()
);

create table if not exists faqs (
  id text primary key,
  department_id text references departments(id),
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  published boolean not null default false
);

create index if not exists contents_category_idx on contents (category_id, department_id, sort_order);
create index if not exists faqs_sort_idx on faqs (sort_order);

insert into categories (id, slug, name, kind, sort_order) values
  ('cat-surgery', 'surgery', '手術の説明動画', 'video', 1),
  ('cat-exam', 'exam', '検査の説明動画', 'video', 2),
  ('cat-admission', 'admission', '入院案内の動画', 'video', 3),
  ('cat-pdf', 'pdf', '説明の資料（PDF）', 'pdf', 4),
  ('cat-faq', 'faq', 'よくある質問', 'faq', 5)
on conflict (id) do nothing;

insert into departments (id, name, sort_order) values
  ('dept-ortho', '整形外科', 1)
on conflict (id) do nothing;

insert into contents (
  id, category_id, department_id, title, description, sort_order, published,
  video_kind, video_file_id, video_url, pdf_kind, pdf_file_id, pdf_url
) values (
  'item-femur',
  'cat-surgery',
  'dept-ortho',
  '大腿骨近位部骨折の治療',
  '手術の流れと、手術の前後に気をつけることを説明します。',
  1,
  true,
  'upload',
  null,
  null,
  'none',
  null,
  null
)
on conflict (id) do nothing;
`;

export const SAMPLE_CONTENTS_SQL = `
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
`;
