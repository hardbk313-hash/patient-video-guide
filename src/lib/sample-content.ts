import type { ContentItem, FaqItem } from "./types";

export const SAMPLE_SEED_VERSION = 2;
export const SAMPLE_PDF_MEDIA_ID = "media-sample-surgery-notes";
export const SAMPLE_FEMUR_PDF_FLAG = "sample_femur_pdf_v1";

export const SAMPLE_PUBLIC_FILES: Record<string, { path: string; mime: string; filename: string }> = {
  "media-sample-femur": { path: "/seed/sample.mp4", mime: "video/mp4", filename: "sample-femur.mp4" },
  "media-sample-mri": { path: "/seed/sample-mri.mp4", mime: "video/mp4", filename: "sample-mri.mp4" },
  "media-sample-admission": { path: "/seed/sample-admission.mp4", mime: "video/mp4", filename: "sample-admission.mp4" },
  [SAMPLE_PDF_MEDIA_ID]: {
    path: "/seed/sample-surgery-notes.pdf",
    mime: "application/pdf",
    filename: "sample-surgery-notes.pdf",
  },
};

export const SAMPLE_ITEM_FILES: Record<string, string> = {
  "item-femur": "media-sample-femur",
  "item-sample-mri": "media-sample-mri",
  "item-sample-admission": "media-sample-admission",
  "item-sample-pdf": SAMPLE_PDF_MEDIA_ID,
};

export function samplePublicFile(fileId: string | null | undefined, itemId?: string) {
  if (fileId && SAMPLE_PUBLIC_FILES[fileId]) return SAMPLE_PUBLIC_FILES[fileId];
  const mapped = itemId ? SAMPLE_ITEM_FILES[itemId] : undefined;
  return mapped ? SAMPLE_PUBLIC_FILES[mapped] : undefined;
}

type SampleContent = Omit<ContentItem, "departmentId" | "viewCount" | "videoMime">;
type SampleFaq = Omit<FaqItem, "departmentId">;

export const SAMPLE_CONTENTS: SampleContent[] = [
  {
    id: "item-sample-mri",
    categoryId: "cat-exam",
    title: "（サンプル）MRI検査の流れ",
    description: "これはサンプル動画です。実際の説明は職員が登録します。",
    sortOrder: 1,
    published: true,
    videoKind: "upload",
    videoFileId: "media-sample-mri",
    videoUrl: null,
    pdfKind: "none",
    pdfFileId: null,
    pdfUrl: null,
  },
  {
    id: "item-sample-admission",
    categoryId: "cat-admission",
    title: "（サンプル）入院の持ち物と当日の流れ",
    description: "これはサンプル動画です。実際の説明は職員が登録します。",
    sortOrder: 1,
    published: true,
    videoKind: "upload",
    videoFileId: "media-sample-admission",
    videoUrl: null,
    pdfKind: "none",
    pdfFileId: null,
    pdfUrl: null,
  },
  {
    id: "item-sample-pdf",
    categoryId: "cat-pdf",
    title: "（サンプル）手術前後の注意点",
    description: "これはサンプル資料です。職員が差し替えるか削除してください。",
    sortOrder: 1,
    published: true,
    videoKind: "none",
    videoFileId: null,
    videoUrl: null,
    pdfKind: "upload",
    pdfFileId: SAMPLE_PDF_MEDIA_ID,
    pdfUrl: null,
  },
];

export const SAMPLE_FAQS: SampleFaq[] = [
  {
    id: "faq-sample-visit",
    question: "（サンプル）面会時間は何時から何時までですか？",
    answer:
      "面会時間は病院や病棟によって異なります。この回答はサンプルです。正確な時間は、病棟の職員に確認してください。",
    sortOrder: 1,
    published: true,
  },
  {
    id: "faq-sample-belongings",
    question: "（サンプル）入院のときに持っていくものは何ですか？",
    answer:
      "持ち物は診療科や入院の内容によって変わります。この回答はサンプルです。必要なものは、案内された職員に確認してください。",
    sortOrder: 2,
    published: true,
  },
  {
    id: "faq-sample-waiting",
    question: "（サンプル）手術当日、家族はどこで待てばよいですか？",
    answer:
      "待機場所は病院によって異なります。この回答はサンプルです。当日の案内は、受付または病棟の職員に確認してください。",
    sortOrder: 3,
    published: true,
  },
  {
    id: "faq-sample-ask",
    question: "（サンプル）わからないことがあったら、誰に聞けばよいですか？",
    answer:
      "わからないことは、担当の看護師や受付の職員に尋ねてください。この回答はサンプルです。急ぎのときは、近くの職員にお声がけください。",
    sortOrder: 4,
    published: true,
  },
];

export function sampleDepartmentId(catalog: {
  departments: { id: string; sortOrder: number; name: string }[];
  contents: { id: string; departmentId: string }[];
}): string | null {
  const femur = catalog.contents.find((item) => item.id === "item-femur");
  if (femur && catalog.departments.some((department) => department.id === femur.departmentId)) {
    return femur.departmentId;
  }
  if (catalog.departments.some((department) => department.id === "dept-ortho")) return "dept-ortho";
  const first = [...catalog.departments].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ja") || a.id.localeCompare(b.id),
  )[0];
  return first?.id ?? null;
}
