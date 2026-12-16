"use client";

// Sözleşme Kapağı (REBV-46) — "Sözleşme Özet Bilgi / İmza Formu" + "Sözleşme İletişim
// Formu" + belgeler (sözleşme, ekler, Mukayese, Olur). Talebi sözleşmenin ilgilisi açar;
// damga vergisini Muhasebe Müdürü kendi adımında girer (bu formda yok).
// Sunucu doğrulaması lib/contract-cover/forms.ts (aynı kurallar).

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Control, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { FileSignature, Loader2, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SignaturePanel } from "@/components/signature-panel";
import { PendingAttachmentsField, showFailedUploadsToast } from "@/components/pending-attachments-field";
import { RequestEditAttachments } from "@/components/my-requests/request-edit-attachments";
import { RevisionNoticeForRequest } from "@/components/my-requests/revision-notice";
import { RevisionResponseField } from "@/components/my-requests/revision-response-field";
import { useRevisionResponse } from "@/hooks/use-revision-response";
import { loadHrApprovalEditRecord } from "@/components/hr-approval/form-helpers";
import { useContractCoverSetup } from "@/components/contract-cover/use-contract-cover-setup";
import { uploadPendingFiles, type FailedUpload } from "@/lib/attachments/upload-attachment";
import { PAYMENT_CURRENCIES, paymentCurrencyLabels } from "@/lib/currency";
import {
  CONTACT_FORM_DEFAULTS,
  CONTACT_FORM_FIXED,
  CONTRACT_COVER_CODE,
  CONTRACT_TYPES,
  PAYMENT_SCHEDULE_MAX_ROWS,
  STAMP_DUTY_PRINCIPLE,
  contractTypeLabels,
  type ContractAttachmentKey,
} from "@/lib/contract-cover/constants";
import { CONTRACT_NO_MAX, LONG_TEXT_MAX, SHORT_TEXT_MAX } from "@/lib/contract-cover/forms";
import { readPaymentSchedule, type ContractCoverRecord } from "@/lib/contract-cover/display";

const API_PATH = "/api/contract-cover";
const AMOUNT_MAX = 99_999_999_999_999.99;

const reqText = (label: string, max = SHORT_TEXT_MAX) =>
  z.string().trim().min(1, `${label} zorunludur`).max(max, `${label} en fazla ${max} karakter olabilir`);
const optText = (label: string, max = SHORT_TEXT_MAX) =>
  z.string().trim().max(max, `${label} en fazla ${max} karakter olabilir`);
const optDate = z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Geçerli bir tarih girin");
const amountOk = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= AMOUNT_MAX;
};
const yesNo = z.enum(["yes", "no"]);

