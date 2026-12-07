// ---------------------------------------------------------------------------
// Every file upload in the app goes through Cloudinary, in one of two ways
// (agreed with the backend, 3 Dec 2026):
//
// 1. Public images: property and project photos and designs, profile pictures.
//    The browser posts the file straight to Cloudinary with the unsigned upload
//    preset. Needs VITE_CLOUDINARY_CLOUD_NAME in .env.
//      POST https://api.cloudinary.com/v1_1/<cloud>/<image|auto>/upload
//      form-data: file, upload_preset, folder        → { secure_url, public_id }
//
// 2. Protected files: payment receipts and KYC documents. Our server signs
//    each upload, so only logged-in users can add them, into a private folder.
//      POST /signature { purpose: "receipt" | "kyc" }
//        → { signature, timestamp, apiKey, folder, type, uploadUrl }
//      POST uploadUrl, form-data: file, api_key, timestamp, signature, folder, type
//
// Both return { url, publicId }. `url` is what the property, payment and KYC
// routes store.
// ---------------------------------------------------------------------------
import { data } from "./shape";
import { getErrorMessage } from "../utils/apiError";

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "landify";

/** Cloudinary folders for public uploads (the preset allows these). */
export const UPLOAD_FOLDERS = {
  properties: "landify/properties",
  profiles: "landify/profiles",
};

/** An Error shaped like an axios error, so getErrorMessage and useAction show its message. */
const uploadError = (file, reason, status = 503) => {
  const message = `Couldn't upload ${file.name}: ${reason}`;
  return Object.assign(new Error(message), { response: { status, data: { message } } });
};

async function postForm(url, form, file) {
  let res;
  try {
    res = await fetch(url, { method: "POST", body: form });
  } catch {
    throw uploadError(file, "check your internet connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.secure_url) {
    throw uploadError(file, `${body.error?.message ?? "the upload service didn't accept it"}.`, res.status || 502);
  }
  return { url: body.secure_url, publicId: body.public_id ?? null };
}

/**
 * Public image (or, with resourceType "auto", a PDF or other document) → { url, publicId }.
 * folder: one of UPLOAD_FOLDERS.
 */
export async function uploadPublicFile(file, folder, { resourceType = "image" } = {}) {
  if (!CLOUD_NAME) throw uploadError(file, "uploads aren't set up on this site yet. Please try again later.");
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", UPLOAD_PRESET);
  form.append("folder", folder);
  return postForm(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`, form, file);
}

/** Receipt or KYC file, signed by our server first → { url, publicId }. */
export async function uploadProtectedFile(api, file, purpose) {
  let sig;
  try {
    sig = await data(api.post("/signature", { purpose }));
  } catch (err) {
    const message = getErrorMessage(err, "");
    // e.g. "Cloudinary signing credentials are not configured." (server keys missing)
    const reason = /not configured/i.test(message) ? "secure uploads aren't switched on yet. Please try again later." : message || "please try again.";
    throw uploadError(file, reason, err?.response?.status ?? 503);
  }
  const { signature, timestamp, apiKey, folder, type, uploadUrl } = sig ?? {};
  if (!signature || !uploadUrl) throw uploadError(file, "the server didn't return an upload signature. Please try again later.");

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("signature", signature);
  if (folder) form.append("folder", folder);
  if (type) form.append("type", type);
  return postForm(uploadUrl, form, file);
}
