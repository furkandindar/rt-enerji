import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  notifyApprover,
  notifyRequestApproved,
  notifyRequestRejected,
  notifyTaskReturnReported,
} from "./notification-service";
import { getEmployeeFullName, formatActingName } from "./delegation";
import { mentionContextLabel } from "./mentions-shared";
import { processMentions } from "./mentions";
import type { StampPosition } from "./types";
import { buildAndUploadRequestPDF } from "@/lib/pdf/build-and-upload-request-pdf";
import { stampPDF, type StampPositionOverrides } from "@/lib/pdf/stamp-pdf";
import {
  enqueueSharePointSync,
  enqueueSharePointSyncFromStorage,
} from "@/lib/sharepoint/enqueue-sync";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { CONTRACT_COVER_CODE } from "@/lib/contract-cover/constants";
import { buildContractPackage } from "@/lib/contract-cover/documents";

// Onay/red kararının yan etkileri: PDF (kaşe dahil), bildirim, e-posta, @anma.
// Karar ucu (PATCH /api/approvals/[id]) talebi senkron ilerletir ve yanıtı hemen
// döner; bunlar yanıt sonrası after() içinde çalışır (REBV-47: prod'da bir onayın
// ~5 sn'sinin çoğu bu zincirdi). Hepsi zaten hata fırlatmıyor, kullanıcıya hata
// dönmüyordu (yalnız log) → taşımada görünürlük kaybı yok. Sıra korunur: önce PDF,
// sonra bildirim — talep sahibi e-postayı aldığında belge hazırdır.
// Yanıt sonrası oturum çerezine güvenilmez: tüm okuma/yazma service role ile
// (yetki kontrolü karar ucunda yapıldı).

export type DecisionOutcome =
  | { kind: "REJECTED" }
  /** Tüm adımlar bitti, COMPLETION fazı yok (izin, avans, kaşe vb.) */
  | { kind: "APPROVED_FINAL" }
  /** APPROVAL fazı bitti, COMPLETION fazına geçildi (Olur, Mukayese, görev vb.) */
  | { kind: "ENTERED_COMPLETION"; nextApproverEmployeeId: string | null }
  /** COMPLETION fazı da bitti */
  | { kind: "COMPLETION_FINISHED"; hasSignedPdfStep: boolean }
  /** Sonraki onaycıya geçildi */
  | { kind: "ADVANCED"; nextApproverEmployeeId: string | null };

export interface PostDecisionParams {
  outcome: DecisionOutcome;
  decision: "APPROVED" | "REJECTED";
  approvalId: string;
  requestId: string;
  requesterEmployeeId: string;
  workflowDefinitionId: string;
  /** Kararı fiilen veren (vekaletse vekil) */
  actorEmployeeId: string;
  /** Vekaleten verildiyse asıl onaycı; bildirimde "X (Y adına vekaleten)" */
  onBehalfOfEmployeeId: string | null;
  comment?: string;
  mentionedEmployeeIds: string[];
  /** Kaşeli belge son adımı: kaşe üstü canvas imzası */
  signatureDataUrl?: string;
}

export function schedulePostDecisionEffects(p: PostDecisionParams): void {
  after(async () => {
    try {
      await runPostDecisionEffects(p);
    } catch (err) {
      console.error("[post-decision] failed:", {
        requestId: p.requestId,
        approvalId: p.approvalId,
        err,
      });
    }
  });
}

