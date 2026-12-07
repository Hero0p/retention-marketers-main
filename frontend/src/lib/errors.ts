import { isAxiosError } from "axios";

/** Extract a readable message from an API error (FastAPI `detail` string or 422 list). */
export function getErrorMessage(error: unknown, fallback = "Something went wrong"): string {
  if (isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((d: { loc?: (string | number)[]; msg?: string }) => {
          const field = d.loc?.filter((p) => p !== "body").join(".");
          return field ? `${field}: ${d.msg}` : d.msg;
        })
        .join("; ");
    }
    if (!error.response) return "Cannot reach the server. Check that the backend is running.";
    return `${fallback} (HTTP ${error.response.status})`;
  }
  return error instanceof Error ? error.message : fallback;
}
