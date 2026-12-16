"use client";

// Sözleşme Kapağı (REBV-46) salt okunur özeti — onaycı ekranı (approval-detail-view)
// ve talep detayı (request-detail-content) ortak. Alan sırası kağıt kapağı izler;
// İletişim Formu ayrı bölümde, sabit (sarı) alanlar sabitlerden okunur.

import type { ReactNode } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/currency";
import { formatTrDateTime } from "@/lib/timezone";
import { CONTACT_FORM_FIXED, STAMP_DUTY_PRINCIPLE } from "@/lib/contract-cover/constants";
import {
  formatContractAmount,
  formatContractType,
  formatDateOnlyLong,
  formatParties,
  formatPaymentMethod,
  formatPricingType,
  formatStampDutyShare,
  readPaymentSchedule,
  readStampedDocuments,
  splitStampDuty,
  stampedDocumentLabels,
  varYok,
  yesNo,
  type ContractCoverRecord,
} from "@/lib/contract-cover/display";

function Field({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold whitespace-pre-wrap break-words">{empty ? "-" : value}</p>
    </div>
  );
}

function withDetail(flag: string, detail: string | null | undefined): string {
  return detail ? `${flag} — ${detail}` : flag;
}

export function ContractCoverSummary({ data, requestId }: { data: ContractCoverRecord; requestId?: string }) {
  const schedule = readPaymentSchedule(data.payment_schedule);
  const stamped = readStampedDocuments(data.stamped_documents);
  const split = splitStampDuty(data.stamp_duty_amount, data.stamp_duty_company_share_pct);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="text-sm font-semibold">Sözleşme Özet Bilgileri</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Şirket" value={data.company?.name} />
          <Field label="Sözleşme No / Adı" value={data.contract_no} />
          <Field label="Proje Adı" value={data.project_name} />
          <Field
            label="Sözleşme Bedeli"
            value={`${formatContractAmount(data)} (${formatPricingType(data.pricing_type)})`}
          />
          <Field label="Sözleşme Türü" value={formatContractType(data)} />
          <Field label="Tip Sözleşme" value={yesNo(data.is_template_contract)} />
          <Field label="Taraflar" value={formatParties(data)} className="sm:col-span-2" />
          <Field label="Konu" value={data.subject} className="sm:col-span-2" />
          <Field label="Başlangıç" value={formatDateOnlyLong(data.start_date)} />
          <Field label="Bitiş" value={formatDateOnlyLong(data.end_date)} />
          <Field label="İmza (Yürürlük) Tarihi" value={formatDateOnlyLong(data.signing_date)} />
          <Field label="Sözleşme Süresi" value={data.duration_text} />
          <Field
            label="Başlangıç Şarta Bağlı mı?"
            value={withDetail(yesNo(data.has_precondition), data.precondition_detail)}
            className="sm:col-span-2"
          />
          <Field
            label="Gecikme Tazminatı / Cezai Şart"
            value={withDetail(varYok(data.has_penalty), data.penalty_rate)}
          />
          <Field label="Avans Ödemesi" value={withDetail(yesNo(data.has_advance_payment), data.advance_rate)} />
          <Field
            label="Teminat Mektubu"
            value={
              data.has_guarantee_letter
                ? [
                    "Var",
                    data.guarantee_rate ? `oran ${data.guarantee_rate}` : null,
                    data.guarantee_expiry_date ? `son gün ${formatDateOnlyLong(data.guarantee_expiry_date)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" — ")
                : "Yok"
            }
            className="sm:col-span-2"
          />
          <Field label="Ödeme Şekli" value={formatPaymentMethod(data.payment_method)} />
          {data.payment_method === "INSTALLMENTS" && (
            <Field label="Aşamaların Takip İlgilisi" value={data.payment_followup_person} />
          )}
        </div>

        {schedule.length > 0 && (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Ödeme Günü</th>
                  <th className="px-3 py-2 text-right font-medium">Tutar</th>
                  <th className="px-3 py-2 text-left font-medium">Açıklama</th>
                </tr>
              </thead>
              <tbody>
                {schedule.map((row, i) => (
                  <tr key={`${row.due_date}-${i}`} className="border-t">
                    <td className="px-3 py-2">{formatDateOnlyLong(row.due_date)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.amount === null ? "-" : formatMoney(row.amount, data.contract_currency)}
                    </td>
                    <td className="px-3 py-2">{row.description || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.notes && <Field label="Açıklama" value={data.notes} />}
      </div>

      <div className="space-y-3 rounded-md border bg-muted/20 p-3">
        <p className="text-sm font-semibold">Damga Vergisi</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Tutar"
            value={
              data.stamp_duty_amount === null
                ? "Muhasebe Müdürü adımında girilecek"
                : formatMoney(Number(data.stamp_duty_amount), "TRY")
            }
          />
          <Field
            label="Ödeyecek Taraf"
            value={
              split
                ? `${formatStampDutyShare(data.stamp_duty_company_share_pct)} (${formatMoney(split.ours, "TRY")} / ${formatMoney(split.theirs, "TRY")})`
                : formatStampDutyShare(data.stamp_duty_company_share_pct)
            }
          />
          {data.stamp_duty_note && <Field label="Not" value={data.stamp_duty_note} className="sm:col-span-2" />}
        </div>
        <p className="text-xs text-muted-foreground">{STAMP_DUTY_PRINCIPLE}</p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Sözleşme İletişim Formu</p>
          {requestId && (
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/contract-cover/${requestId}/contact-form`} target="_blank" rel="noopener noreferrer">
                <FileText className="h-4 w-4" />
                PDF
              </a>
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Unvan" value={data.contact_legal_name} className="sm:col-span-2" />
          <Field label="Proje Bilgileri" value={data.contact_project_info} />
          <Field label="KEP / E-Mail" value={data.contact_kep_email} />
          <Field label="Şirket ve Resmi Yazışma Adresi" value={CONTACT_FORM_FIXED.address} />
          <Field label="Telefon / Web" value={`${CONTACT_FORM_FIXED.phone}\n${CONTACT_FORM_FIXED.web}`} />
          <Field label="Vergi Dairesi / Vergi No" value={data.contact_tax_info} className="sm:col-span-2" />
          <Field label="Proje İrtibat Yetkilisi" value={data.contact_project_liaison} />
          <Field label="Sözleşme / Hukuk İrtibat Yetkilisi" value={data.contact_legal_liaison} />
          <Field label="Fatura İrtibat Yetkilisi" value={data.contact_invoice_liaison} />
          <Field label="Teknik İrtibat Yetkilisi" value={data.contact_technical_liaison} />
        </div>
      </div>

      {stamped.length > 0 && (
        <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="text-sm font-semibold">Kaşeli ve İmzalı Belgeler</p>
          <p className="text-xs text-muted-foreground">
            Genel Müdür onayında her sayfasına {data.company?.name ?? "şirket"} kaşesi ve imza basıldı
            {data.stamp_signed_at ? ` (${formatTrDateTime(data.stamp_signed_at)})` : ""}.
          </p>
          <ul className="space-y-1">
            {stamped.map((doc, i) => (
              <li key={doc.path} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="text-muted-foreground">{stampedDocumentLabels[doc.kind]}:</span> {doc.file_name}
                  <span className="text-xs text-muted-foreground"> · {doc.pages} sayfa</span>
                </span>
                {requestId && (
                  <Button variant="ghost" size="sm" asChild>
                    <a href={`/api/contract-cover/${requestId}/stamped/${i}`} target="_blank" rel="noopener noreferrer">
                      <FileText className="h-4 w-4" />
                      Aç
                    </a>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
