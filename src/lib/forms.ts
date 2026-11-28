export type ActionState = { error?: string; ok?: string };
export const EMPTY_STATE: ActionState = {};

export function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function int(form: FormData, key: string): number {
  const v = str(form, key).replace(/[,\s]/g, "");
  if (!/^\d+$/.test(v)) return Number.NaN;
  return Number(v);
}