async function runPostDecisionEffects(p: PostDecisionParams): Promise<void> {
  const db = createServiceRoleClient();

  const { data: workflowDef } = await db
    .from("workflow_definitions")
    .select("code, name")
    .eq("id", p.workflowDefinitionId)
    .single();
  const workflowName = workflowDef?.name || "Talep";
  const workflowCode = workflowDef?.code || "";

  // Kaşeli belgede bildirimde konu da gösterilir
  let stampSubject: string | undefined;
  if (workflowCode === "STAMP_APPROVAL") {
    const { data: stampReq } = await db
      .from("stamp_requests")
      .select("subject")
      .eq("request_id", p.requestId)
      .single();
    stampSubject = stampReq?.subject || undefined;
  }

  const { data: approverEmployee } = await db
    .from("employees")
    .select("first_name, last_name")
    .eq("id", p.actorEmployeeId)
    .single();
  let approverName = approverEmployee
    ? `${approverEmployee.first_name} ${approverEmployee.last_name}`
    : "Yönetici";
  if (p.onBehalfOfEmployeeId) {
    const onBehalfName = await getEmployeeFullName(db, p.onBehalfOfEmployeeId);
    approverName = formatActingName(approverName, onBehalfName);
  }

  const extras = { decidedByName: approverName, decisionComment: p.comment };

  // @mention: notu içeren asıl bildirimi alanlar ayrıca "sizden bahsedildi" almaz
  const commentDeliveredTo = new Set<string>();

  switch (p.outcome.kind) {
    case "REJECTED": {
      // Reddedilen talep için de PDF üretilir (müşteri talebi)
      await buildRejectedPdf(db, p.requestId, workflowCode);
      await notifyRequestRejected(
        db,
        p.requesterEmployeeId,
        p.requestId,
        workflowName,
        approverName,
        stampSubject,
        extras
      );
      commentDeliveredTo.add(p.requesterEmployeeId);
      break;
    }

    case "APPROVED_FINAL": {
      await buildFinalPdf(db, p, workflowCode);
      await notifyRequestApproved(db, p.requesterEmployeeId, p.requestId, workflowName, stampSubject, extras);
      commentDeliveredTo.add(p.requesterEmployeeId);
      break;
    }

    case "ENTERED_COMPLETION": {
      // Onay PDF'i (gerçekleşen tarihler henüz boş). SharePoint'e gitmez: enqueue
      // terminal olmayan statüleri atlar. Storage'daki ara PDF imza/tarama için gerekli.
      // Sözleşme Kapağı: kapak + GM adımında kaşelenmiş belgeler + Mukayese + Olur (REBV-46).
      try {
        if (workflowCode === CONTRACT_COVER_CODE) {
          const pkg = await buildContractPackage({ requestId: p.requestId, mode: "approval" });
          console.log("Contract cover approval package uploaded:", pkg.path);
        } else {
          const pdfPath = await buildAndUploadRequestPDF({ requestId: p.requestId, supabase: db });
          console.log("Approval phase PDF uploaded:", pdfPath);
        }
      } catch (pdfError) {
        console.error("Error generating approval phase PDF:", pdfError);
        const message = pdfError instanceof Error ? pdfError.message : String(pdfError);
        await db.from("requests").update({ pdf_status: "failed", pdf_last_error: message }).eq("id", p.requestId);
      }

      await notifyRequestApproved(db, p.requesterEmployeeId, p.requestId, workflowName, stampSubject, extras);
      commentDeliveredTo.add(p.requesterEmployeeId);

      if (p.outcome.nextApproverEmployeeId) {
        await notifyApprover(
          db,
          p.outcome.nextApproverEmployeeId,
          await getRequesterName(db, p.requesterEmployeeId),
          p.requestId,
          workflowName,
          stampSubject
        );
      }
      break;
    }

    case "COMPLETION_FINISHED": {
      if (!p.outcome.hasSignedPdfStep) {
        // Final PDF (gerçekleşen tarihler dolu, üzerine yazar) + SharePoint
        try {
          const pdfPath = await buildAndUploadRequestPDF({ requestId: p.requestId, supabase: db });
          console.log("Final PDF uploaded:", pdfPath);
        } catch (pdfError) {
          console.error("Error generating final PDF:", pdfError);
        }
      } else if (workflowCode === CONTRACT_COVER_CODE) {
        // Sözleşme Kapağı: YKB imzalı kapak taraması + kaşeli belgeler + Mukayese + Olur
        // → tek birleşik arşiv (Saadet, 10819 s.11). Tarama signed_cover_path'te saklanır.
        try {
          const archive = await buildContractPackage({ requestId: p.requestId, mode: "archive" });
          const requestId = p.requestId;
          archiveLater("contract-cover", () =>
            enqueueSharePointSync({ requestId, pdfBuffer: archive.buffer, supabasePdfPath: archive.path })
          );
        } catch (archiveError) {
          console.error("Error building contract cover archive:", archiveError);
          const message = archiveError instanceof Error ? archiveError.message : String(archiveError);
          await db.from("requests").update({ pdf_status: "failed", pdf_last_error: message }).eq("id", p.requestId);
        }
      } else {
        // ykb_signed_pdf adımı: pdf_path'te asistanın yüklediği ıslak imzalı tarama
        // duruyor. Taslağı yeniden üretmek onu ezerdi → O TARAMA arşivlenir. pdf_path
        // taze okunur (tarama önceki bir karar adımında yazılmış olabilir).
        const requestId = p.requestId;
        archiveLater("signed-pdf", async () => {
          const { data: reqRow } = await db
            .from("requests")
            .select("pdf_path")
            .eq("id", requestId)
            .maybeSingle();
          if (reqRow?.pdf_path) {
            await enqueueSharePointSyncFromStorage({ requestId, supabasePdfPath: reqRow.pdf_path });
          } else {
            console.warn("[post-decision] imzalı tarama arşivlenemedi — pdf_path boş:", requestId);
          }
        });
      }

      await notifyRequestApproved(db, p.requesterEmployeeId, p.requestId, workflowName, stampSubject, extras);
      commentDeliveredTo.add(p.requesterEmployeeId);

      // Görev dönüşü bildirildi → Genel Koordinatör'e bilgi (REBV-55; onay adımı yok)
      if (workflowCode === "TRAVEL_ASSIGNMENT") {
        try {
          await notifyTaskReturnReported(db, p.requestId);
        } catch (err) {
          console.error("[post-decision] görev dönüşü bildirimi gönderilemedi:", { requestId: p.requestId, err });
        }
      }
      break;
    }

    case "ADVANCED": {
      if (p.outcome.nextApproverEmployeeId) {
        await notifyApprover(
          db,
          p.outcome.nextApproverEmployeeId,
          await getRequesterName(db, p.requesterEmployeeId),
          p.requestId,
          workflowName,
          stampSubject
        );
      }
      break;
    }
  }

  // @mention: karar kaydedildi ve asıl bildirimler gitti; anmalar en son
  if (p.comment?.trim() && p.mentionedEmployeeIds.length > 0) {
    try {
      await processMentions({
        requestId: p.requestId,
        approvalId: p.approvalId,
        source: "DECISION",
        note: p.comment,
        mentionedEmployeeIds: p.mentionedEmployeeIds,
        actorEmployeeId: p.actorEmployeeId,
        actorName: approverName,
        workflowName,
        contextLabel: mentionContextLabel("DECISION", p.decision),
        alreadyNotifiedEmployeeIds: [...commentDeliveredTo],
      });
    } catch (err) {
      console.error("[mentions] processing failed:", { requestId: p.requestId, err });
    }
  }
}

