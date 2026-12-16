import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { ACTIONABLE_REQUEST_STATUSES } from "@/lib/workflow";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { getApprovalDetailSelect, getTypeJoinKey } from "@/lib/my-requests/server-selects";
import { getRequestContentAccess, applyRestrictedContentView } from "@/lib/workflow/content-access";
import { attachLeaveCompensation } from "@/lib/leave/compensation";
import { isValidYkbSignedPdfPath } from "@/lib/storage/ykb-signed-pdf-path";
import { resolveActingRights, NO_ACTING_RIGHTS, getEmployeeFullName } from "@/lib/workflow/delegation";
import { parseMentionIds } from "@/lib/workflow/mentions-shared";
import { schedulePostDecisionEffects, type DecisionOutcome } from "@/lib/workflow/post-decision-effects";
import { CONTRACT_SECTION } from "@/lib/contract-cover/constants";
import { parseStampDutyInput } from "@/lib/contract-cover/forms";
import { ContractStampError, stampContractDocuments } from "@/lib/contract-cover/documents";

// Karar sonrası PDF gen + merge + Storage upload + bildirim/e-posta + SharePoint enqueue
// yanıttan sonra after() içinde çalışır (lib/workflow/post-decision-effects.ts) ve
// fonksiyonun süre bütçesini paylaşır; Vercel default'u aşabilir → explicit.
export const maxDuration = 60;

// Postgres "canceling statement due to statement timeout"
const PG_STATEMENT_TIMEOUT = "57014";

