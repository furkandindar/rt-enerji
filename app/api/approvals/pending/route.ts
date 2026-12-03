import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { APPROVAL_LIST_SELECT } from "@/lib/approvals/server-selects";
import { fillHrApprovalListNames } from "@/lib/hr-approval/list-names";

const ALLOWED_PAGE_SIZES = [10, 25, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 10;

// GET /api/approvals/pending - Kullanıcının bekleyen onayları (server-side paged)
//
// Query params:
//   - page, page_size: pagination
//   - workflow_code: opsiyonel, talep tipine göre filtrele (view'da
//     workflow_definition_code kolonu üzerinden)
//
// Response:
//   - items: page'in onayları (minimal nested select)
//   - total, page, page_size
//   - workflowDefinitions: filtre dropdown'unu beslemek için tüm aktif workflow'lar
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const searchParams = request.nextUrl.searchParams;

    const pageSize = (() => {
      const n = Number(searchParams.get("page_size"));
      return (ALLOWED_PAGE_SIZES as readonly number[]).includes(n)
        ? n
        : DEFAULT_PAGE_SIZE;
    })();
    const page = (() => {
      const n = Number(searchParams.get("page"));
      return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
    })();
    const workflowCode = searchParams.get("workflow_code");

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: appUser } = await supabase
      .from("app_users")
      .select("employee_id")
      .eq("id", user.id)
      .single();

    if (!appUser?.employee_id) {
      return NextResponse.json({ error: "User not linked to employee" }, { status: 400 });
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Step 1: view'dan paged id seti + count (+ opsiyonel workflow_code filtresi)
    // Sıra: onaycının kuyruğuna düşüş anı (queued_at), en eski en üstte.
    // created_at kullanılamaz — tüm adım satırları talep gönderiminde birlikte
    // yaratıldığı için o fiilen evrak tarihi (sql/feature_pending_approvals_queue_order.sql).
    let idQuery = supabase
      .from("v_user_pending_approvals")
      .select("id, queued_at", { count: "exact" })
      .order("queued_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (workflowCode) {
      idQuery = idQuery.eq("workflow_definition_code", workflowCode);
    }

    const { data: idRows, error: idError, count } = await idQuery;

    if (idError) {
      console.error("Error fetching pending approval ids:", idError);
      return NextResponse.json({ error: "Failed to fetch pending approvals" }, { status: 500 });
    }

    // Workflow definitions for filter dropdown (filtre değerinden bağımsız)
    const { data: workflowDefinitions } = await supabase
      .from("workflow_definitions")
      .select("id, code, name")
      .eq("is_active", true)
      .order("name", { ascending: true });

    const ids = (idRows ?? []).map((r) => r.id);
    if (ids.length === 0) {
      return NextResponse.json({
        items: [],
        total: count ?? 0,
        page,
        page_size: pageSize,
        workflowDefinitions: workflowDefinitions ?? [],
        viewer_employee_id: appUser.employee_id, // Vekalet (B2): satır approver ≠ ben ise \"vekaleten\"
      });
    }

    // Step 2: minimal liste select
    const { data: items, error: itemsError } = await supabase
      .from("request_approvals")
      .select(APPROVAL_LIST_SELECT)
      .in("id", ids);

    if (itemsError) {
      console.error("Error fetching pending approvals:", itemsError);
      return NextResponse.json({ error: "Failed to fetch pending approvals" }, { status: 500 });
    }
    // İK Onay formları: aday/çalışan adı (ücret dışı) onay zincirine de gösterilir.
    await fillHrApprovalListNames(items ?? []);

    // .in() sıra korumaz → step 1'in sırasını geri kur, queued_at'i ekle.
    const queuedAtById = new Map(
      (idRows ?? []).map((r) => [r.id as string, r.queued_at as string | null])
    );
    const rank = new Map(ids.map((id, i) => [id as string, i]));
    const ordered = (items ?? [])
      .map((item) => ({ ...item, queued_at: queuedAtById.get(item.id) ?? null }))
      .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));

    return NextResponse.json({
      items: ordered,
      total: count ?? 0,
      page,
      page_size: pageSize,
      workflowDefinitions: workflowDefinitions ?? [],
      viewer_employee_id: appUser.employee_id, // Vekalet (B2): satır approver ≠ ben ise \"vekaleten\"
    });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
