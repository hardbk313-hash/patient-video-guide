export type CategoryKind = "video" | "pdf" | "faq";
export type MediaKind = "none" | "upload" | "url";

export type Category = {
  id: string;
  slug: string;
  name: string;
  kind: CategoryKind;
  sortOrder: number;
  publishedCount: number;
};

export type Department = {
  id: string;
  name: string;
  sortOrder: number;
};

export type ContentItem = {
  id: string;
  categoryId: string;
  departmentId: string;
  title: string;
  description: string;
  sortOrder: number;
  published: boolean;
  videoKind: MediaKind;
  videoFileId: string | null;
  videoUrl: string | null;
  videoMime: string | null;
  pdfKind: MediaKind;
  pdfFileId: string | null;
  pdfUrl: string | null;
  viewCount: number;
};

export type FaqItem = {
  id: string;
  departmentId: string | null;
  question: string;
  answer: string;
  sortOrder: number;
  published: boolean;
};

export type Catalog = {
  categories: Category[];
  departments: Department[];
  contents: ContentItem[];
  faqs: FaqItem[];
  generatedAt: string;
};
