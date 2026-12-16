"use client";

import type React from "react";
import { Info } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChecklistItem, ChecklistStatus } from "@/lib/approvals/types";

export type ChecklistState = Record<string, { status: ChecklistStatus; notes: string }>;

interface ChecklistSectionFormProps {
  section: { title: string; items: ChecklistItem[] };
  checklist: ChecklistState;
  setChecklist: React.Dispatch<React.SetStateAction<ChecklistState>>;
  disabled: boolean;
}

/**
 * İşe Giriş / İşten Çıkış takip formunda onaycının kendi bölümünü doldurduğu
 * kontrol listesi. Maddenin formdaki sabit kuralı (`hint`) maddenin altında gösterilir.
 */
export function ChecklistSectionForm({ section, checklist, setChecklist, disabled }: ChecklistSectionFormProps) {
  const update = (key: string, patch: Partial<{ status: ChecklistStatus; notes: string }>) =>
    setChecklist((prev) => ({
      ...prev,
      [key]: {
        status: prev[key]?.status || "NOT_DONE",
        notes: prev[key]?.notes || "",
        ...patch,
      },
    }));

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="text-sm font-medium text-muted-foreground">
        {section.title} <span className="text-red-500">*</span>
      </div>
      <div className="space-y-3">
        {section.items.map((item) => (
          <div key={item.key} className="rounded-md border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-medium flex-1">{item.label}</Label>
              <Select
                value={checklist[item.key]?.status || "NOT_DONE"}
                onValueChange={(value) => update(item.key, { status: value as ChecklistStatus })}
                disabled={disabled}
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DONE">Yapıldı</SelectItem>
                  <SelectItem value="NOT_DONE">Yapılmadı</SelectItem>
                  <SelectItem value="NA">Uygulanmaz</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {item.hint && (
              <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <Info className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden />
                {item.hint}
              </p>
            )}
            <Textarea
              placeholder={item.notesPlaceholder ?? "Açıklama (opsiyonel)..."}
              className="text-sm min-h-[60px]"
              value={checklist[item.key]?.notes || ""}
              onChange={(e) => update(item.key, { notes: e.target.value })}
              disabled={disabled}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
