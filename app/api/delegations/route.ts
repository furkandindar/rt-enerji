import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  DELEGATION_SELECT,
  groupDelegationRows,
  isDelegationAllowedWorkflow,
  type DelegationDbRow,
} from "@/lib/workflow/delegation";
import { notifyDelegationAssigned } from "@/lib/workflow/notification-service";
import { getUserAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/permissions";

// Vekalet listesi + tanımlama. Faz B / B2.
//
// GET  /api/delegations            → kendi vekaletleri (delegator VEYA delegate olduğu)
// GET  /api/delegations?scope=all  → delegations.manage_all: tüm vekaletler (RLS bu izne açar)
// POST /api/delegations            → vekalet tanımla — yalnız delegations.manage_all
//                                    (Genel Müdür = Admin, Yönetici; REBV-51 kararı)
//
// REBV-51: bir vekâlet birden fazla belge türünü kapsar. Her tür ayrı satırdır
// (yetki süreç bazlı çözülür), aynı kayıttaki satırlar group_id paylaşır; liste
// grup olarak döner (id = group_id).
//
// Yetki son savunma hattı RLS'tedir (approval_delegations_* politikaları);
// buradaki kontroller temiz hata mesajı içindir.

// Postgres hata kodları
const PG_EXCLUSION_VIOLATION = "23P01";
const PG_CHECK_VIOLATION = "23514";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const appUser = await getUserAccess(supabase);

    if (!appUser?.employee_id) {
      return NextResponse.json({ error: "User not linked to employee" }, { status: 400 });
    }

    const scope = request.nextUrl.searchParams.get("scope");
    const wantAll = scope === "all" && can(appUser, "delegations.manage_all");

    let query = supabase
      .from("approval_delegations")
      .select(DELEGATION_SELECT)
      .order("starts_at", { ascending: false });

    if (!wantAll) {
      query = query.or(
        `delegator_employee_id.eq.${appUser.employee_id},delegate_employee_id.eq.${appUser.employee_id}`
      );
    }

    const { data, error } = await query;
    if (error) {
      console.error("[delegations] list failed:", error);
      return NextResponse.json({ error: "Vekaletler yüklenemedi" }, { status: 500 });
    }

    const items = groupDelegationRows((data ?? []) as unknown as DelegationDbRow[]);

    return NextResponse.json({
      items,
      viewer_employee_id: appUser.employee_id,
      role: appUser.role,
    });
  } catch (err) {
    console.error("[delegations] GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const appUser = await getUserAccess(supabase);

    if (!appUser?.employee_id) {
      return NextResponse.json({ error: "User not linked to employee" }, { status: 400 });
    }

    // REBV-51: vekâleti yalnız Genel Müdür + admin tanımlar (RLS insert politikası da aynı)
    if (!can(appUser, "delegations.manage_all")) {
      return NextResponse.json(
        { error: "Vekalet tanımlama yetkiniz yok" },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      delegate_employee_id?: string;
      delegator_employee_id?: string;
      workflow_codes?: string[];
      /** Eski istemci (tek tür) */
      workflow_code?: string;
      starts_at?: string;
      ends_at?: string;
      reason?: string;
    };

    // 1) Delegator: varsayılan kendisi; yetkili herkes adına tanımlayabilir
    const delegatorEmployeeId = body.delegator_employee_id || appUser.employee_id;

    // 2) Vekil
    const delegateEmployeeId = body.delegate_employee_id?.trim();
    if (!delegateEmployeeId) {
      return NextResponse.json({ error: "Vekil seçilmedi" }, { status: 400 });
    }
    if (delegateEmployeeId === delegatorEmployeeId) {
      return NextResponse.json({ error: "Kişi kendisini vekil olarak tanımlayamaz" }, { status: 400 });
    }

    // 3) Belge türleri (REBV-51: çoklu; İK onay formları hariç)
    const requestedCodes = [
      ...new Set(
        (Array.isArray(body.workflow_codes) ? body.workflow_codes : body.workflow_code ? [body.workflow_code] : [])
          .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
          .map((c) => c.trim())
      ),
    ];
    if (requestedCodes.length === 0) {
      return NextResponse.json({ error: "En az bir belge türü seçin" }, { status: 400 });
    }
    const blocked = requestedCodes.filter((c) => !isDelegationAllowedWorkflow(c));
    if (blocked.length > 0) {
      return NextResponse.json(
        { error: "Seçilen belge türlerinden bazıları vekalete kapalıdır" },
        { status: 400 }
      );
    }

    const { data: workflowRows } = await supabase
      .from("workflow_definitions")
      .select("id, code, name")
      .in("code", requestedCodes)
      .eq("is_active", true);

    const workflows = (workflowRows ?? []) as { id: string; code: string; name: string }[];
    if (workflows.length !== requestedCodes.length) {
      return NextResponse.json({ error: "Belge türü bulunamadı" }, { status: 400 });
    }
    workflows.sort((a, b) => a.name.localeCompare(b.name, "tr"));

    // 4) Tarihler (ISO/timestamptz; UI Europe/Istanbul girişini lib/timezone ile çevirir)
    const startsAt = body.starts_at ? new Date(body.starts_at) : null;
    const endsAt = body.ends_at ? new Date(body.ends_at) : null;
    if (!startsAt || isNaN(startsAt.getTime()) || !endsAt || isNaN(endsAt.getTime())) {
      return NextResponse.json({ error: "Başlangıç ve bitiş tarihi zorunludur" }, { status: 400 });
    }
    if (endsAt <= startsAt) {
      return NextResponse.json({ error: "Bitiş tarihi başlangıçtan sonra olmalıdır" }, { status: 400 });
    }
    if (endsAt <= new Date()) {
      return NextResponse.json({ error: "Bitiş tarihi geçmişte olamaz" }, { status: 400 });
    }

    // 5) Vekil: aktif çalışan + uygulama hesabı olmalı (yoksa bildirim/işlem yapamaz)
    const { data: delegate } = await supabase
      .from("employees")
      .select("id, first_name, last_name, status")
      .eq("id", delegateEmployeeId)
      .maybeSingle();

    if (!delegate || delegate.status !== "ACTIVE") {
      return NextResponse.json({ error: "Vekil aktif bir çalışan olmalıdır" }, { status: 400 });
    }

    const { data: delegateAppUser } = await supabase
      .from("app_users")
      .select("id")
      .eq("employee_id", delegateEmployeeId)
      .maybeSingle();

    if (!delegateAppUser) {
      return NextResponse.json(
        { error: "Vekilin uygulama hesabı yok (giriş yapmamış çalışan vekil olamaz)" },
        { status: 400 }
      );
    }

    // 6a) Çakışma: aynı kişinin aynı türde, kesişen tarihli aktif vekaleti var mı?
    //     (EXCLUDE constraint son savunma; burada hangi türün çakıştığını söyleyebilmek için)
    const { data: overlapping } = await supabase
      .from("approval_delegations")
      .select("workflow_definition_id")
      .eq("delegator_employee_id", delegatorEmployeeId)
      .eq("status", "ACTIVE")
      .in("workflow_definition_id", workflows.map((w) => w.id))
      .lt("starts_at", endsAt.toISOString())
      .gt("ends_at", startsAt.toISOString());

    if (overlapping && overlapping.length > 0) {
      const clash = new Set(overlapping.map((o) => o.workflow_definition_id));
      const names = workflows.filter((w) => clash.has(w.id)).map((w) => w.name);
      return NextResponse.json(
        {
          error: `Bu tarih aralığında şu belge türleri için zaten aktif bir vekalet var: ${names.join(", ")}`,
        },
        { status: 409 }
      );
    }

    // 6b) Kaydet — tek INSERT (atomik), türler aynı group_id'yi paylaşır.
    //     Kullanıcı bağlamı → RLS insert politikası da doğrular.
    const groupId = crypto.randomUUID();
    const { data: createdRows, error: insertError } = await supabase
      .from("approval_delegations")
      .insert(
        workflows.map((workflow) => ({
          group_id: groupId,
          delegator_employee_id: delegatorEmployeeId,
          delegate_employee_id: delegateEmployeeId,
          workflow_definition_id: workflow.id,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          reason: body.reason?.trim() || null,
          created_by_user_id: user.id,
        }))
      )
      .select(DELEGATION_SELECT);

    const created = createdRows?.length
      ? groupDelegationRows(createdRows as unknown as DelegationDbRow[])[0]
      : null;

    if (insertError || !created) {
      if (insertError?.code === PG_EXCLUSION_VIOLATION) {
        return NextResponse.json(
          { error: "Bu tarih aralığında seçilen belge türlerinden biri için zaten aktif bir vekalet var" },
          { status: 409 }
        );
      }
      if (insertError?.code === PG_CHECK_VIOLATION) {
        return NextResponse.json({ error: "Geçersiz vekalet bilgisi" }, { status: 400 });
      }
      console.error("[delegations] insert failed:", insertError);
      return NextResponse.json({ error: "Vekalet kaydedilemedi" }, { status: 500 });
    }

    // 7) Bildirim: vekile (+ admin tanımladıysa delegator'a). Hata kaydı engellemesin.
    try {
      const { data: delegator } = await supabase
        .from("employees")
        .select("first_name, last_name")
        .eq("id", delegatorEmployeeId)
        .maybeSingle();
      const delegatorName = delegator
        ? `${delegator.first_name} ${delegator.last_name}`
        : "Onaycı";
      const delegateName = `${delegate.first_name} ${delegate.last_name}`;

      // Şu an delegator'ın önünde bekleyen (sırası gelmiş) onay sayısı — vekile bilgi
      const pendingCount = await countPendingAtTurn(
        delegatorEmployeeId,
        workflows.map((w) => w.id)
      );

      await notifyDelegationAssigned(supabase, {
        delegateEmployeeId,
        delegatorEmployeeId,
        delegatorName,
        delegateName,
        workflowNames: workflows.map((w) => w.name),
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        reason: body.reason?.trim() || null,
        pendingCount,
        createdByOther: delegatorEmployeeId !== appUser.employee_id,
      });
    } catch (notifErr) {
      console.error("[delegations] notification failed:", notifErr);
    }

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("[delegations] POST error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Delegator'ın verilen süreçlerde şu an sırası gelmiş PENDING onay sayısı.
 * Service-role: delegator'ın satırları tanımlayan kişiye (admin değilse) görünmez.
 * "current_step = sequence_order" PostgREST'te ifade edilemediği için JS'te sayılır;
 * hacim tek kişinin bekleyenleri kadar (küçük).
 */
async function countPendingAtTurn(
  delegatorEmployeeId: string,
  workflowDefinitionIds: string[]
): Promise<number> {
  const admin = createServiceRoleClient();
  const { data } = await admin
    .from("request_approvals")
    .select(
      "sequence_order, revision_cycle, request:requests!inner(current_step, status, current_revision_cycle, workflow_definition_id)"
    )
    .eq("approver_employee_id", delegatorEmployeeId)
    .eq("status", "PENDING")
    .in("request.workflow_definition_id", workflowDefinitionIds);

  return (data ?? []).filter((row) => {
    const r = Array.isArray(row.request) ? row.request[0] : row.request;
    if (!r) return false;
    return (
      (r.status === "PENDING" || r.status === "AWAITING_COMPLETION") &&
      r.current_step === row.sequence_order &&
      (r.current_revision_cycle ?? 0) === (row.revision_cycle ?? 0)
    );
  }).length;
}
