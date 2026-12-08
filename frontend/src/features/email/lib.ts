import { useEffect, useState } from "react";
import { emailApi } from "./api";
import type { EmailStatus } from "./types";

const SAMPLE: Record<string, string> = {
  name: "Aditya Sharma",
  first_name: "Aditya",
  email: "aditya@example.com",
};

/** Fill {{placeholders}} with sample values, like the backend does per recipient. */
export function fillSample(text: string, companyName = "Your company") {
  const values: Record<string, string> = { ...SAMPLE, company_name: companyName };
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, key: string) => values[key.toLowerCase()] ?? m);
}

/** Loads /email/status: which parts of the email channel are ready. Change `refreshKey` to reload. */
export function useEmailStatus(refreshKey: unknown = 0) {
  const [status, setStatus] = useState<EmailStatus | null>(null);
  useEffect(() => {
    let ignore = false;
    emailApi.getStatus().then(
      (s) => !ignore && setStatus(s),
      () => undefined
    );
    return () => {
      ignore = true;
    };
  }, [refreshKey]);
  return status;
}
