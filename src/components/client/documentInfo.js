// Document categories and the "PDF · 1.2 MB" line, shared by the Documents pages.

export const DOC_CATEGORIES = [
  { value: "OWNERSHIP", label: "Ownership", badge: "Ownership document" },
  { value: "AGREEMENT", label: "Agreements", badge: "Agreement" },
  { value: "RECEIPT", label: "Receipts", badge: "Receipt" },
];

/** "PDF · 1.2 MB" */
export const fileLine = (d) => {
  const size = d.sizeBytes ? (d.sizeBytes >= 1024 * 1024 ? `${(d.sizeBytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(d.sizeBytes / 1024)} KB`) : null;
  return [String(d.fileType ?? "PDF").toUpperCase(), size].filter(Boolean).join(" · ");
};
