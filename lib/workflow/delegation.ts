// Vekalet (Approval Delegation) — sunucu tarafı yardımcıları. Faz B / B2.
//
// Yetki gerçeği DB'dedir: public.can_act_on_approval(approval_id) — RLS
// update politikası ve bekleyen onaylar view'ı da aynı fonksiyonu kullanır.
// Route'larda "approver_employee_id === ben" karşılaştırması YAPILMAZ; tek
// kaynak resolveActingRights()'tır. Böylece vekil, delegator'ın PENDING
// satırını vekalet penceresi içinde görür ve işler; satır taşınmaz.
//
// Tasarım/kararlar: docs/onay-havuzu-ve-vekalet-plan.md (Bölüm 5).

import { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { HR_APPROVAL_WORKFLOW_CODES } from '@/lib/hr-approval/forms';

// Kapsam (REBV-51, 2026-12-05): tüm aktif süreçler vekâlete açık, YALNIZ İK onay
// formları hariç — ücret/ekler/PDF yalnız İK + Genel Müdür'e açık (salary-visibility.ts);
// vekil bunları göremeden paraf atmış olurdu. Bir süreci kapatmak = buraya kod ekle.
// (Faz B'deki "yalnız FINANCE_APPROVAL_COVER" izin listesinin yerini aldı.)
export const DELEGATION_EXCLUDED_WORKFLOW_CODES: readonly string[] = HR_APPROVAL_WORKFLOW_CODES;

export function isDelegationAllowedWorkflow(code: string | null | undefined): boolean {
  return !!code && !DELEGATION_EXCLUDED_WORKFLOW_CODES.includes(code);
}

export interface ActingRights {
  /** Bu satırda işlem yapabilir mi (kendisi VEYA aktif vekil) */
  canAct: boolean;
  /** Vekaleten mi işlem yapıyor (approver ≠ kendisi) */
  isDelegate: boolean;
  /** Vekaleten ise kimin adına (approver_employee_id) */
  onBehalfOfEmployeeId: string | null;
}

export const NO_ACTING_RIGHTS: ActingRights = {
  canAct: false,
  isDelegate: false,
  onBehalfOfEmployeeId: null,
};

/**
 * Oturumdaki kullanıcının bir onay satırındaki işlem yetkisi.
 * `supabase` KULLANICI bağlamlı client olmalı (RPC içinde auth.uid() okunur);
 * service-role ile çağrılırsa auth.uid() NULL → her zaman false döner.
 */
export async function resolveActingRights(
  supabase: SupabaseClient,
  approvalId: string,
  approverEmployeeId: string,
  currentEmployeeId: string
): Promise<ActingRights> {
  if (approverEmployeeId === currentEmployeeId) {
    return { canAct: true, isDelegate: false, onBehalfOfEmployeeId: null };
  }

  const { data, error } = await supabase.rpc('can_act_on_approval', {
    p_approval_id: approvalId,
  });

  if (error) {
    console.error('[delegation] can_act_on_approval rpc failed:', error);
    return NO_ACTING_RIGHTS;
  }

  return data === true
    ? { canAct: true, isDelegate: true, onBehalfOfEmployeeId: approverEmployeeId }
    : NO_ACTING_RIGHTS;
}

export interface ActiveDelegation {
  id: string;
  delegator_employee_id: string;
  delegate_employee_id: string;
  workflow_definition_id: string;
  starts_at: string;
  ends_at: string;
}

/**
 * Bir onaycının (delegator) verilen süreçte ŞU AN aktif vekaletleri.
 * Service-role: approval_delegations RLS'i yalnız taraflara açık; bildirim
 * fan-out'u talep eden / önceki onaycı bağlamında çalıştığı için gerekli.
 */
export async function getActiveDelegations(
  delegatorEmployeeId: string,
  workflowDefinitionId: string,
  at: Date = new Date()
): Promise<ActiveDelegation[]> {
  const admin = createServiceRoleClient();
  const iso = at.toISOString();
  const { data, error } = await admin
    .from('approval_delegations')
    .select('id, delegator_employee_id, delegate_employee_id, workflow_definition_id, starts_at, ends_at')
    .eq('delegator_employee_id', delegatorEmployeeId)
    .eq('workflow_definition_id', workflowDefinitionId)
    .eq('status', 'ACTIVE')
    .lte('starts_at', iso)
    .gt('ends_at', iso);

  if (error) {
    console.error('[delegation] getActiveDelegations failed:', error);
    return [];
  }
  return (data ?? []) as ActiveDelegation[];
}

/** Talebin onaycısı için aktif vekil employee id'leri (talebin süreci baz alınır). */
export async function getActiveDelegateIdsForRequest(
  delegatorEmployeeId: string,
  requestId: string
): Promise<string[]> {
  const admin = createServiceRoleClient();
  const { data: req } = await admin
    .from('requests')
    .select('workflow_definition_id')
    .eq('id', requestId)
    .maybeSingle();

  if (!req?.workflow_definition_id) return [];
  const rows = await getActiveDelegations(delegatorEmployeeId, req.workflow_definition_id);
  return rows.map((r) => r.delegate_employee_id);
}

/** "Ad Soyad" — bildirim/etiket metinleri için. */
export async function getEmployeeFullName(
  supabase: SupabaseClient,
  employeeId: string
): Promise<string | null> {
  const { data } = await supabase
    .from('employees')
    .select('first_name, last_name')
    .eq('id', employeeId)
    .maybeSingle();
  if (!data) return null;
  return `${data.first_name ?? ''} ${data.last_name ?? ''}`.trim() || null;
}

/** Vekaleten işlem eden kişinin görünen adı: "Ad Soyad (X adına vekaleten)". */
export function formatActingName(actorName: string, onBehalfOfName: string | null): string {
  return `${actorName} (${onBehalfOfName ?? 'onaycı'} adına vekaleten)`;
}

// ============================================================================
// API route'ları için ortak select + hesaplanan alan (route.ts dosyaları
// handler dışında export edemediği için burada)
// ============================================================================

export const DELEGATION_SELECT = `
  id,
  group_id,
  status,
  source,
  reason,
  starts_at,
  ends_at,
  created_at,
  cancelled_at,
  delegator_employee_id,
  delegate_employee_id,
  workflow_definition_id,
  created_by_user_id,
  delegator:employees!delegator_employee_id(id, first_name, last_name),
  delegate:employees!delegate_employee_id(id, first_name, last_name),
  workflow_definition:workflow_definitions(id, code, name)
`;

/** status=ACTIVE ve şu an tarih aralığı içinde mi */
export function withIsCurrent<T extends { status: string; starts_at: string; ends_at: string }>(
  row: T,
  now: Date = new Date()
): T & { is_current: boolean } {
  const s = new Date(row.starts_at).getTime();
  const e = new Date(row.ends_at).getTime();
  const t = now.getTime();
  return { ...row, is_current: row.status === 'ACTIVE' && s <= t && t < e };
}

// ============================================================================
// REBV-51: bir vekâlet = aynı group_id'li satırlar (belge türü başına bir satır).
// Ekran ve API grubu tek kayıt olarak gösterir; iptal/kısaltma gruba uygulanır.
// ============================================================================

export interface DelegationDbRow {
  id: string;
  group_id: string;
  status: string;
  source: string;
  reason: string | null;
  starts_at: string;
  ends_at: string;
  created_at: string;
  cancelled_at: string | null;
  delegator_employee_id: string;
  delegate_employee_id: string;
  workflow_definition_id: string;
  created_by_user_id: string;
  delegator: { id: string; first_name: string; last_name: string } | null;
  delegate: { id: string; first_name: string; last_name: string } | null;
  workflow_definition: { id: string; code: string; name: string } | null;
}

export interface DelegationGroup {
  /** group_id — API'de vekâletin kimliği (PATCH /api/delegations/[id]) */
  id: string;
  status: string;
  source: string;
  reason: string | null;
  starts_at: string;
  ends_at: string;
  created_at: string;
  cancelled_at: string | null;
  delegator_employee_id: string;
  delegate_employee_id: string;
  created_by_user_id: string;
  delegator: DelegationDbRow['delegator'];
  delegate: DelegationDbRow['delegate'];
  workflows: { id: string; code: string; name: string }[];
  is_current: boolean;
}

/**
 * Satırları group_id'ye göre birleştirir. Bir gruptaki satırlar aynı anda
 * oluşturulur ve birlikte iptal edilir; tarih/taraf alanları ortaktır. Durum:
 * herhangi bir satır ACTIVE ise ACTIVE (eski tek satırlı kayıtlar da kendi grubudur).
 */
export function groupDelegationRows(rows: DelegationDbRow[], now: Date = new Date()): DelegationGroup[] {
  const groups = new Map<string, DelegationGroup>();
  for (const row of rows) {
    const key = row.group_id || row.id;
    const wf = row.workflow_definition;
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        id: key,
        status: row.status,
        source: row.source,
        reason: row.reason,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        created_at: row.created_at,
        cancelled_at: row.cancelled_at,
        delegator_employee_id: row.delegator_employee_id,
        delegate_employee_id: row.delegate_employee_id,
        created_by_user_id: row.created_by_user_id,
        delegator: row.delegator,
        delegate: row.delegate,
        workflows: wf ? [wf] : [],
        is_current: false,
      });
      continue;
    }
    if (wf && !existing.workflows.some((w) => w.id === wf.id)) existing.workflows.push(wf);
    if (row.status === 'ACTIVE') existing.status = 'ACTIVE';
  }
  return [...groups.values()].map((g) => {
    g.workflows.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return withIsCurrent(g, now);
  });
}