async function getRequesterName(db: SupabaseClient, requesterEmployeeId: string): Promise<string> {
  const { data: requester } = await db
    .from("employees")
    .select("first_name, last_name")
    .eq("id", requesterEmployeeId)
    .single();
  return requester ? `${requester.first_name} ${requester.last_name}` : "Bir çalışan";
}

/**
 * Reddedilen talebin PDF'i. STAMP_APPROVAL: kaşeli PDF üretilemez, yüklenen orijinal
 * pdf_path'e kopyalanır ve arşive (Reddedilen) gönderilir. Diğerleri standart hat.
 */
async function buildRejectedPdf(db: SupabaseClient, requestId: string, workflowCode: string): Promise<void> {
  try {
    if (workflowCode === "STAMP_APPROVAL") {
      const { data: stampReq } = await db
        .from("stamp_requests")
        .select("original_pdf_path")
        .eq("request_id", requestId)
        .single();

      if (stampReq?.original_pdf_path) {
        const originalPdfPath: string = stampReq.original_pdf_path;
        await db.from("requests").update({ pdf_path: originalPdfPath }).eq("id", requestId);
        console.log("Rejected stamp request: original PDF path copied to pdf_path:", originalPdfPath);
        // Reddedilen kaşe talebi de arşive düşer (Reddedilen klasörü)
        archiveLater("stamp-rejected", () =>
          enqueueSharePointSyncFromStorage({ requestId, supabasePdfPath: originalPdfPath })
        );
      } else {
        console.warn("Rejected stamp request has no original_pdf_path:", requestId);
      }
    } else {
      console.log("Generating PDF for rejected request:", requestId);
      const pdfPath = await buildAndUploadRequestPDF({ requestId, supabase: db });
      console.log("Rejected request PDF uploaded:", pdfPath);
    }
  } catch (pdfError) {
    // PDF üretim hatası bildirimi engellemesin
    console.error("Error generating/uploading PDF for rejected request:", pdfError);
  }
}

/** Tüm adımlar bitti (COMPLETION fazı yok): kaşeli belge kaşelenir, diğerleri standart PDF. */
async function buildFinalPdf(db: SupabaseClient, p: PostDecisionParams, workflowCode: string): Promise<void> {
  try {
    if (workflowCode === "STAMP_APPROVAL") {
      await buildStampedPdf(db, p);
    } else {
      // generate + merge + Storage upload + pdf_path UPDATE + SharePoint (killswitch'li)
      const pdfPath = await buildAndUploadRequestPDF({ requestId: p.requestId, supabase: db });
      console.log("PDF uploaded successfully:", pdfPath);
    }
  } catch (pdfError) {
    // buildAndUploadRequestPDF kendi içinde pdf_status='failed' yazıyor; kaşe akışı
    // için defansif olarak burada da yazılır.
    console.error("Error generating/uploading PDF:", pdfError);
    const message = pdfError instanceof Error ? pdfError.message : String(pdfError);
    await db.from("requests").update({ pdf_status: "failed", pdf_last_error: message }).eq("id", p.requestId);
  }
}

