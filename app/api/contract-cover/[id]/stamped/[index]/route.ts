import { NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { authorizePdfAccess } from "@/lib/pdf/authorize-pdf-access";
import { buildContentDisposition } from "@/lib/pdf/file-naming";
import { CONTRACT_COVER_CODE } from "@/lib/contract-cover/constants";
import { readStampedDocuments, stampedDocumentLabels } from "@/lib/contract-cover/documents";

// GET /api/contract-cover/[id]/stamped/[index] — GM adımında kaşe + imza basılmış belge
// (stamped_documents sırası). Yetki talep PDF'iyle aynı (authorizePdfAccess); dosya
// request-documents'tan service role ile okunur.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; index: string }> }
) {
  try {
    const supabase = await createClient();
    const { id, index } = await params;

    const auth = await authorizePdfAccess(supabase, id);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const wf = auth.requestData.workflow_definition;
    const code = Array.isArray(wf) ? wf[0]?.code : wf?.code;
    if (code !== CONTRACT_COVER_CODE) {
      return NextResponse.json({ error: "Bu talep bir sözleşme kapağı değil" }, { status: 400 });
    }

    const db = createServiceRoleClient();
    const { data: cc } = await db
      .from("contract_cover_requests")
      .select("stamped_documents")
      .eq("request_id", id)
      .single();
    const docs = readStampedDocuments(cc?.stamped_documents);
    const i = Number(index);
    const doc = Number.isInteger(i) && i >= 0 ? docs[i] : undefined;
    if (!doc) return NextResponse.json({ error: "Kaşeli belge bulunamadı" }, { status: 404 });

    const { data: blob, error } = await db.storage.from("request-documents").download(doc.path);
    if (error || !blob) return NextResponse.json({ error: "Belge indirilemedi" }, { status: 500 });
    const bytes = new Uint8Array(await blob.arrayBuffer());

    const base = doc.file_name.replace(/\.pdf$/i, "");
    const fileName = `KASELI_${stampedDocumentLabels[doc.kind] ?? "Belge"}_${base}_${auth.requestData.request_no ?? id}.pdf`;
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": buildContentDisposition(fileName, "inline"),
        "Content-Length": bytes.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error("[contract-cover stamped] error:", error);
    return NextResponse.json({ error: "Belge açılamadı" }, { status: 500 });
  }
}