// ============================================================================
// Onaycı erişimi (vekil dahil) — PDF / ek / kaşe önizleme rotaları
// ============================================================================

/**
 * Kişi bu talebe ONAYCI sıfatıyla erişebilir mi: kendi onay satırı var, bir satırı
 * vekaleten işlemiş (acted_by) ya da talepteki bir onaycının ŞU AN aktif vekili.
 * DB karşılığı private.is_approver_for_request (RLS); uygulama rotaları aynı kuralı
 * burada uygular. `pendingOnly`: yalnız PENDING satırlar (ek yükleme yetkisi).
 * Service-role okur — çağıran kimliği employeeId ile verir.
 */
export async function hasApproverAccessToRequest(
  employeeId: string,
  requestId: string,
  opts: { pendingOnly?: boolean } = {}
): Promise<boolean> {
  const admin = createServiceRoleClient();
  let query = admin
    .from('request_approvals')
    .select('approver_employee_id, acted_by_employee_id, status, request:requests!inner(workflow_definition_id, requester_employee_id)')
    .eq('request_id', requestId);
  if (opts.pendingOnly) query = query.eq('status', 'PENDING');

  const { data: approvals, error } = await query;
  if (error) {
    console.error('[delegation] hasApproverAccessToRequest failed:', error);
    return false;
  }
  if (!approvals || approvals.length === 0) return false;

  if (
    approvals.some(
      (a) =>
        a.approver_employee_id === employeeId ||
        (!opts.pendingOnly && a.acted_by_employee_id === employeeId)
    )
  ) {
    return true;
  }

  const req = Array.isArray(approvals[0].request) ? approvals[0].request[0] : approvals[0].request;
  if (!req?.workflow_definition_id) return false;
  // can_act_on_approval ile aynı: talep sahibi kendi talebinde vekil olarak işlem yapamaz
  if (opts.pendingOnly && req.requester_employee_id === employeeId) return false;

  const approverIds = [...new Set(approvals.map((a) => a.approver_employee_id).filter(Boolean))] as string[];
  const nowIso = new Date().toISOString();
  const { data: delegations } = await admin
    .from('approval_delegations')
    .select('id')
    .eq('delegate_employee_id', employeeId)
    .eq('workflow_definition_id', req.workflow_definition_id)
    .in('delegator_employee_id', approverIds)
    .eq('status', 'ACTIVE')
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .limit(1);

  return !!delegations && delegations.length > 0;
}
