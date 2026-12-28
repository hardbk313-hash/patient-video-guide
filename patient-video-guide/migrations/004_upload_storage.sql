alter table media_files add column if not exists storage_path text;
alter table media_files alter column bytes drop not null;
