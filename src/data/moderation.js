// What the Landify team checks before approving a listing, and the reasons it can give
// when it sends one back. Shown on the Super Admin's submission review page.

export const checklistItems = [
  { key: "company", label: "Company is active and registration reviewed" },
  { key: "facts", label: "Location and property facts are consistent" },
  { key: "ownership", label: "Ownership evidence reviewed" },
  { key: "survey", label: "Survey plan and boundaries reviewed" },
  { key: "images", label: "Images and listing content meet policy" },
];

export const rejectionCategories = [
  "Incomplete or missing documents",
  "Title or ownership mismatch",
  "Survey plan issue",
  "Inaccurate property facts",
  "Images or content breach policy",
  "Other",
];