const schema = z
  .object({
    contract_no: reqText("Sözleşme no / adı", CONTRACT_NO_MAX),
    company_id: z.string().min(1, "Şirket seçilmelidir"),
    project_name: reqText("Proje adı"),
    contract_amount: z.string().trim().min(1, "Sözleşme bedeli zorunludur").refine(amountOk, "Geçerli bir tutar girin"),
    contract_currency: z.enum(PAYMENT_CURRENCIES),
    pricing_type: z.enum(["UNIT_PRICE", "LUMP_SUM"], { message: "Birim fiyat / götürü bedel seçilmelidir" }),
    is_template_contract: yesNo,
    contract_type: z.enum(CONTRACT_TYPES, { message: "Sözleşme türü seçilmelidir" }),
    contract_type_other: optText("Açıklama"),
    counterparty_name: reqText("Karşı taraf"),
    subject: reqText("Konu", LONG_TEXT_MAX),
    start_date: optDate,
    end_date: optDate,
    signing_date: optDate,
    duration_text: optText("Sözleşme süresi"),
    has_precondition: yesNo,
    precondition_detail: optText("Açıklama", LONG_TEXT_MAX),
    has_penalty: yesNo,
    penalty_rate: optText("Oran"),
    has_advance_payment: yesNo,
    advance_rate: optText("Oran"),
    has_guarantee_letter: yesNo,
    guarantee_rate: optText("Oran"),
    guarantee_expiry_date: optDate,
    payment_method: z.enum(["SINGLE", "INSTALLMENTS"]),
    payment_followup_person: optText("Takip ilgilisi"),
    payment_schedule: z
      .array(
        z.object({
          due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih zorunludur"),
          amount: z.string().trim().refine((v) => v === "" || amountOk(v), "Geçerli bir tutar girin"),
          description: optText("Açıklama"),
        })
      )
      .max(PAYMENT_SCHEDULE_MAX_ROWS),
    notes: optText("Açıklama", LONG_TEXT_MAX),
    contact_legal_name: reqText("Unvan"),
    contact_project_info: optText("Proje bilgileri", LONG_TEXT_MAX),
    contact_kep_email: optText("KEP / e-posta"),
    contact_tax_info: optText("Vergi dairesi / no"),
    contact_project_liaison: optText("Proje irtibat yetkilisi", LONG_TEXT_MAX),
    contact_legal_liaison: optText("Hukuk irtibat yetkilisi", LONG_TEXT_MAX),
    contact_invoice_liaison: optText("Fatura irtibat yetkilisi", LONG_TEXT_MAX),
    contact_technical_liaison: optText("Teknik irtibat yetkilisi", LONG_TEXT_MAX),
  })
  .superRefine((v, ctx) => {
    const need = (cond: boolean, path: keyof typeof v, message: string) => {
      if (cond) ctx.addIssue({ code: "custom", path: [path], message });
    };
    need(v.contract_type === "OTHER" && !v.contract_type_other, "contract_type_other", "Sözleşme türünü yazın");
    need(v.has_precondition === "yes" && !v.precondition_detail, "precondition_detail", "Şartın ilgilisini ve konusunu yazın");
    need(v.has_penalty === "yes" && !v.penalty_rate, "penalty_rate", "Oranı yazın");
    need(v.has_advance_payment === "yes" && !v.advance_rate, "advance_rate", "Avans oranını yazın");
    need(
      v.payment_method === "INSTALLMENTS" && v.payment_schedule.length === 0,
      "payment_schedule",
      "Aşamalı ödemede en az bir ödeme tarihi girin"
    );
    if (v.start_date && v.end_date && v.end_date < v.start_date) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "Bitiş tarihi başlangıçtan önce olamaz" });
    }
  });

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  contract_no: "",
  company_id: "",
  project_name: "",
  contract_amount: "",
  contract_currency: "TRY",
  pricing_type: undefined as unknown as FormValues["pricing_type"],
  is_template_contract: "no",
  contract_type: undefined as unknown as FormValues["contract_type"],
  contract_type_other: "",
  counterparty_name: "",
  subject: "",
  start_date: "",
  end_date: "",
  signing_date: "",
  duration_text: "",
  has_precondition: "no",
  precondition_detail: "",
  has_penalty: "no",
  penalty_rate: "",
  has_advance_payment: "no",
  advance_rate: "",
  has_guarantee_letter: "no",
  guarantee_rate: "",
  guarantee_expiry_date: "",
  payment_method: "SINGLE",
  payment_followup_person: "",
  payment_schedule: [],
  notes: "",
  contact_legal_name: "",
  contact_project_info: "",
  contact_kep_email: "",
  contact_tax_info: "",
  contact_project_liaison: CONTACT_FORM_DEFAULTS.contact_project_liaison,
  contact_legal_liaison: CONTACT_FORM_DEFAULTS.contact_legal_liaison,
  contact_invoice_liaison: CONTACT_FORM_DEFAULTS.contact_invoice_liaison,
  contact_technical_liaison: CONTACT_FORM_DEFAULTS.contact_technical_liaison,
};

