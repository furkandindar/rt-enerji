// Sözleşme Kapağı (REBV-46) — sunucu: kaşeli belgeler, onay paketi ve birleşik arşiv.
//
// 1) Genel Müdür adımı (contract_stamp_sign): stampContractDocuments — İletişim Formu +
//    sözleşme + eklerin HER sayfasına şirket kaşesi + GM'in kanvas imzası basılır; kaşeli
//    kopyalar request-documents'a yazılır, liste contract_cover_requests.stamped_documents.
//    Karar ucu bunu kararı kaydetmeden ÖNCE çalıştırır: PDF okunamazsa onay verilmez.
// 2) COMPLETION'a girişte buildContractPackage('approval'): kapak + kaşeli belgeler +
//    Mukayese + Olur → requests.pdf_path (asistan kapağı buradan basar, YKB imzalar).
// 3) Süreç bitince buildContractPackage('archive'): YKB imzalı kapak taraması + kaşeli
//    belgeler + Mukayese + Olur → tek birleşik arşiv (Saadet, 10819 s.11), SharePoint.
// Orijinal ekler (Mukayese / Olur dahil) workflow-attachments'ta olduğu gibi kalır.
// Tüm okuma/yazma service role ile — yetki kontrolü çağıranda yapılmıştır.

import { PDFDocument } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { stampPDF, loadStampImage } from "@/lib/pdf/stamp-pdf";
import { generateRequestPDF } from "@/lib/pdf/generate-request-pdf";
import { generateContractContactFormPDF } from "@/lib/pdf/contract-contact-form";
import { CONTACT_FORM_STAMP_RATIO } from "@/lib/pdf/contract-contact-form-pdf-template";
import { uploadRequestPDF } from "@/lib/storage/upload-request-pdf";
import { CONTRACT_ATTACHMENT_KEY, STAMPED_ATTACHMENT_KEYS, type ContractAttachmentKey } from "./constants";
import { readStampedDocuments, type StampedDocument, type StampedDocumentKind } from "./display";

// İstemci de kullandığı için tipler/etiketler display.ts'te (sunucu kodu client'a taşınmasın)
export { readStampedDocuments, stampedDocumentLabels, type StampedDocument, type StampedDocumentKind } from "./display";

const DOCS_BUCKET = "request-documents";
const ATTACHMENTS_BUCKET = "workflow-attachments";

/** Kullanıcıya gösterilebilir hata (karar ucu 400 döner) */
export class ContractStampError extends Error {}

interface ContractAttachmentRow {
  id: string;
  file_name: string;
  file_path: string;
  key: ContractAttachmentKey | null;
}

async function loadAttachments(db: SupabaseClient, requestId: string): Promise<ContractAttachmentRow[]> {
  const { data, error } = await db
    .from("request_attachments")
    .select("id, file_name, file_path, uploaded_at, config:workflow_step_attachments(attachment_key)")
    .eq("request_id", requestId)
    .order("uploaded_at", { ascending: true });
  if (error) throw new Error(`Ekler okunamadı: ${error.message}`);
  return (data ?? []).map((a) => {
    const cfg = (Array.isArray(a.config) ? a.config[0] : a.config) as { attachment_key: string | null } | null;
    return {
      id: a.id,
      file_name: a.file_name,
      file_path: a.file_path,
      key: (cfg?.attachment_key ?? null) as ContractAttachmentKey | null,
    };
  });
}

async function download(db: SupabaseClient, bucket: string, path: string): Promise<Uint8Array> {
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`İndirilemedi (${bucket}/${path}): ${error?.message ?? "boş"}`);
  return new Uint8Array(await data.arrayBuffer());
}

async function upload(db: SupabaseClient, path: string, bytes: Buffer | Uint8Array): Promise<void> {
  const { error } = await db.storage.from(DOCS_BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`Yüklenemedi (${path}): ${error.message}`);
}

const byKey = (atts: ContractAttachmentRow[], key: ContractAttachmentKey) => atts.filter((a) => a.key === key);

/**
 * GM adımı: kaşe + imza basılmış belgeleri üretir ve kaydeder. ContractStampError →
 * kullanıcıya gösterilir (eksik sözleşme, kaşe yok, okunamayan PDF).
 */
