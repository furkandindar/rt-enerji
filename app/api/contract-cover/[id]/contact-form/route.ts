import { NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { authorizePdfAccess } from "@/lib/pdf/authorize-pdf-access";
import { buildContentDisposition } from "@/lib/pdf/file-naming";
import { generateContractContactFormPDF } from "@/lib/pdf/contract-contact-form";
import { CONTRACT_COVER_CODE } from "@/lib/contract-cover/constants";
import { readStampedDocuments } from "@/lib/contract-cover/documents";

// GET /api/contract-cover/[id]/contact-form — Sözleşme İletişim Formu PDF'i. GM adımından
// sonra kaşeli + imzalı kopya, öncesinde anlık üretim.
// Yetki: talep PDF'iyle aynı kural (authorizePdfAccess: talep sahibi / onaycı (vekil dahil) /
// Admin / Müdür). Yetki doğrulandıktan sonra veri service role ile okunur.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const { id } = await params;

    const auth = await authorizePdfAccess(supabase, id);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const wf = auth.requestData.workflow_definition;
    const code = Array.isArray(wf) ? wf[0]?.code : wf?.code;
    if (code !== CONTRACT_COVER_CODE) {
      return NextResponse.json({ error: "Bu talep bir sözleşme kapağı değil" }, { status: 400 });
    }

    const db = createServiceRoleClient();
    const { data: cc } = await db.from("contract_cover_requests").select("stamped_documents").eq("request_id", id).single();
    const stampedContact = readStampedDocuments(cc?.stamped_documents).find((d) => d.kind === "contact_form");
    let buffer: Buffer;
    if (stampedContact) {
      const { data: blob, error } = await db.storage.from("request-documents").download(stampedContact.path);
      if (error || !blob) throw new Error(`Kaşeli iletişim formu indirilemedi: ${error?.message}`);
      buffer = Buffer.from(await blob.arrayBuffer());
    } else {
      buffer = await generateContractContactFormPDF({ requestId: id, supabase: db });
    }
    const fileName = `SOZLESME-ILETISIM-FORMU_${auth.requestData.request_no ?? id}.pdf`;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": buildContentDisposition(fileName, "inline"),
        "Content-Length": buffer.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error("[contract-cover contact-form] error:", error);
    return NextResponse.json({ error: "İletişim formu oluşturulamadı" }, { status: 500 });
  }
}
