// Yıllık İzin — "İzin Günü Karşılığı Ücret" (REBV-48, 2026-12-04). Client + server ortak
// (yan etkisiz). Görünürlük kuralı ve okuma: lib/leave/compensation.ts.

export const ANNUAL_LEAVE_WORKFLOW_CODE = "ANNUAL_LEAVE";

export const LEAVE_WAGE_LABEL = "İzin Günü Karşılığı Ücret";

/** Formun bilgi kutusundaki cümle — ücretle birlikte yalnız yetkililere gösterilir. */
export const LEAVE_WAGE_INFO_TEXT =
  "İzin günlerine karşılık gelen ücret, iznin başlamasından en az bir iş günü önce çalışanın hesabına yatırılmalıdır.";

/**
 * API yanıtında talep nesnesine eklenen alan. Yalnız görüntüleyen yetkiliyse bulunur
 * (talep sahibi, İK Departmanı, Genel Müdür); diğerlerinde alan hiç gelmez.
 */
export interface LeaveCompensationView {
  /** Henüz girilmediyse veya İK boş bıraktıysa null */
  wage_amount: number | null;
}

const wageFormatter = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatLeaveWage(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "-";
  return `${wageFormatter.format(amount)} TL`;
}

/**
 * İK adımında girilen metni sayıya çevirir. Boş → null (alan zorunlu değil).
 * Türkçe yazımı kabul eder: "12.345,67", "12345,67", "12.345", "12345.67".
 * Geçersizse undefined döner.
 */
export function parseLeaveWageInput(raw: string): number | null | undefined {
  const trimmed = raw.trim().replace(/\s|TL/gi, "");
  if (trimmed === "") return null;
  let normalized = trimmed;
  if (normalized.includes(",")) {
    // Virgül ondalık ayırıcı → noktalar binlik ayırıcıdır
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    // "12.345" / "1.250.000": yalnız binlik ayırıcı
    normalized = normalized.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}
