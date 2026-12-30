import { sql } from "./db";
import { ensureSeedMedia } from "./seed";
import type { Catalog, Category, CategoryKind, ContentItem, Department, FaqItem, MediaKind } from "./types";

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  kind: CategoryKind;
  sort_order: number;
  published_count: string | number;
};
type DepartmentRow = { id: string; name: string; sort_order: number };
type ContentRow = {
  id: string;
  category_id: string;
  department_id: string;
  title: string;
  description: string;
  sort_order: number;
  published: boolean;
  video_kind: MediaKind;
  video_file_id: string | null;
  video_url: string | null;
  video_mime: string | null;
  pdf_kind: MediaKind;
  pdf_file_id: string | null;
  pdf_url: string | null;
  view_count: number | string | null;
};
type FaqRow = {
  id: string;
  department_id: string;
  question: string;
  answer: string;
  sort_order: number;
  published: boolean;
};

function mapContent(row: ContentRow): ContentItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    departmentId: row.department_id,
    title: row.title,
    description: row.description,
    sortOrder: row.sort_order,
    published: row.published,
    videoKind: row.video_kind,
    videoFileId: row.video_file_id,
    videoUrl: row.video_url,
    videoMime: row.video_mime,
    pdfKind: row.pdf_kind,
    pdfFileId: row.pdf_file_id,
    pdfUrl: row.pdf_url,
    viewCount: Number(row.view_count ?? 0),
  };
}

export async function loadCatalog(includeUnpublished: boolean): Promise<Catalog> {
  await ensureSeedMedia();
  const publishedFilter = includeUnpublished ? "" : "where published = true";
  const categories = await sql<CategoryRow>(
    `select c.id, c.slug, c.name, c.kind, c.sort_order,
            (
              case when c.kind = 'faq'
                then (select count(*) from faqs f where f.published = true)
                else (select count(*) from contents x where x.category_id = c.id and x.published = true)
              end
            ) as published_count
     from categories c
     order by c.sort_order, c.name`,
  );
  const departments = await sql<DepartmentRow>(
    "select id, name, sort_order from departments order by sort_order, name",
  );
  const contents = await sql<ContentRow>(
    `select x.id, x.category_id, x.department_id, x.title, x.description, x.sort_order, x.published,
            x.video_kind, x.video_file_id, x.video_url, vf.mime as video_mime,
            x.pdf_kind, x.pdf_file_id, x.pdf_url, x.view_count
     from contents x
     left join media_files vf on vf.id = x.video_file_id
     ${publishedFilter}
     order by x.sort_order, x.title`,
  );
  const faqs = await sql<FaqRow>(
    `select id, department_id, question, answer, sort_order, published
     from faqs
     ${publishedFilter}
     order by sort_order, question`,
  );

  return {
    categories: categories.map(
      (row): Category => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        kind: row.kind,
        sortOrder: row.sort_order,
        publishedCount: Number(row.published_count),
      }),
    ),
    departments: departments.map(
      (row): Department => ({
        id: row.id,
        name: row.name,
        sortOrder: row.sort_order,
      }),
    ),
    contents: contents.map(mapContent),
    faqs: faqs.map(
      (row): FaqItem => ({
        id: row.id,
        departmentId: row.department_id ?? "",
        question: row.question,
        answer: row.answer,
        sortOrder: row.sort_order,
        published: row.published,
      }),
    ),
    generatedAt: new Date().toISOString(),
  };
}

export async function mediaIsPublic(mediaId: string): Promise<boolean> {
  const rows = await sql<{ ok: number }>(
    `select 1 as ok
     from contents
     where published = true
       and (video_file_id = $1 or pdf_file_id = $1)
     limit 1`,
    [mediaId],
  );
  if (rows.length > 0) return true;
  const sampleItem =
    mediaId === "media-sample-femur"
      ? "item-femur"
      : mediaId === "media-sample-mri"
        ? "item-sample-mri"
        : mediaId === "media-sample-admission"
          ? "item-sample-admission"
          : mediaId === "media-sample-surgery-notes"
            ? "item-sample-pdf"
            : "";
  if (!sampleItem) return false;
  const sample = await sql<{ ok: number }>(
    "select 1 as ok from contents where id = $1 and published = true limit 1",
    [sampleItem],
  );
  if (sample.length > 0) return true;
  if (mediaId !== "media-sample-surgery-notes") return false;
  const femur = await sql<{ ok: number }>(
    "select 1 as ok from contents where id = 'item-femur' and published = true and pdf_file_id = $1 limit 1",
    [mediaId],
  );
  return femur.length > 0;
}
