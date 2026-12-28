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