const s = (v: string | null | undefined) => v ?? "";
const yn = (v: boolean | null | undefined): "yes" | "no" => (v ? "yes" : "no");
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function fromRecord(r: ContractCoverRecord): FormValues {
  return {
    contract_no: s(r.contract_no),
    company_id: r.company_id,
    project_name: r.project_name,
    contract_amount: r.contract_amount === null ? "" : String(r.contract_amount),
    contract_currency: r.contract_currency,
    pricing_type: r.pricing_type as FormValues["pricing_type"],
    is_template_contract: yn(r.is_template_contract),
    contract_type: r.contract_type as FormValues["contract_type"],
    contract_type_other: s(r.contract_type_other),
    counterparty_name: r.counterparty_name,
    subject: r.subject,
    start_date: s(r.start_date),
    end_date: s(r.end_date),
    signing_date: s(r.signing_date),
    duration_text: s(r.duration_text),
    has_precondition: yn(r.has_precondition),
    precondition_detail: s(r.precondition_detail),
    has_penalty: yn(r.has_penalty),
    penalty_rate: s(r.penalty_rate),
    has_advance_payment: yn(r.has_advance_payment),
    advance_rate: s(r.advance_rate),
    has_guarantee_letter: yn(r.has_guarantee_letter),
    guarantee_rate: s(r.guarantee_rate),
    guarantee_expiry_date: s(r.guarantee_expiry_date),
    payment_method: r.payment_method as FormValues["payment_method"],
    payment_followup_person: s(r.payment_followup_person),
    payment_schedule: readPaymentSchedule(r.payment_schedule).map((row) => ({
      due_date: row.due_date,
      amount: row.amount === null ? "" : String(row.amount),
      description: s(row.description),
    })),
    notes: s(r.notes),
    contact_legal_name: r.contact_legal_name,
    contact_project_info: s(r.contact_project_info),
    contact_kep_email: s(r.contact_kep_email),
    contact_tax_info: s(r.contact_tax_info),
    contact_project_liaison: s(r.contact_project_liaison),
    contact_legal_liaison: s(r.contact_legal_liaison),
    contact_invoice_liaison: s(r.contact_invoice_liaison),
    contact_technical_liaison: s(r.contact_technical_liaison),
  };
}

function toPayload(v: FormValues) {
  const yes = (x: "yes" | "no") => x === "yes";
  return {
    contract_no: v.contract_no,
    company_id: v.company_id,
    project_name: v.project_name,
    contract_amount: Number(v.contract_amount),
    contract_currency: v.contract_currency,
    pricing_type: v.pricing_type,
    is_template_contract: yes(v.is_template_contract),
    contract_type: v.contract_type,
    contract_type_other: v.contract_type === "OTHER" ? orNull(v.contract_type_other) : null,
    counterparty_name: v.counterparty_name,
    subject: v.subject,
    start_date: orNull(v.start_date),
    end_date: orNull(v.end_date),
    signing_date: orNull(v.signing_date),
    duration_text: orNull(v.duration_text),
    has_precondition: yes(v.has_precondition),
    precondition_detail: yes(v.has_precondition) ? orNull(v.precondition_detail) : null,
    has_penalty: yes(v.has_penalty),
    penalty_rate: yes(v.has_penalty) ? orNull(v.penalty_rate) : null,
    has_advance_payment: yes(v.has_advance_payment),
    advance_rate: yes(v.has_advance_payment) ? orNull(v.advance_rate) : null,
    has_guarantee_letter: yes(v.has_guarantee_letter),
    guarantee_rate: yes(v.has_guarantee_letter) ? orNull(v.guarantee_rate) : null,
    guarantee_expiry_date: yes(v.has_guarantee_letter) ? orNull(v.guarantee_expiry_date) : null,
    payment_method: v.payment_method,
    payment_followup_person: v.payment_method === "INSTALLMENTS" ? orNull(v.payment_followup_person) : null,
    payment_schedule: v.payment_schedule.map((row) => ({
      due_date: row.due_date,
      amount: row.amount === "" ? null : Number(row.amount),
      description: orNull(row.description),
    })),
    notes: orNull(v.notes),
    contact_legal_name: v.contact_legal_name,
    contact_project_info: orNull(v.contact_project_info),
    contact_kep_email: orNull(v.contact_kep_email),
    contact_tax_info: orNull(v.contact_tax_info),
    contact_project_liaison: orNull(v.contact_project_liaison),
    contact_legal_liaison: orNull(v.contact_legal_liaison),
    contact_invoice_liaison: orNull(v.contact_invoice_liaison),
    contact_technical_liaison: orNull(v.contact_technical_liaison),
  };
}

