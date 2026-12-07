/**
 * Turn an axios error into one readable sentence.
 * NestJS validation errors send `message` as an array of strings.
 */
export function getErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  const message = err?.response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  // A missing backend route: name it, so testers can report exactly what to build.
  // e.g. "Not on the server yet: GET /company/overview"
  const missingRoute = err?.response?.status === 404 && /route not found/i.test(message ?? "");
  if (missingRoute && err.config?.url) {
    return `Not on the server yet: ${String(err.config.method ?? "get").toUpperCase()} ${err.config.url.split("?")[0]}`;
  }
  return message || fallback;
}

/** "nelsondaniel1234@gmail.com" -> "nelsondaniel****@gmail.com" */
export function maskEmail(email = "") {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.length > 4 ? local.slice(0, -4) : local.slice(0, 1);
  return `${visible}****@${domain}`;
}
/**
 * The test-mode code some auth responses include while email delivery is off
 * (signup: `debugOtp`; reset: the name isn't documented, so common ones are tried).
 * Only ever shown under `npm run dev`.
 */
export const debugCodeOf = (data) =>
  data?.debugOtp ?? data?.debugToken ?? data?.debugCode ?? data?.resetToken ?? data?.data?.debugOtp ?? null;
