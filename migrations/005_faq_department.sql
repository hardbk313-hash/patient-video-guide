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