export async function stampContractDocuments(opts: {
  requestId: string;
  signatureDataUrl: string;
  signerEmployeeId: string;
  /** Vekaleten imzada kaşenin altına "X adına vekaleten: Y" (REBV-51) */
  onBehalfNote?: string;
}): Promise<StampedDocument[]> {
  const db = createServiceRoleClient();

  const { data: cc, error: ccError } = await db
    .from("contract_cover_requests")
    .select("id, company_id, stamped_documents")
    .eq("request_id", opts.requestId)
    .single();
  if (ccError || !cc) throw new Error(`Sözleşme kapağı bulunamadı: ${ccError?.message ?? opts.requestId}`);

  const { data: stamp } = await db
    .from("stamps")
    .select("image_path, width, height")
    .eq("company_id", cc.company_id)
    .eq("is_active", true)
    .maybeSingle();
  if (!stamp) throw new ContractStampError("Sözleşme şirketinin kaşesi tanımlı değil; Bilgi İşlem ile iletişime geçin.");

  const attachments = await loadAttachments(db, opts.requestId);
  const toStamp = STAMPED_ATTACHMENT_KEYS.flatMap((key) => byKey(attachments, key));
  if (!toStamp.some((a) => a.key === CONTRACT_ATTACHMENT_KEY.CONTRACT)) {
    throw new ContractStampError("Sözleşme dosyası yüklenmemiş; talep sahibinden revize isteyin.");
  }

  const stampImageBytes = await loadStampImage(stamp.image_path);
  const common = {
    stampImageBytes,
    stampWidth: stamp.width,
    stampHeight: stamp.height,
    selectedPages: "all",
    signatureImageDataUrl: opts.signatureDataUrl,
    onBehalfNote: opts.onBehalfNote,
  };

  const batch = Date.now();
  const folder = `contract-cover/${opts.requestId}`;
  const docs: StampedDocument[] = [];

  const save = async (kind: StampedDocumentKind, attachmentId: string | null, fileName: string, bytes: Buffer) => {
    const path = `${folder}/${batch}_${docs.length + 1}_${kind}.pdf`;
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    await upload(db, path, bytes);
    docs.push({ kind, attachment_id: attachmentId, file_name: fileName, path, pages });
  };

  // İletişim Formu: sağ alttaki kutuya
  const contactBytes = await generateContractContactFormPDF({ requestId: opts.requestId, supabase: db });
  const stampedContact = await stampPDF({
    ...common,
    pdfBytes: contactBytes,
    stampPosition: "bottom-right",
    stampXRatio: CONTACT_FORM_STAMP_RATIO.x,
    stampYRatio: CONTACT_FORM_STAMP_RATIO.y,
  });
  await save("contact_form", null, "İletişim Formu.pdf", stampedContact);

  // Sözleşme + ekler: her sayfanın sağ altına
  for (const att of toStamp) {
    let stamped: Buffer;
    try {
      const original = await download(db, ATTACHMENTS_BUCKET, att.file_path);
      stamped = await stampPDF({ ...common, pdfBytes: original, stampPosition: "bottom-right" });
    } catch (err) {
      console.error("[contract-cover] stamping failed:", { requestId: opts.requestId, file: att.file_name, err });
      throw new ContractStampError(
        `"${att.file_name}" kaşelenemedi: PDF okunamadı (şifreli veya bozuk olabilir). Talep sahibinden revize isteyin.`
      );
    }
    await save(att.key === CONTRACT_ATTACHMENT_KEY.CONTRACT ? "contract" : "contract_annex", att.id, att.file_name, stamped);
  }

  const previous = readStampedDocuments(cc.stamped_documents);
  const { error: updateError } = await db
    .from("contract_cover_requests")
    .update({
      stamped_documents: docs as unknown as never,
      stamp_signed_at: new Date().toISOString(),
      stamp_signed_by_employee_id: opts.signerEmployeeId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", cc.id);
  if (updateError) throw new Error(`Kaşeli belgeler kaydedilemedi: ${updateError.message}`);

  // Önceki turun kaşeli kopyaları (revize sonrası yeniden imza) — en iyi çaba ile temizlenir
  const stale = previous.map((d) => d.path).filter((p) => !docs.some((d) => d.path === p));
  if (stale.length) {
    const { error } = await db.storage.from(DOCS_BUCKET).remove(stale);
    if (error) console.warn("[contract-cover] eski kaşeli belgeler silinemedi:", error.message);
  }

  return docs;
}

async function appendPdf(target: PDFDocument, bytes: Uint8Array | Buffer, label: string): Promise<void> {
  try {
    const src = await PDFDocument.load(bytes);
    const pages = await target.copyPages(src, src.getPageIndices());
    pages.forEach((p) => target.addPage(p));
  } catch (err) {
    console.error(`[contract-cover] birleştirilemedi: ${label}`, err);
  }
}

/**
 * Onay paketi ('approval': kapak PDF'i başta) veya birleşik arşiv ('archive': YKB imzalı
 * kapak taraması başta). Sıra: baş belge → İletişim Formu → sözleşme → ekler (kaşeli) →
 * Mukayese → Olur (orijinal). requests.pdf_path'i günceller.
 */
export async function buildContractPackage(opts: {
  requestId: string;
  mode: "approval" | "archive";
}): Promise<{ path: string; buffer: Buffer }> {
  const db = createServiceRoleClient();
  const { requestId, mode } = opts;

  const [{ data: cc, error: ccError }, { data: req, error: reqError }] = await Promise.all([
    db.from("contract_cover_requests").select("id, stamped_documents, signed_cover_path").eq("request_id", requestId).single(),
    db.from("requests").select("pdf_path").eq("id", requestId).single(),
  ]);
  if (ccError || !cc) throw new Error(`Sözleşme kapağı bulunamadı: ${ccError?.message ?? requestId}`);
  if (reqError || !req) throw new Error(`Talep bulunamadı: ${reqError?.message ?? requestId}`);

  const merged = await PDFDocument.create();

  // Baş belge
  let signedCoverPath: string | null = cc.signed_cover_path;
  if (mode === "approval") {
    await appendPdf(merged, await generateRequestPDF({ requestId, supabase: db, includeSensitive: true }), "kapak");
  } else {
    // Tekrar çalışırsa pdf_path artık arşivdir → taramayı kayıtlı yoldan al
    signedCoverPath = signedCoverPath ?? req.pdf_path;
    if (!signedCoverPath) throw new Error("YKB imzalı kapak taraması bulunamadı");
    await appendPdf(merged, await download(db, DOCS_BUCKET, signedCoverPath), "YKB imzalı kapak");
  }

  // Kaşeli belgeler (yoksa orijinal sözleşme/ekler — örn. GM adımı eski kodla geçtiyse)
  const stamped = readStampedDocuments(cc.stamped_documents);
  const attachments = await loadAttachments(db, requestId);
  if (stamped.length > 0) {
    for (const doc of stamped) await appendPdf(merged, await download(db, DOCS_BUCKET, doc.path), doc.file_name);
  } else {
    console.warn("[contract-cover] kaşeli belge yok, orijinaller eklenecek:", requestId);
    for (const key of STAMPED_ATTACHMENT_KEYS) {
      for (const att of byKey(attachments, key)) {
        await appendPdf(merged, await download(db, ATTACHMENTS_BUCKET, att.file_path), att.file_name);
      }
    }
  }

  // Mukayese + Olur en sonda, kaşesiz
  for (const key of [CONTRACT_ATTACHMENT_KEY.COMPARISON, CONTRACT_ATTACHMENT_KEY.OLUR] as const) {
    for (const att of byKey(attachments, key)) {
      await appendPdf(merged, await download(db, ATTACHMENTS_BUCKET, att.file_path), att.file_name);
    }
  }

  const buffer = Buffer.from(await merged.save());

  let path: string;
  if (mode === "approval") {
    path = await uploadRequestPDF({ requestId, pdfBuffer: buffer });
  } else {
    const now = new Date();
    path = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${requestId}_archive.pdf`;
    await upload(db, path, buffer);
    if (!cc.signed_cover_path) {
      await db
        .from("contract_cover_requests")
        .update({ signed_cover_path: signedCoverPath, updated_at: new Date().toISOString() })
        .eq("id", cc.id);
    }
  }

  const { error: pathError } = await db
    .from("requests")
    .update({ pdf_path: path, pdf_status: "success", pdf_last_error: null })
    .eq("id", requestId);
  if (pathError) console.error("[contract-cover] pdf_path yazılamadı:", pathError);

  return { path, buffer };
}
