"use client";

// Sözleşme Kapağı — Muhasebe Müdürü (damga vergisi) adımının giriş alanları.
// Değerler onay ucunda (PATCH /api/approvals/[id], contract_stamp_duty_fields)
// service role ile yazılır; Saadet Hanım 10819 s.2: varsayılan %50/%50.

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/currency";
import { STAMP_DUTY_PRINCIPLE } from "@/lib/contract-cover/constants";

export interface ContractStampDutyState {
  amount: string;
  setAmount: (v: string) => void;
  sharePct: string;
  setSharePct: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  /** Kapaktaki sözleşme bedeli (ipucu için, biçimlenmiş) */
  contractAmountLabel: string;
}

/** "1.234,56" / "1234.56" → sayı; geçersiz → null */
export function parseTrAmount(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function parseSharePct(v: string): number | null {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

export function isStampDutyStateValid(s: Pick<ContractStampDutyState, "amount" | "sharePct">): boolean {
  return parseTrAmount(s.amount) !== null && parseSharePct(s.sharePct) !== null;
}

export function StampDutyStepForm({ state, disabled }: { state: ContractStampDutyState; disabled?: boolean }) {
  const amount = parseTrAmount(state.amount);
  const pct = parseSharePct(state.sharePct);
  const ours = amount !== null && pct !== null ? Math.round(amount * pct) / 100 : null;

  return (
    <div className="space-y-4 border-t pt-4">
      <div>
        <p className="text-sm font-medium">Damga Vergisi</p>
        <p className="text-xs text-muted-foreground">
          Sözleşme bedeli: {state.contractAmountLabel}. {STAMP_DUTY_PRINCIPLE}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="stamp_duty_amount">
            Damga Vergisi Tutarı (TL) <span className="text-red-500">*</span>
          </Label>
          <Input
            id="stamp_duty_amount"
            inputMode="decimal"
            placeholder="0,00"
            value={state.amount}
            onChange={(e) => state.setAmount(e.target.value)}
            disabled={disabled}
            className="text-right tabular-nums"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="stamp_duty_share">
            Bizim Payımız (%) <span className="text-red-500">*</span>
          </Label>
          <Input
            id="stamp_duty_share"
            inputMode="decimal"
            value={state.sharePct}
            onChange={(e) => state.setSharePct(e.target.value)}
            disabled={disabled}
            className="text-right tabular-nums"
          />
          <p className="text-xs text-muted-foreground">
            {pct === null
              ? "0 ile 100 arasında bir oran girin"
              : `Karşı taraf %${(100 - pct).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}` +
                (ours !== null && amount !== null
                  ? ` · ${formatMoney(ours, "TRY")} / ${formatMoney(Math.round((amount - ours) * 100) / 100, "TRY")}`
                  : "")}
          </p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="stamp_duty_note">Not</Label>
        <Textarea
          id="stamp_duty_note"
          rows={2}
          placeholder="Ödeme / mahsup notu (opsiyonel)"
          value={state.note}
          onChange={(e) => state.setNote(e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
