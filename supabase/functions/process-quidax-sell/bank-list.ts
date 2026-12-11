export type NigerianBank = { code: string; name: string };

/** Normalize Quidax's Nigerian bank response without exposing provider fields. */
export function normalizeNigerianBanks(response: unknown): NigerianBank[] {
  const data = (response as { data?: unknown } | null)?.data;
  const rows = Array.isArray(data)
    ? data
    : Array.isArray((data as { banks?: unknown[] } | null)?.banks)
      ? (data as { banks: unknown[] }).banks
      : [];

  return rows
    .filter((row): row is { code: string; name: string } => {
      if (!row || typeof row !== "object") return false;
      const bank = row as Record<string, unknown>;
      return typeof bank.code === "string" && bank.code.trim().length > 0 &&
        typeof bank.name === "string" && bank.name.trim().length > 0;
    })
    .map((row) => ({ code: row.code.trim(), name: row.name.trim() }));
}
