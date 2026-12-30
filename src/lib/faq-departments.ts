import type { Catalog, Department, FaqItem } from "./types";

function firstDepartment(departments: Department[]): Department | undefined {
  return [...departments].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ja") || a.id.localeCompare(b.id))[0];
}

export function normalizeFaqDepartments(catalog: Catalog): Catalog {
  const known = new Set(catalog.departments.map((department) => department.id));
  const missing = catalog.faqs.some((faq) => !faq.departmentId || !known.has(faq.departmentId));
  if (!missing) return catalog;

  let departments = catalog.departments;
  let fallback = firstDepartment(departments);
  if (!fallback) {
    fallback = { id: "dept-unassigned", name: "未分類", sortOrder: 9999 };
    departments = [...departments, fallback];
    known.add(fallback.id);
  }

  const faqs: FaqItem[] = catalog.faqs.map((faq) =>
    faq.departmentId && known.has(faq.departmentId) ? faq : { ...faq, departmentId: fallback!.id },
  );
  return { ...catalog, departments, faqs };
}