// GET /api/approvals/[id] - Tek bir approval kaydını PendingApproval shape'inde döndürür.
// (top-level approval + nested request + tüm tip-spesifik detaylar).
// RLS, yalnızca yetkili kullanıcıların erişmesini garanti eder.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { id: approvalId } = await params;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // İki adımlı (type-aware) sorgu: önce hafif fetch ile workflow code
    // öğren, sonra sadece o tipin nested join'ini içeren full select.
    // Eski monolitik 13 join'lik select Postgres'te statement timeout
    // yiyebiliyordu (özellikle mukayese/expense gibi nested zincirlerde).

    // Step 1: hafif fetch — sadece workflow code lazım + erişim kontrolü (RLS)
    // RLS bu sorguyu yalnızca yetkili kullanıcıya açıyor; geçtiyse user authorize.
    const { data: head, error: headError } = await supabase
      .from("request_approvals")
      .select(`request:requests(workflow_definition:workflow_definitions(code))`)
      .eq("id", approvalId)
      .maybeSingle();

    if (headError) {
      console.error("Error fetching approval head:", headError);
      const isTimeout = headError.code === PG_STATEMENT_TIMEOUT;
      return NextResponse.json(
        { error: isTimeout ? "Sorgu zaman aşımına uğradı, lütfen tekrar deneyin." : "Failed to fetch approval" },
        { status: isTimeout ? 504 : 500 }
      );
    }
    // Onay satırı görünse bile talebin kendisi RLS'te görünmüyorsa (ör. kısıtlı süreç)
    // service-role ile tam veri dönülmez
    if (!head || !(head as { request?: unknown }).request) {
      return NextResponse.json({ error: "Approval not found" }, { status: 404 });
    }

    const workflowCode =
      (head as { request?: { workflow_definition?: { code?: string } | null } | null }).request
        ?.workflow_definition?.code ?? null;

    // Step 2: type-aware full select
    // Step 1'de RLS ile yetki doğrulandı; nested request.approvals'ın TÜM
    // satırlarını döndürebilmek için service-role kullanılıyor (RLS aynı tabloya
    // recursive sorguda is_approver_for_same_request'i kıryor → onaycı sadece
    // kendi satırını görüyordu; "Onay Adımı 4/1", boş Süreç Logu hatası buradan).
    const supabaseAdmin = createServiceRoleClient();
    const { data: approval, error } = await supabaseAdmin
      .from("request_approvals")
      .select(getApprovalDetailSelect(workflowCode))
      .eq("id", approvalId)
      .single();

    if (error) {
      console.error("Error fetching approval:", error);
      const isTimeout = error.code === PG_STATEMENT_TIMEOUT;
      return NextResponse.json(
        { error: isTimeout ? "Sorgu zaman aşımına uğradı, lütfen tekrar deneyin." : "Failed to fetch approval" },
        { status: isTimeout ? 504 : 500 }
      );
    }
    if (!approval) {
      return NextResponse.json({ error: "Approval not found" }, { status: 404 });
    }

    // mukayese_prices flat array
    const reqInApproval = (approval as {
      request?: {
        mukayese_request?: { items?: Array<{ prices?: unknown[] }>; prices?: unknown[] };
        current_revision_cycle?: number;
        approvals?: Array<{ revision_cycle?: number }>;
        all_approvals?: Array<{ revision_cycle?: number }>;
      };
    }).request;
    const m = reqInApproval?.mukayese_request;
    if (m?.items) m.prices = m.items.flatMap((it) => it.prices ?? []);

    // Faz 1 etkinlik logu: tüm cycle'ların onay kayıtlarını "all_approvals"
    // alanında orijinal haliyle bırakıyoruz. Aktif cycle filtresinden önce kopya alındı.
    if (reqInApproval && Array.isArray(reqInApproval.approvals)) {
      reqInApproval.all_approvals = [...reqInApproval.approvals];
    }

    // V5: nested approvals'ı aktif cycle'a filtrele
    if (reqInApproval) {
      const activeCycle = reqInApproval.current_revision_cycle ?? 0;
      if (Array.isArray(reqInApproval.approvals)) {
        reqInApproval.approvals = reqInApproval.approvals.filter(
          (a) => (a.revision_cycle ?? 0) === activeCycle
        );
      }
    }

    // İçerik kısıtlı süreç (İşe Giriş / İşten Çıkış Onay): tam veri service role ile
    // okunduğu için içeriği burada süz — onay zinciri ve admin formun ücret dışı
    // alanlarını görür; ücret, ekler ve PDF yalnız İK + Genel Müdür'e
    // (lib/workflow/content-access.ts, lib/hr-approval/salary-visibility.ts).
    const approvalRequestId = (approval as { request_id?: string }).request_id;
    if (reqInApproval && approvalRequestId) {
      const contentAccess = await getRequestContentAccess(supabase, approvalRequestId);
      if (!contentAccess.canView) {
        await applyRestrictedContentView(
          reqInApproval as Record<string, unknown>,
          approvalRequestId,
          workflowCode,
          getTypeJoinKey(workflowCode)
        );
      }
      // Yıllık İzin ücreti (REBV-48): yalnız talep sahibi + İK + Genel Müdür'e eklenir
      await attachLeaveCompensation(
        supabase,
        reqInApproval as Record<string, unknown>,
        approvalRequestId,
        workflowCode
      );
    }

    // Vekalet (B2): görüntüleyenin bu satırdaki işlem yetkisi + kimin adına.
    // UI "X adına vekaleten işlem yapıyorsunuz" şeridini ve buton görünürlüğünü buradan alır.
    const { data: viewerAppUser } = await supabase
      .from("app_users")
      .select("employee_id")
      .eq("id", user.id)
      .maybeSingle();
    const viewerEmployeeId = viewerAppUser?.employee_id ?? null;
    const approvalRow = approval as unknown as {
      approver_employee_id?: string;
      viewer?: unknown;
    };
    const acting =
      viewerEmployeeId && approvalRow.approver_employee_id
        ? await resolveActingRights(supabase, approvalId, approvalRow.approver_employee_id, viewerEmployeeId)
        : NO_ACTING_RIGHTS;
    // Üst seviye select'te approver join'i yok (approver yalnız request.approvals[]
    // içinde) → vekaleten ise adına işlem yapılan kişiyi ayrıca çek.
    let onBehalfOf: { id: string; first_name: string; last_name: string } | null = null;
    if (acting.isDelegate && approvalRow.approver_employee_id) {
      const { data: onBehalfEmployee } = await supabase
        .from("employees")
        .select("id, first_name, last_name")
        .eq("id", approvalRow.approver_employee_id)
        .maybeSingle();
      onBehalfOf = onBehalfEmployee ?? null;
    }
    approvalRow.viewer = {
      employee_id: viewerEmployeeId,
      can_act: acting.canAct,
      is_delegate: acting.isDelegate,
      on_behalf_of: onBehalfOf,
    };

    return NextResponse.json(approval);
  } catch (error) {
    console.error("Unexpected error in GET /api/approvals/[id]:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/approvals/[id] - Onay/Red ver
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { id } = await params;
    const body = await request.json();

    const { decision, comment, hr_fields, salary_consent_fields, onboarding_fields, separation_fields, travel_completion_fields, signature_data_url, ykb_signed_pdf_path, contract_stamp_duty_fields } = body as {
      decision: 'APPROVED' | 'REJECTED';
      comment?: string;
      hr_fields?: {
        remaining_days?: number;
        hr_note?: string;
        /** Yalnız Yıllık İzin; null = boş (zorunlu değil). lib/leave/compensation.ts */
        leave_wage_amount?: number | null;
      };
      salary_consent_fields?: {
        consent: boolean;
      };
      onboarding_fields?: {
        section_key: string;
        items: Record<string, { status: string; notes: string }>;
      };
      separation_fields?: {
        section_key: string;
        items: Record<string, { status: string; notes: string }>;
      };
      travel_completion_fields?: {
        actual_departure_at: string;
        actual_return_at: string;
        summary: string;
      };
      signature_data_url?: string;
      ykb_signed_pdf_path?: string;
      /** Sözleşme Kapağı — Muhasebe Müdürü damga vergisi adımı (REBV-46) */
      contract_stamp_duty_fields?: unknown;
    };

    if (!decision || !['APPROVED', 'REJECTED'].includes(decision)) {
      return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
    }

    // @mention: notta anılan kişiler (biçim burada, uygunluk anma işlenirken doğrulanır)
    const mentionParse = parseMentionIds((body as { mentionedEmployeeIds?: unknown }).mentionedEmployeeIds);
    if (!mentionParse.ok) {
      return NextResponse.json({ error: mentionParse.error }, { status: 400 });
    }

    // 1. Mevcut kullanıcının employee_id'sini al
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

    // 2. Approval kaydını getir ve kontrol et
    const { data: approval, error: approvalError } = await supabase
      .from("request_approvals")
      .select(`
        *,
        workflow_step:workflow_steps(*),
        request:requests(*)
      `)
      .eq("id", id)
      .single();

    if (approvalError || !approval) {
      return NextResponse.json({ error: "Approval not found" }, { status: 404 });
    }

    // Onaycı kontrolü — tek kaynak DB can_act_on_approval(): kendisi VEYA aktif vekil
    // (vekalet: docs/onay-havuzu-ve-vekalet-plan.md). Satır RLS ile zaten vekile açık.
    const acting = await resolveActingRights(
      supabase,
      id,
      approval.approver_employee_id,
      appUser.employee_id
    );
    if (!acting.canAct) {
      return NextResponse.json({ error: "You are not the approver" }, { status: 403 });
    }

    // Zaten işlem yapılmış mı?
    if (approval.status !== 'PENDING') {
      return NextResponse.json({ error: "Already processed" }, { status: 400 });
    }

    // V5: Aktif revize turuna ait mi? Eski cycle'ın PENDING kayıtları audit için duruyor,
    // onlara işlem yapılamaz.
    const requestData = approval.request;
    const stepData = approval.workflow_step;
    if ((approval.revision_cycle ?? 0) !== (requestData.current_revision_cycle ?? 0)) {
      return NextResponse.json({ error: "Approval belongs to an outdated revision cycle" }, { status: 409 });
    }

    // Sırası mı? (sequence_order — DYNAMIC_USER_LIST ile uyumlu)
    if (requestData.current_step !== approval.sequence_order) {
      return NextResponse.json({ error: "Not your turn to approve" }, { status: 400 });
    }

    // Talep hâlâ karar alınabilir bir statüde mi? Cancel route request_approvals'a
    // dokunmadığı için satır PENDING + current_step eşleşse bile talep CANCELLED'a
    // çekilmiş olabilir. O durumda red/onay vermek terminal final statüyü ezerdi
    // (CANCELLED → REJECTED gibi) → engelle. Bkz. lifecycle.ACTIONABLE_REQUEST_STATUSES.
    if (!(ACTIONABLE_REQUEST_STATUSES as readonly string[]).includes(requestData.status)) {
      return NextResponse.json(
        { error: "Talep artık işleme kapalı (iptal edilmiş veya sonuçlanmış)." },
        { status: 409 }
      );
    }

    // Buraya kadar yetki doğrulandı: işlem yetkisi DB'nin can_act_on_approval()
    // fonksiyonuyla kullanıcının kendi oturumunda çözüldü (kendisi VEYA aktif vekil),
    // sıra, aktif tur ve açık statü kontrol edildi. İş akışı durumunu (requests +
    // request_approvals + adımda doldurulan detay alanları) yalnız sunucu yazar:
    // authenticated'ın bu tablolara yazma yetkisi yok
    // (sql/hardening_2_server_side_state_writes.sql).
    const serviceDb = createServiceRoleClient();

    // 2a. Kaşeli belge: PDF'i basan SON onay adımında kaşe üstü canvas imzası zorunlu.
    // UI bunu zaten şart koşuyor; burada yoksa imzasız onay font-imza fallback'iyle
    // basılıp arşive gidiyordu. Ara adımlar (Bölüm Müdürü) imzasız onay verir.
    if (decision === 'APPROVED' && !signature_data_url?.trim()) {
      const { data: stampReq } = await supabase
        .from("stamp_requests")
        .select("id")
        .eq("request_id", requestData.id)
        .maybeSingle();

      if (stampReq) {
        // RLS onaycıya yalnız kendi satırını gösterir → zincir için service-role
        const { data: laterApprovals, error: laterError } = await createServiceRoleClient()
          .from("request_approvals")
          .select("id")
          .eq("request_id", requestData.id)
          .eq("revision_cycle", requestData.current_revision_cycle ?? 0)
          .gt("sequence_order", approval.sequence_order)
          .limit(1);

        if (laterError) {
          console.error("Error checking stamp approval chain:", laterError);
          return NextResponse.json({ error: "Onay zinciri kontrol edilemedi, lütfen tekrar deneyin." }, { status: 500 });
        }
        if (!laterApprovals?.length) {
          return NextResponse.json({ error: "Kaşeli belge imzalanmadan onaylanamaz" }, { status: 400 });
        }
      }
    }

    // 2b. Zorunlu attachment kontrolü (onay durumunda)
    if (decision === 'APPROVED') {
      const { data: requiredConfigs } = await supabase
        .from("workflow_step_attachments")
        .select("id, label")
        .eq("workflow_step_id", stepData.id)
        .eq("is_required", true);

      if (requiredConfigs && requiredConfigs.length > 0) {
        const { data: uploadedFiles } = await supabase
          .from("request_attachments")
          .select("step_attachment_config_id")
          .eq("request_id", requestData.id)
          .in("step_attachment_config_id", requiredConfigs.map((c: { id: string }) => c.id));

        const missingConfigs = requiredConfigs.filter(
          (c: { id: string }) => !uploadedFiles?.some((f: { step_attachment_config_id: string }) => f.step_attachment_config_id === c.id)
        );

        if (missingConfigs.length > 0) {
          const missingLabels = missingConfigs.map((c: { label: string }) => c.label).join(", ");
          return NextResponse.json({
            error: `Zorunlu ek dosyalar yüklenmemiş: ${missingLabels}`,
          }, { status: 400 });
        }
      }
    }

    // 2c. Sözleşme Kapağı — Genel Müdür kaşe + imza adımı (REBV-46). Kaşe üstü kanvas imzası
    // zorunlu; sözleşme + ekler + İletişim Formu kaşeleme KARAR KAYDEDİLMEDEN önce yapılır:
    // okunamayan PDF / eksik sözleşme varsa onay verilmez, GM nedeni hemen görür.
    if (decision === 'APPROVED' && stepData.form_section_key === CONTRACT_SECTION.STAMP_SIGN) {
      const sig = signature_data_url?.trim() ?? "";
      if (!sig.startsWith("data:image/png;base64,") || sig.length < 100) {
        return NextResponse.json({ error: "Sözleşme, kaşe üzerine imza çizilmeden onaylanamaz" }, { status: 400 });
      }
      let onBehalfNote: string | undefined;
      if (acting.isDelegate && acting.onBehalfOfEmployeeId) {
        const [delegatorName, actorName] = await Promise.all([
          getEmployeeFullName(serviceDb, acting.onBehalfOfEmployeeId),
          getEmployeeFullName(serviceDb, appUser.employee_id),
        ]);
        onBehalfNote = `${delegatorName ?? "Onaycı"} adına vekaleten: ${actorName ?? "vekil"}`;
      }
      try {
        await stampContractDocuments({
          requestId: requestData.id,
          signatureDataUrl: sig,
          signerEmployeeId: appUser.employee_id,
          onBehalfNote,
        });
      } catch (stampError) {
        if (stampError instanceof ContractStampError) {
          return NextResponse.json({ error: stampError.message }, { status: 400 });
        }
        console.error("Error stamping contract documents:", stampError);
        return NextResponse.json({ error: "Belgeler kaşelenemedi, lütfen tekrar deneyin." }, { status: 500 });
      }
    }

    // 3. FILL_AND_SIGN adımları için HR alanlarını güncelle (sadece onay durumunda)
    if (decision === 'APPROVED' && stepData.action_type === 'FILL_AND_SIGN' && stepData.form_section_key === 'hr_details') {
      // remaining_days zorunlu kontrol
      if (hr_fields?.remaining_days === undefined || hr_fields?.remaining_days === null) {
        return NextResponse.json({ error: "Kalan izin günü (remaining_days) zorunludur" }, { status: 400 });
      }

      // İzin Günü Karşılığı Ücret (REBV-48): opsiyonel; verildiyse geçerli olmalı
      const wageInput = hr_fields.leave_wage_amount;
      if (
        wageInput !== undefined &&
        wageInput !== null &&
        (typeof wageInput !== "number" || !Number.isFinite(wageInput) || wageInput < 0)
      ) {
        return NextResponse.json({ error: "İzin günü karşılığı ücret geçerli bir tutar olmalıdır" }, { status: 400 });
      }

      // leave_requests tablosunu güncelle
      const { data: leaveRequest } = await supabase
        .from("leave_requests")
        .select("id, leave_type")
        .eq("request_id", requestData.id)
        .single();

      if (leaveRequest) {
        // Ücret ayrı, RLS korumalı tabloda (yalnız talep sahibi + İK + Genel Müdür okur).
        // Yalnız Yıllık İzin; alan gönderilmediyse mevcut değere dokunma.
        if (leaveRequest.leave_type === "ANNUAL_LEAVE" && wageInput !== undefined) {
          const { error: wageError } = await serviceDb
            .from("leave_request_compensations")
            .upsert(
              {
                request_id: requestData.id,
                wage_amount: wageInput === null ? null : Math.round(wageInput * 100) / 100,
                entered_by_employee_id: appUser.employee_id,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "request_id" }
            );
          if (wageError) {
            console.error("Error saving leave wage:", wageError);
            return NextResponse.json({ error: "İzin ücreti kaydedilemedi" }, { status: 500 });
          }
        }

        const { error: hrUpdateError } = await serviceDb
          .from("leave_requests")
          .update({
            remaining_days: hr_fields.remaining_days,
            hr_note: hr_fields.hr_note || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", leaveRequest.id);

        if (hrUpdateError) {
          console.error("Error updating HR fields:", hrUpdateError);
          return NextResponse.json({ error: "Failed to update HR fields" }, { status: 500 });
        }

        console.log("HR fields updated successfully:", {
          remaining_days: hr_fields.remaining_days,
          hr_note: hr_fields.hr_note,
        });
      }
    }

    // 3b. FILL_AND_SIGN adımları için salary_deduction_consent güncelle (sadece onay durumunda)
    if (decision === 'APPROVED' && stepData.action_type === 'FILL_AND_SIGN' && stepData.form_section_key === 'salary_deduction_consent') {
      if (!salary_consent_fields?.consent) {
        return NextResponse.json({ error: "Maaş kesinti muvafakatı zorunludur" }, { status: 400 });
      }

      const { data: advanceRequest } = await supabase
        .from("salary_advance_requests")
        .select("id")
        .eq("request_id", requestData.id)
        .single();

      if (advanceRequest) {
        const { error: consentUpdateError } = await serviceDb
          .from("salary_advance_requests")
          .update({
            salary_deduction_consent: true,
            updated_at: new Date().toISOString(),
          })
          .eq("id", advanceRequest.id);

        if (consentUpdateError) {
          console.error("Error updating salary deduction consent:", consentUpdateError);
          return NextResponse.json({ error: "Failed to update salary deduction consent" }, { status: 500 });
        }

        console.log("Salary deduction consent updated successfully for request:", requestData.id);
      }
    }

    // 3c. FILL_AND_SIGN adımları için onboarding section alanlarını güncelle (sadece onay durumunda)
    if (decision === 'APPROVED' && stepData.action_type === 'FILL_AND_SIGN' && onboarding_fields?.section_key) {
      const validSections = ['section_2', 'section_3', 'section_4', 'section_5', 'section_5b', 'section_6'];
      if (!validSections.includes(onboarding_fields.section_key)) {
        return NextResponse.json({ error: "Geçersiz section key" }, { status: 400 });
      }

      if (!onboarding_fields.items || Object.keys(onboarding_fields.items).length === 0) {
        return NextResponse.json({ error: "Checklist alanları zorunludur" }, { status: 400 });
      }

      // onboarding_requests kaydını bul
      const { data: onboardingRequest } = await supabase
        .from("onboarding_requests")
        .select("id")
        .eq("request_id", requestData.id)
        .single();

      if (onboardingRequest) {
        // items'dan update objesi oluştur
        const updateData: Record<string, string | null> = {
          updated_at: new Date().toISOString(),
        };

        for (const [key, value] of Object.entries(onboarding_fields.items)) {
          updateData[`${key}_status`] = value.status;
          updateData[`${key}_notes`] = value.notes || null;
        }

        const { error: onboardingUpdateError } = await serviceDb
          .from("onboarding_requests")
          .update(updateData)
          .eq("id", onboardingRequest.id);

        if (onboardingUpdateError) {
          console.error("Error updating onboarding fields:", onboardingUpdateError);
          return NextResponse.json({ error: "Failed to update onboarding fields" }, { status: 500 });
        }

        console.log("Onboarding fields updated successfully for section:", onboarding_fields.section_key);
      }
    }

    // 3d. FILL_AND_SIGN adımları için separation section alanlarını güncelle (sadece onay durumunda)
    if (decision === 'APPROVED' && stepData.action_type === 'FILL_AND_SIGN' && separation_fields?.section_key) {
      const validSections = ['section_1', 'section_2', 'section_3', 'section_4', 'section_5', 'section_6', 'section_6b', 'section_7', 'section_8'];
      if (!validSections.includes(separation_fields.section_key)) {
        return NextResponse.json({ error: "Geçersiz section key" }, { status: 400 });
      }

      if (!separation_fields.items || Object.keys(separation_fields.items).length === 0) {
        return NextResponse.json({ error: "Checklist alanları zorunludur" }, { status: 400 });
      }

      // separation_requests kaydını bul
      const { data: separationRequest } = await supabase
        .from("separation_requests")
        .select("id")
        .eq("request_id", requestData.id)
        .single();

      if (separationRequest) {
        // items'dan update objesi oluştur
        const updateData: Record<string, string | null> = {
          updated_at: new Date().toISOString(),
        };

        for (const [key, value] of Object.entries(separation_fields.items)) {
          updateData[`${key}_status`] = value.status;
          updateData[`${key}_notes`] = value.notes || null;
        }

        const { error: separationUpdateError } = await serviceDb
          .from("separation_requests")
          .update(updateData)
          .eq("id", separationRequest.id);

        if (separationUpdateError) {
          console.error("Error updating separation fields:", separationUpdateError);
          return NextResponse.json({ error: "Failed to update separation fields" }, { status: 500 });
        }

        console.log("Separation fields updated successfully for section:", separation_fields.section_key);
      }
    }

    // 3e. FILL_AND_SIGN adımları için travel completion alanlarını güncelle
    // (V4: göreve giden kişi gerçekleşen tarihleri + görev özetini girer)
    if (decision === 'APPROVED' && stepData.action_type === 'FILL_AND_SIGN' && stepData.form_section_key === 'actual_dates') {
      if (!travel_completion_fields?.actual_departure_at || !travel_completion_fields?.actual_return_at) {
        return NextResponse.json({ error: "Gerçekleşen gidiş ve dönüş tarihleri zorunludur" }, { status: 400 });
      }
      if (!travel_completion_fields?.summary?.trim()) {
        return NextResponse.json({ error: "Görev özeti zorunludur" }, { status: 400 });
      }

      const { data: travelRequest } = await supabase
        .from("travel_assignment_requests")
        .select("id")
        .eq("request_id", requestData.id)
        .single();

      if (travelRequest) {
        const { error: travelUpdateError } = await serviceDb
          .from("travel_assignment_requests")
          .update({
            actual_departure_at: travel_completion_fields.actual_departure_at,
            actual_return_at: travel_completion_fields.actual_return_at,
            assignment_summary: travel_completion_fields.summary.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", travelRequest.id);

        if (travelUpdateError) {
          console.error("Error updating travel completion fields:", travelUpdateError);
          return NextResponse.json({ error: "Failed to update travel completion fields" }, { status: 500 });
        }

        console.log("Travel completion fields updated successfully");
      }
    }

    // 3f. Sözleşme Kapağı — Muhasebe Müdürü damga vergisi tutarı + paylaşımı (REBV-46).
    // Kolonlar oturuma kapalı (kolon düzeyi yetki); burada service role ile yazılır.
    if (
      decision === 'APPROVED' &&
      stepData.action_type === 'FILL_AND_SIGN' &&
      stepData.form_section_key === CONTRACT_SECTION.STAMP_DUTY
    ) {
      const parsedDuty = parseStampDutyInput(contract_stamp_duty_fields);
      if (!parsedDuty.ok) {
        return NextResponse.json({ error: parsedDuty.error }, { status: 400 });
      }
      const { data: dutyRows, error: dutyError } = await serviceDb
        .from("contract_cover_requests")
        .update({
          ...parsedDuty.data,
          stamp_duty_entered_by_employee_id: appUser.employee_id,
          stamp_duty_entered_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("request_id", requestData.id)
        .select("id");
      if (dutyError || !dutyRows?.length) {
        console.error("Error saving contract stamp duty:", dutyError);
        return NextResponse.json({ error: "Damga vergisi bilgileri kaydedilemedi" }, { status: 500 });
      }
    }

    // 3e. FILL_AND_SIGN COMPLETION adımı için YKB imzalı PDF path'ini uygula
    // (Mukayese Formu — YKB Asistanı yükledikten sonra requests.pdf_path'i overwrite eder)
    if (
      decision === 'APPROVED' &&
      stepData.action_type === 'FILL_AND_SIGN' &&
      stepData.form_section_key === 'ykb_signed_pdf'
    ) {
      if (!ykb_signed_pdf_path?.trim()) {
        return NextResponse.json({ error: "İmzalı PDF yüklenmeden onaylanamaz" }, { status: 400 });
      }
      // Yalnız yükleme ucunun bu talep için ürettiği yol kabul edilir (başka talebin
      // belgesini pdf_path'e bağlayıp PDF ucundan indirmeyi engeller)
      if (!isValidYkbSignedPdfPath(ykb_signed_pdf_path.trim(), requestData.id)) {
        return NextResponse.json({ error: "Geçersiz imzalı PDF yolu" }, { status: 400 });
      }

      const { error: pdfPathError } = await serviceDb
        .from("requests")
        .update({ pdf_path: ykb_signed_pdf_path.trim() })
        .eq("id", requestData.id);

      if (pdfPathError) {
        console.error("Error updating pdf_path with YKB signed PDF:", pdfPathError);
        return NextResponse.json({ error: "PDF yolu kaydedilemedi" }, { status: 500 });
      }

      console.log("YKB signed PDF path applied to request:", requestData.id);
    }

    // 4. Approval'ı güncelle
    const { data: updatedApprovalRows, error: updateError } = await serviceDb
      .from("request_approvals")
      .update({
        status: decision,
        comment: comment || null,
        decided_at: new Date().toISOString(),
        acted_by_employee_id: acting.isDelegate ? appUser.employee_id : null, // Vekalet (B2): fiilen yapan
      })
      .eq("id", id)
      .eq("status", "PENDING")
      .select("*");

    if (updateError) {
      console.error("Error updating approval:", updateError);
      return NextResponse.json({ error: "Failed to update approval" }, { status: 500 });
    }
    // Eşzamanlı bir karar (çift tık / başka sekme) satırı önce kapattıysa talep
    // ilerletilmez: aşağıdaki yazımlar yalnız bu isteğin kaydettiği kararın ardından çalışır.
    if (!updatedApprovalRows?.length) {
      return NextResponse.json(
        { error: "Karar kaydedilemedi: onay kaydı güncel değil veya bu işlem için yetkiniz yok." },
        { status: 409 }
      );
    }

    // 5. Talebi ilerlet (statü / current_step / ileri oto-onay) — yanıt yalnız bunu
    // bekler. PDF, kaşe, bildirim, e-posta ve @anmalar yanıt döndükten sonra
    // schedulePostDecisionEffects (after) içinde çalışır (REBV-47).
    let outcome: DecisionOutcome;

    if (decision === 'REJECTED') {
      // Reddedildi - talep reddedilir
      await serviceDb
        .from("requests")
        .update({
          status: 'REJECTED',
          completed_at: new Date().toISOString(),
        })
        .eq("id", requestData.id);

      outcome = { kind: 'REJECTED' };
    } else {
      // Onaylandı - sonraki adıma geç veya tamamla
      // RLS, onaycıya sadece kendi satırını gösteriyor; iş akışı tamamlandı mı
      // hesabı için tüm satırlara ihtiyaç var → service-role ile çek (approver
      // kontrolü yukarıda yapıldığı için güvenli).
      // V5: Sadece aktif cycle — eski cycle audit için tutuluyor, otomatik onay verilemez.
      const [{ data: allSteps }, { data: allApprovals }] = await Promise.all([
        serviceDb
          .from("workflow_steps")
          .select("phase, form_section_key")
          .eq("workflow_definition_id", requestData.workflow_definition_id),
        serviceDb
          .from("request_approvals")
          .select(`
            id,
            status,
            approver_employee_id,
            sequence_order,
            workflow_step:workflow_steps(step_order, phase, action_type)
          `)
          .eq("request_id", requestData.id)
          .eq("revision_cycle", requestData.current_revision_cycle ?? 0)
          .order("sequence_order", { ascending: true }),
      ]);

      // COMPLETION fazında adım var mı? (V4)
      const hasCompletionPhase = allSteps?.some(
        (s: { phase: string }) => s.phase === 'COMPLETION'
      ) || false;

      // COMPLETION fazında manuel imzalı PDF yükleme adımı var mı?
      // Varsa final PDF regen'i atlanır; aksi halde asistanın yüklediği taramayı eziyor olurduk.
      const hasSignedPdfCompletionStep = allSteps?.some(
        (s: { phase: string; form_section_key: string | null }) =>
          s.phase === 'COMPLETION' && s.form_section_key === 'ykb_signed_pdf'
      ) || false;

      const totalApprovalCount = allApprovals?.length || 0;

      // ================================================================
      // Mükerrer onaycı: Bu kişinin ilerideki SIGN_ONLY adımlarını otomatik onayla
      // Onaycı gerçekten onay verdikten sonra, ilerideki sadece-imza adımları da onaylanır
      // ================================================================
      const forwardAutoApproveIds: string[] = [];
      // Vekalet (karar 7 notu): vekaleten verilen onay, vekilin KENDİ ileriki
      // SIGN_ONLY adımlarını otomatik onaylamaz — vekil kendi adımına sırası
      // gelince ayrıca imza atar. Aksi hâlde tek tıkla iki imza oluşurdu.
      if (allApprovals && !acting.isDelegate) {
        const now = new Date().toISOString();
        for (const futureApproval of allApprovals) {
          const futureActionType = Array.isArray(futureApproval.workflow_step)
            ? futureApproval.workflow_step[0]?.action_type
            : (futureApproval.workflow_step as { step_order: number; phase: string; action_type: string } | null)?.action_type;

          if (
            futureApproval.status === 'PENDING' &&
            futureApproval.approver_employee_id === appUser.employee_id &&
            futureActionType === 'SIGN_ONLY' &&
            futureApproval.sequence_order > approval.sequence_order
          ) {
            forwardAutoApproveIds.push(futureApproval.id);
          }
        }

        if (forwardAutoApproveIds.length > 0) {
          const { error: forwardError } = await serviceDb
            .from("request_approvals")
            .update({
              status: 'APPROVED',
              decided_at: now,
            })
            .in("id", forwardAutoApproveIds)
            .eq("approver_employee_id", appUser.employee_id)
            .eq("status", "PENDING");

          if (forwardError) {
            console.error("Error auto-approving forward steps:", forwardError);
          } else {
            console.log(`Auto-approved ${forwardAutoApproveIds.length} forward SIGN_ONLY steps for approver:`, appUser.employee_id);
            // allApprovals içindeki durumları güncelle (nextStep hesabı için)
            for (const a of allApprovals) {
              if (forwardAutoApproveIds.includes(a.id)) {
                a.status = 'APPROVED';
              }
            }
          }
        }
      }

      // Sonraki onaya ilerle — zaten APPROVED olan sequence'leri atla
      let nextStep = approval.sequence_order + 1;

      // Zaten APPROVED olan onayları atla (forward-approve sonucu olabilir)
      while (nextStep <= totalApprovalCount) {
        const seqApproval = allApprovals?.find(
          (a: { sequence_order: number }) => a.sequence_order === nextStep
        );

        if (seqApproval && seqApproval.status === 'APPROVED') {
          console.log(`Sequence ${nextStep} already APPROVED, skipping...`);
          nextStep++;
          continue;
        }

        // PENDING onaya ulaştık, dur
        break;
      }

      const isCompleted = nextStep > totalApprovalCount;

      // Sıradaki PENDING onayın sahibi (bildirim alacak kişi)
      const nextApproverEmployeeId =
        allApprovals?.find(
          (a: { status: string; sequence_order: number }) =>
            a.sequence_order === nextStep && a.status === 'PENDING'
        )?.approver_employee_id ?? null;

      // ----------------------------------------------------------------
      // V4: APPROVAL fazı tamamlandı mı kontrol et
      // Eğer COMPLETION fazı varsa ve sonraki onayın ait olduğu step
      // COMPLETION fazında ise, tüm APPROVAL adımları bitmiş demektir
      // ----------------------------------------------------------------
      const isEnteringCompletionPhase = !isCompleted && hasCompletionPhase && (() => {
        const nextApprovalData = allApprovals?.find(
          (a: { sequence_order: number }) => a.sequence_order === nextStep
        );
        const nextPhase = Array.isArray(nextApprovalData?.workflow_step)
          ? nextApprovalData?.workflow_step[0]?.phase
          : (nextApprovalData?.workflow_step as { phase: string } | null | undefined)?.phase;
        return nextPhase === 'COMPLETION';
      })();

      // Mevcut request durumu AWAITING_COMPLETION ise ve isCompleted ise → COMPLETED
      const isCompletionFinished = isCompleted && hasCompletionPhase;

      if (isCompleted && !hasCompletionPhase) {
        // Tüm adımlar tamamlandı, COMPLETION fazı yok
        // İzin, avans, işe giriş, ayrılış, kaşeli belge vb. süreçler buraya düşer
        await serviceDb
          .from("requests")
          .update({
            status: 'APPROVED',
            current_step: totalApprovalCount,
            completed_at: new Date().toISOString(),
          })
          .eq("id", requestData.id);

        outcome = { kind: 'APPROVED_FINAL' };
      } else if (isEnteringCompletionPhase) {
        // V4: Tüm APPROVAL adımları bitti, COMPLETION fazına geçiliyor
        console.log('All APPROVAL steps completed. Entering COMPLETION phase for request:', requestData.id);

        await serviceDb
          .from("requests")
          .update({
            status: 'AWAITING_COMPLETION',
            current_step: nextStep,
          })
          .eq("id", requestData.id);

        outcome = { kind: 'ENTERED_COMPLETION', nextApproverEmployeeId };
      } else if (isCompletionFinished) {
        // V4: COMPLETION fazı da tamamlandı — süreç tamamen bitti
        console.log('COMPLETION phase finished. Request fully completed:', requestData.id);

        await serviceDb
          .from("requests")
          .update({
            status: 'COMPLETED',
            current_step: totalApprovalCount,
            completed_at: new Date().toISOString(),
          })
          .eq("id", requestData.id);

        outcome = { kind: 'COMPLETION_FINISHED', hasSignedPdfStep: hasSignedPdfCompletionStep };
      } else {
        // Henüz bitmedi — sonraki PENDING adıma geç
        await serviceDb
          .from("requests")
          .update({
            current_step: nextStep,
          })
          .eq("id", requestData.id);

        outcome = { kind: 'ADVANCED', nextApproverEmployeeId };
      }
    }

    // 6. Yan etkiler yanıttan sonra: PDF / kaşe → bildirim + e-posta → @anma
    schedulePostDecisionEffects({
      outcome,
      decision,
      approvalId: id,
      requestId: requestData.id,
      requesterEmployeeId: requestData.requester_employee_id,
      workflowDefinitionId: requestData.workflow_definition_id,
      actorEmployeeId: appUser.employee_id,
      onBehalfOfEmployeeId: acting.isDelegate ? acting.onBehalfOfEmployeeId ?? null : null,
      comment,
      mentionedEmployeeIds: mentionParse.ids,
      signatureDataUrl: signature_data_url,
    });

    // 7. Güncellenmiş approval'ı döndür
    return NextResponse.json(updatedApprovalRows[0]);
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

