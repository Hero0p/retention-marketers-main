/** WhatsApp template body variables ({{1}}, {{2}} …). */

/** Highest {{n}} used in a body, e.g. 3 for "Hi {{1}}, order {{2}} ships {{3}}". */
export function countVariables(body: string | null | undefined): number {
  let max = 0;
  for (const m of (body || "").matchAll(/\{\{\s*(\d+)\s*\}\}/g)) max = Math.max(max, Number(m[1]));
  return max;
}

/** Default value for variable i (0-based): {{1}} is the contact's name. */
export const defaultVariable = (i: number) => (i === 0 ? "{name}" : "");

/** Body with every {{n}} replaced by its value; "{name}" shows as the sample name. */
export function fillVariables(body: string, values: (string | undefined)[] | null | undefined, sampleName = "Alex"): string {
  const vals = values && values.length ? values : ["{name}"];
  return (body || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (whole, n) => {
    const v = vals[Number(n) - 1];
    return v && v.trim() ? v.replace(/\{name\}/g, sampleName) : whole;
  });
}
