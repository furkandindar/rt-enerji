"use client";

import { Lock } from "lucide-react";
import {
  LEAVE_WAGE_INFO_TEXT,
  LEAVE_WAGE_LABEL,
  formatLeaveWage,
  type LeaveCompensationView,
} from "@/lib/leave/compensation-shared";

/**
 * Yıllık İzin — "İzin Günü Karşılığı Ücret" (REBV-48). API alanı yalnız yetkili
 * görüntüleyene gönderir (talep sahibi, İK, Genel Müdür); alan yoksa hiçbir şey çizilmez.
 */
export function LeaveCompensationSection({
  compensation,
}: {
  compensation?: LeaveCompensationView | null;
}) {
  if (!compensation) return null;

  return (
    <div className="space-y-2 border-t pt-3 mt-1">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          {LEAVE_WAGE_LABEL}
          <Lock className="h-3 w-3" aria-hidden="true" />
        </p>
        <p className="text-sm font-semibold">{formatLeaveWage(compensation.wage_amount)}</p>
      </div>
      <p className="text-xs text-muted-foreground">{LEAVE_WAGE_INFO_TEXT}</p>
      <p className="text-xs text-muted-foreground">
        Bu bilgiyi yalnız talep sahibi, İnsan Kaynakları ve Genel Müdür görür.
      </p>
    </div>
  );
}