/** Kaşeli belge: orijinale kaşe + onaylayanın (GM) imzası basılır, Storage + SharePoint. */
async function buildStampedPdf(db: SupabaseClient, p: PostDecisionParams): Promise<void> {
  console.log("Stamp approval completed, generating stamped PDF for request:", p.requestId);

  const { data: stampRequest } = await db
    .from("stamp_requests")
    .select("*, stamp:stamps(*)")
    .eq("request_id", p.requestId)
    .single();

  if (!stampRequest || !stampRequest.stamp) {
    console.error("Stamp request or stamp not found for request:", p.requestId);
    await db
      .from("requests")
      .update({ pdf_status: "failed", pdf_last_error: "Stamp request or stamp not found" })
      .eq("id", p.requestId);
    return;
  }

  // Onaylayanın (GM) imza bilgileri
  const { data: gmEmployee } = await db
    .from("employees")
    .select("first_name, last_name, signature_text, signature_font")
    .eq("id", p.actorEmployeeId)
    .single();

  const gmSignatureText =
    gmEmployee?.signature_text || (gmEmployee ? `${gmEmployee.first_name} ${gmEmployee.last_name}` : undefined);

  // Vekaleten kaşe (REBV-51): imza vekilindir; kaşenin altına kimin adına kimin
  // imzaladığı yazılır (diğer PDF'lerdeki "Vekaleten: <vekil>" notunun karşılığı).
  let onBehalfNote: string | undefined;
  if (p.onBehalfOfEmployeeId) {
    const delegatorName = (await getEmployeeFullName(db, p.onBehalfOfEmployeeId)) ?? "Onaycı";
    const actorName = gmEmployee ? `${gmEmployee.first_name} ${gmEmployee.last_name}`.trim() : "vekil";
    onBehalfNote = `${delegatorName} adına vekaleten: ${actorName}`;
  }

  const stampedPdfBuffer = await stampPDF({
    originalPdfPath: stampRequest.original_pdf_path,
    stampImagePath: stampRequest.stamp.image_path,
    stampWidth: stampRequest.stamp.width,
    stampHeight: stampRequest.stamp.height,
    stampPosition: stampRequest.stamp_position as StampPosition,
    selectedPages: stampRequest.selected_pages,
    stampXRatio: stampRequest.stamp_x_ratio,
    stampYRatio: stampRequest.stamp_y_ratio,
    stampPositionOverrides: stampRequest.stamp_position_overrides as StampPositionOverrides | null,
    signatureText: gmSignatureText,
    signatureFont: gmEmployee?.signature_font || undefined,
    signatureImageDataUrl: p.signatureDataUrl,
    onBehalfNote,
  });

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const stampedPdfPath = `${year}/${month}/stamp_${Date.now()}_stamped.pdf`;

  const { error: uploadError } = await db.storage
    .from("request-documents")
    .upload(stampedPdfPath, stampedPdfBuffer, { contentType: "application/pdf", upsert: false });

  if (uploadError) {
    console.error("Error uploading stamped PDF:", uploadError);
    await db
      .from("requests")
      .update({ pdf_status: "failed", pdf_last_error: `Stamp upload: ${uploadError.message}` })
      .eq("id", p.requestId);
    return;
  }

  await db.from("stamp_requests").update({ stamped_pdf_path: stampedPdfPath }).eq("id", stampRequest.id);
  await db
    .from("requests")
    .update({ pdf_path: stampedPdfPath, pdf_status: "success", pdf_last_error: null })
    .eq("id", p.requestId);
  console.log("Stamped PDF uploaded and saved:", stampedPdfPath);

  // SharePoint — kaşeli akış buildAndUploadRequestPDF kullanmadığı için manuel
  archiveLater("stamp", () =>
    enqueueSharePointSync({
      requestId: p.requestId,
      pdfBuffer: stampedPdfBuffer,
      supabasePdfPath: stampedPdfPath,
    })
  );
}

/**
 * SharePoint arşivi bildirimi bekletmesin (buildAndUploadRequestPDF ile aynı davranış):
 * ayrı bir after() görevi. after() iç içe çağrılabilir (Next.js AfterContext).
 */
function archiveLater(label: string, task: () => Promise<unknown>): void {
  after(async () => {
    try {
      await task();
    } catch (err) {
      console.error(`[sharepoint-enqueue ${label}]`, err);
    }
  });
}