/** Evet/Hayır (veya Var/Yok) radyo alanı */
function YesNoField({
  control,
  name,
  label,
  labels = ["Evet", "Hayır"],
  disabled,
}: {
  control: Control<FormValues>;
  name: FieldPath<FormValues>;
  label: string;
  labels?: [string, string];
  disabled?: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <RadioGroup
              value={field.value as string}
              onValueChange={field.onChange}
              className="flex gap-4"
              disabled={disabled}
            >
              {(["yes", "no"] as const).map((v, i) => (
                <div key={v} className="flex items-center space-x-2">
                  <RadioGroupItem value={v} id={`${name}-${v}`} />
                  <Label htmlFor={`${name}-${v}`} className="cursor-pointer font-normal">
                    {labels[i]}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({
  control,
  name,
  label,
  placeholder,
  description,
  multiline,
  type,
  className,
}: {
  control: Control<FormValues>;
  name: FieldPath<FormValues>;
  label: string;
  placeholder?: string;
  description?: string;
  multiline?: number;
  type?: string;
  className?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            {multiline ? (
              <Textarea rows={multiline} placeholder={placeholder} {...field} value={field.value as string} />
            ) : (
              <Input type={type} placeholder={placeholder} {...field} value={field.value as string} />
            )}
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export default function NewContractCoverPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const isEditMode = !!editId;

  const setup = useContractCoverSetup();
  const revisionResponse = useRevisionResponse(editId);
  const [loadingEditData, setLoadingEditData] = useState<boolean>(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signatureAccepted, setSignatureAccepted] = useState(false);
  const [pendingBySlot, setPendingBySlot] = useState<Partial<Record<ContractAttachmentKey, File[]>>>({});

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const schedule = useFieldArray({ control: form.control, name: "payment_schedule" });
  const w = useWatch({ control: form.control });

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await loadHrApprovalEditRecord<ContractCoverRecord>(editId, "contract_cover_request");
        if (cancelled) return;
        if (!r) {
          toast.error("Talep bulunamadı");
          return;
        }
        form.reset(fromRecord(r));
      } catch (err) {
        console.error("Edit data load error:", err);
        toast.error("Talep yüklenirken hata oluştu");
      } finally {
        if (!cancelled) setLoadingEditData(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  // Şirket seçilince Unvan boşsa şirket adıyla başlat (tam ticari unvana düzeltilir)
  const onCompanyChange = (companyId: string) => {
    form.setValue("company_id", companyId, { shouldValidate: form.formState.isSubmitted });
    if (!form.getValues("contact_legal_name")) {
      const name = setup.companies.find((c) => c.id === companyId)?.name;
      if (name) form.setValue("contact_legal_name", name);
    }
  };

  const missingRequiredSlots = isEditMode
    ? []
    : setup.slots.filter((slot) => slot.isRequired && !(pendingBySlot[slot.key]?.length));
  const hasValidSignature = Boolean(setup.signatureInfo.signatureText && setup.signatureInfo.signatureFont);
  const canSubmit = isEditMode || (hasValidSignature && signatureAccepted && missingRequiredSlots.length === 0);

  const onSubmit = async (v: FormValues) => {
    if (missingRequiredSlots.length > 0) {
      toast.error(`Zorunlu belge eksik: ${missingRequiredSlots.map((x) => x.label).join(", ")}`);
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch(editId ? `${API_PATH}/${editId}` : API_PATH, {
        method: editId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(v)),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || (editId ? "Talep güncellenemedi" : "Talep oluşturulamadı"));
      }

      if (editId) {
        const resubmitRes = await fetch(`/api/requests/${editId}/resubmit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(revisionResponse.payload),
        });
        if (!resubmitRes.ok) {
          const err = await resubmitRes.json().catch(() => ({}));
          throw new Error(err.error || "Talep güncellendi ama yeniden gönderilemedi");
        }
        toast.success("Talep güncellendi ve onaya gönderildi");
      } else {
        const created = (await response.json()) as { id?: string };
        const failed: FailedUpload[] = [];
        if (created.id) {
          for (const slot of setup.slots) {
            const files = pendingBySlot[slot.key] ?? [];
            if (files.length) failed.push(...(await uploadPendingFiles(files, created.id, slot.configId)));
          }
        }
        showFailedUploadsToast(failed);
        toast.success("Sözleşme kapağı onaya gönderildi");
      }
      router.push("/my-requests");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bir hata oluştu");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (setup.loading || loadingEditData) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const c = form.control;

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {isEditMode ? "Sözleşme Kapağını Güncelle" : "Sözleşme Kapağı"}
        </h1>
        <p className="text-muted-foreground">
          {isEditMode
            ? "Formu düzenleyin ve yeniden onaya gönderin"
            : "Sözleşme özet bilgileri, iletişim formu ve belgelerle imza sürecini başlatın"}
        </p>
      </div>

      {isEditMode && (
        <div className="max-w-3xl empty:hidden">
          <RevisionNoticeForRequest requestId={editId} />
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-3xl space-y-6">
          {/* 1. Sözleşme bilgileri */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSignature className="h-5 w-5" />
                Sözleşme Bilgileri
              </CardTitle>
              <CardDescription>Kaşe, seçilen şirkete göre otomatik basılır.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <TextField
                control={c}
                name="contract_no"
                label="Sözleşme No / Adı"
                placeholder="Örn: STN-2026-014 R25 Temel Betonu"
                description="Sözleşmenin numarası ya da adı; arşiv dosyası bu adla kaydedilir."
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  control={c}
                  name="company_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Şirket</FormLabel>
                      <Select value={field.value} onValueChange={onCompanyChange} disabled={isSubmitting}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Şirket seçiniz" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {setup.companies.map((co) => (
                            <SelectItem key={co.id} value={co.id}>
                              {co.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <TextField control={c} name="project_name" label="Proje Adı" placeholder="Örn: R25 Aydın-Denizli RES" />
                <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
                  <TextField
                    control={c}
                    name="contract_amount"
                    label="Sözleşme Bedeli"
                    type="number"
                    placeholder="0,00"
                  />
                  <FormField
                    control={c}
                    name="contract_currency"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Birim</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange} disabled={isSubmitting}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PAYMENT_CURRENCIES.map((cur) => (
                              <SelectItem key={cur} value={cur}>
                                {paymentCurrencyLabels[cur]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={c}
                  name="pricing_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bedel Türü</FormLabel>
                      <FormControl>
                        <RadioGroup value={field.value ?? ""} onValueChange={field.onChange} className="flex gap-4 pt-2">
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="UNIT_PRICE" id="pricing-unit" />
                            <Label htmlFor="pricing-unit" className="cursor-pointer font-normal">Birim Fiyatlı</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="LUMP_SUM" id="pricing-lump" />
                            <Label htmlFor="pricing-lump" className="cursor-pointer font-normal">Götürü Bedel</Label>
                          </div>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={c}
                  name="contract_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sözleşme Türü</FormLabel>
                      <Select value={field.value ?? ""} onValueChange={field.onChange} disabled={isSubmitting}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Seçiniz" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CONTRACT_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              {contractTypeLabels[t]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {w.contract_type === "OTHER" ? (
                  <TextField control={c} name="contract_type_other" label="Tür Açıklaması" placeholder="Sözleşme türü" />
                ) : (
                  <div className="hidden sm:block" />
                )}
                <YesNoField control={c} name="is_template_contract" label="Tip Sözleşme mi?" disabled={isSubmitting} />
              </div>
              <TextField
                control={c}
                name="counterparty_name"
                label="Karşı Taraf"
                placeholder="Sözleşmenin karşı tarafı (firma / kurum)"
                description="Bizim taraf seçilen şirkettir; birden çok karşı taraf varsa virgülle yazın."
              />
              <TextField control={c} name="subject" label="Konu" multiline={3} placeholder="Sözleşmenin konusu" />
            </CardContent>
          </Card>

          {/* 2. Tarihler */}
          <Card>
            <CardHeader>
              <CardTitle>Tarihler ve Süre</CardTitle>
              <CardDescription>Başlangıç, bitiş ve ödeme tarihleri takvim kaydı için kullanılacaktır.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField control={c} name="start_date" label="Başlangıç Tarihi" type="date" />
              <TextField control={c} name="end_date" label="Bitiş Tarihi" type="date" />
              <TextField control={c} name="signing_date" label="İmza (Yürürlük) Tarihi" type="date" />
              <TextField control={c} name="duration_text" label="Sözleşme Süresi" placeholder="Örn: 12 ay" />
            </CardContent>
          </Card>

          {/* 3. Koşullar */}
          <Card>
            <CardHeader>
              <CardTitle>Koşullar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-3">
                <YesNoField control={c} name="has_precondition" label="Sözleşme başlangıcı şarta bağlı mı?" disabled={isSubmitting} />
                {w.has_precondition === "yes" && (
                  <TextField
                    control={c}
                    name="precondition_detail"
                    label="Şartın İlgilisi ve Konusu"
                    multiline={2}
                    description="İlgili uzmana bildirim yapılır."
                  />
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <YesNoField
                  control={c}
                  name="has_penalty"
                  label="Gecikme tazminatı / cezai şart"
                  labels={["Var", "Yok"]}
                  disabled={isSubmitting}
                />
                {w.has_penalty === "yes" && (
                  <TextField control={c} name="penalty_rate" label="Oranı" placeholder="Örn: günlük %0,1" />
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <YesNoField control={c} name="has_advance_payment" label="Avans ödemesi yapılacak mı?" disabled={isSubmitting} />
                {w.has_advance_payment === "yes" && (
                  <TextField control={c} name="advance_rate" label="Avans Oranı" placeholder="Örn: %20" />
                )}
              </div>
              <div className="space-y-3">
                <YesNoField
                  control={c}
                  name="has_guarantee_letter"
                  label="Teminat mektubu (TM) alınacak mı?"
                  labels={["Var", "Yok"]}
                  disabled={isSubmitting}
                />
                {w.has_guarantee_letter === "yes" && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField control={c} name="guarantee_rate" label="TM Oranı" placeholder="Örn: %10" />
                    <TextField
                      control={c}
                      name="guarantee_expiry_date"
                      label="TM Son Günü"
                      type="date"
                      description="Takvime kaydedilecek."
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 4. Ödeme */}
          <Card>
            <CardHeader>
              <CardTitle>Ödeme Şekli ve Düzeni</CardTitle>
              <CardDescription>Her ödeme günü takvime kaydedilecektir.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  control={c}
                  name="payment_method"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ödeme Şekli</FormLabel>
                      <FormControl>
                        <RadioGroup value={field.value} onValueChange={field.onChange} className="flex gap-4 pt-2">
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="SINGLE" id="pay-single" />
                            <Label htmlFor="pay-single" className="cursor-pointer font-normal">Tek Seferde</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="INSTALLMENTS" id="pay-inst" />
                            <Label htmlFor="pay-inst" className="cursor-pointer font-normal">Aşamalı</Label>
                          </div>
                        </RadioGroup>
                      </FormControl>
                    </FormItem>
                  )}
                />
                {w.payment_method === "INSTALLMENTS" && (
                  <TextField control={c} name="payment_followup_person" label="Aşamaların Takip İlgilisi" placeholder="Ad Soyad" />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Ödeme Günleri</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => schedule.append({ due_date: "", amount: "", description: "" })}
                    disabled={isSubmitting || schedule.fields.length >= PAYMENT_SCHEDULE_MAX_ROWS}
                  >
                    <Plus className="h-4 w-4" />
                    Ödeme Ekle
                  </Button>
                </div>
                {schedule.fields.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    {w.payment_method === "INSTALLMENTS"
                      ? "Aşamalı ödemede en az bir ödeme günü girin."
                      : "Ödeme günü biliniyorsa ekleyin (opsiyonel)."}
                  </p>
                )}
                {schedule.fields.map((row, i) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2 rounded-md border p-2 sm:grid-cols-[10rem_10rem_minmax(0,1fr)_auto] sm:items-start"
                  >
                    <TextField control={c} name={`payment_schedule.${i}.due_date`} label="Tarih" type="date" />
                    <TextField control={c} name={`payment_schedule.${i}.amount`} label="Tutar" type="number" placeholder="Opsiyonel" />
                    <TextField control={c} name={`payment_schedule.${i}.description`} label="Açıklama" placeholder="Örn: 1. hakediş" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="sm:mt-7"
                      onClick={() => schedule.remove(i)}
                      disabled={isSubmitting}
                      aria-label="Satırı sil"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {form.formState.errors.payment_schedule?.message && (
                  <p className="text-sm text-destructive">{form.formState.errors.payment_schedule.message}</p>
                )}
                {form.formState.errors.payment_schedule?.root?.message && (
                  <p className="text-sm text-destructive">{form.formState.errors.payment_schedule.root.message}</p>
                )}
              </div>

              <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Damga vergisi:</span> tutarı ve paylaşımı Muhasebe
                Müdürü kendi onay adımında girer. {STAMP_DUTY_PRINCIPLE}
              </div>
            </CardContent>
          </Card>

          {/* 5. İletişim Formu */}
          <Card>
            <CardHeader>
              <CardTitle>Sözleşme İletişim Formu</CardTitle>
              <CardDescription>
                Adres, telefon ve web adresi sabittir. Diğer alanlar örnek değerlerle gelir; sözleşmeye göre düzenleyin.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <TextField
                control={c}
                name="contact_legal_name"
                label="Unvan"
                placeholder="Örn: STONE ENERJİ YATIRIM ÜRETİM VE TİCARET A.Ş."
                description="Şirketin tam ticari unvanı"
              />
              <TextField
                control={c}
                name="contact_project_info"
                label="Proje Bilgileri"
                multiline={2}
                placeholder={"Proje adı\nİl / ilçe"}
              />
              <div className="grid grid-cols-1 gap-3 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Şirket ve Resmi Yazışma Adresi</p>
                  <p className="font-medium">{CONTACT_FORM_FIXED.address}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Telefon</p>
                  <p className="font-medium">{CONTACT_FORM_FIXED.phone}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">WEB Adres</p>
                  <p className="font-medium">{CONTACT_FORM_FIXED.web}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField control={c} name="contact_kep_email" label="KEP / E-Mail" placeholder="ornek@hs01.kep.tr" />
                <TextField
                  control={c}
                  name="contact_tax_info"
                  label="Vergi Dairesi / Vergi No"
                  placeholder="Antalya Kurumlar V.D. – 1234567890"
                />
              </div>
              <TextField
                control={c}
                name="contact_project_liaison"
                label="Proje İrtibat Yetkilisi"
                multiline={2}
                placeholder={"AD SOYAD / ad.soyad@rtenerji.com"}
              />
              <TextField control={c} name="contact_legal_liaison" label="Sözleşme / Hukuk İşlemleri İrtibat Yetkilisi" multiline={2} />
              <TextField control={c} name="contact_invoice_liaison" label="Fatura İşlemleri İrtibat Yetkilisi" multiline={2} />
              <TextField control={c} name="contact_technical_liaison" label="Teknik İşlemler İrtibat Yetkilisi" multiline={2} />
            </CardContent>
          </Card>

          {/* 6. Açıklama */}
          <Card>
            <CardContent className="pt-6">
              <TextField control={c} name="notes" label="Açıklama" multiline={3} placeholder="Onaycılar için not (opsiyonel)" />
            </CardContent>
          </Card>

          {/* 7. Belgeler */}
          <Card>
            <CardHeader>
              <CardTitle>Belgeler</CardTitle>
              <CardDescription>
                {isEditMode
                  ? "Belgeler anında güncellenir: yüklediğiniz dosya hemen eklenir, sildiğiniz dosya hemen kaldırılır."
                  : "Yalnız PDF. Sözleşme ve eklerinin her sayfasına Genel Müdür onayında kaşe ve imza basılır."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {isEditMode && editId ? (
                <RequestEditAttachments requestId={editId} workflowCode={CONTRACT_COVER_CODE} disabled={isSubmitting} />
              ) : setup.slots.length === 0 ? (
                <p className="text-sm text-destructive">Belge alanları yüklenemedi. Sayfayı yenileyin.</p>
              ) : (
                setup.slots.map((slot) => (
                  <div key={slot.key} className="space-y-1">
                    <PendingAttachmentsField
                      label={slot.isRequired ? `${slot.label} *` : slot.label}
                      files={pendingBySlot[slot.key] ?? []}
                      onFilesChange={(files) => setPendingBySlot((prev) => ({ ...prev, [slot.key]: files }))}
                      rules={slot.rules}
                      disabled={isSubmitting}
                    />
                    <p className="text-xs text-muted-foreground">{slot.hint}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {revisionResponse.visible && (
            <Card>
              <CardContent className="pt-6">
                <RevisionResponseField state={revisionResponse} disabled={isSubmitting} />
              </CardContent>
            </Card>
          )}

          {!isEditMode && (
            <SignaturePanel
              signatureText={setup.signatureInfo.signatureText}
              signatureFont={setup.signatureInfo.signatureFont}
              isAccepted={signatureAccepted}
              onAcceptChange={setSignatureAccepted}
              title="SÖZLEŞME İLGİLİSİ İMZASI"
              description="Bu sözleşme kapağını imzanızla onaya göndereceksiniz:"
              disabled={isSubmitting}
            />
          )}

          {!isEditMode && missingRequiredSlots.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Göndermek için zorunlu belge: {missingRequiredSlots.map((x) => x.label).join(", ")}
            </p>
          )}

          <div className="flex gap-4">
            <Button type="button" variant="outline" onClick={() => router.back()} disabled={isSubmitting}>
              İptal
            </Button>
            <Button type="submit" disabled={isSubmitting || !canSubmit}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditMode ? "Güncelle ve Gönder" : "İmzala ve Onaya Gönder"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
