// Workflow Engine Service - V3
// Onaycı belirleme, approval chain oluşturma ve workflow yetkilendirme

import { SupabaseClient } from '@supabase/supabase-js';
import { WorkflowStep, WorkflowDefinition, StepCondition, CreateRequestDynamicApprovers } from './types';
import { hasExtraApproverSupport, type ExtraApproverStepLike } from './extra-approvers-shared';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

// ============================================================================
// Types
// ============================================================================

interface Position {
  id: string;
  title: string;
  unit_id: string;
  is_unit_head: boolean;
}

interface EmployeePosition {
  employee_id: string;
  position_id: string;
  is_primary: boolean;
  position: Position;
}

interface OrganizationalUnit {
  id: string;
  name: string;
  parent_id: string | null;
}

/**
 * resolveApprovalChain'in kurduğu satır. Talepten bağımsızdır: request_id ve
 * revision_cycle insert anında eklenir, yardımcı alanlar (action_type,
 * approver_type, phase, is_first_requester_step) insert'ten önce çıkarılır.
 */
interface ChainApprovalDraft {
  workflow_step_id: string;
  approver_employee_id: string;
  status: string;
  decided_at: string | null;
  sequence_order: number;
  action_type: string;
  approver_type: string;
  phase: string;
  is_first_requester_step: boolean;
  comment?: string | null;
  acted_by_employee_id?: string | null;
  carried_over_from_id?: string;
}

/**
 * Talep kaydından önce çözülmüş onay zinciri (resolveApprovalChain → insertApprovalChain).
 * Alanlar motorun iç detayıdır; çağıran yalnız iki fonksiyon arasında taşır.
 */
export interface ResolvedApprovalChain {
  workflowDefinitionId: string;
  requesterEmployeeId: string;
  drafts: ChainApprovalDraft[];
}

/**
 * Onay zinciri kurulamadı: onaycısı bulunamayan adım (pozisyon boş / çift atama),
 * pozisyonu tanımsız adım ya da birincil pozisyonu olmayan talep eden.
 * Mesaj kullanıcıya gösterilecek Türkçe metindir; uçlar 422 ile döner
 * (lib/workflow/request-creation.ts). Zincir talep kaydından ÖNCE çözüldüğü için
 * bu hata DB'de iz bırakmaz.
 */
export class ApprovalChainResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalChainResolutionError';
  }
}

/**
 * Revize sonrası yeni tura taşınabilecek önceki tur satırı (bkz.
 * createApprovalChain options.carryOverFrom ve lifecycle.rewindApprovalChain).
 */
export interface CarryOverSourceRow {
  id: string;
  workflow_step_id: string;
  approver_employee_id: string;
  status: string;
  decided_at: string | null;
  comment: string | null;
  acted_by_employee_id: string | null;
  carried_over_from_id: string | null;
}

/**
 * Önceki turun satırını yeni turda "taşınmış onay" olarak işaretler: karar,
 * orijinal an/not/vekil bilgisiyle aynen kalır; carried_over_from_id asıl karar
 * satırını gösterir (zincirleme taşımada da ilk asıl karar).
 * Talep sahibinin gönderim satırının (1. adım REQUESTER) notu yalnız o turun
 * Revize Açıklaması'dır — yeni tura taşınmaz.
 */
export function buildCarriedApprovalFields(
  source: CarryOverSourceRow,
  isRequesterSubmissionRow: boolean
): {
  status: 'APPROVED';
  decided_at: string | null;
  comment: string | null;
  acted_by_employee_id: string | null;
  carried_over_from_id: string;
} {
  return {
    status: 'APPROVED',
    decided_at: source.decided_at,
    comment: isRequesterSubmissionRow ? null : source.comment,
    acted_by_employee_id: source.acted_by_employee_id,
    carried_over_from_id: source.carried_over_from_id ?? source.id,
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Çalışanın primary pozisyonunu getirir
 */
async function getEmployeePrimaryPosition(
  supabase: SupabaseClient,
  employeeId: string
): Promise<EmployeePosition | null> {
  const { data, error } = await supabase
    .from('employee_positions')
    .select(`
      employee_id,
      position_id,
      is_primary,
      position:positions (
        id,
        title,
        unit_id,
        is_unit_head
      )
    `)
    .eq('employee_id', employeeId)
    .eq('is_primary', true)
    .is('end_date', null)  // Aktif atama = bitiş tarihi yok
    .single();

  if (error || !data) return null;
  return data as unknown as EmployeePosition;
}

/**
 * Bir birimin müdürünü (is_unit_head=true) bulur
 */
async function getUnitHead(
  supabase: SupabaseClient,
  unitId: string
): Promise<string | null> {
  // 1. Birimde is_unit_head=true olan pozisyonu bul
  const { data: position } = await supabase
    .from('positions')
    .select('id')
    .eq('unit_id', unitId)
    .eq('is_unit_head', true)
    .eq('is_active', true)
    .single();

  if (!position) return null;

  // 2. Bu pozisyondaki aktif çalışanı bul
  const { data: assignment } = await supabase
    .from('employee_positions')
    .select('employee_id')
    .eq('position_id', position.id)
    .is('end_date', null)  // Aktif atama = bitiş tarihi yok
    .single();

  return assignment?.employee_id || null;
}

/**
 * Üst birimi getirir
 */
async function getParentUnit(
  supabase: SupabaseClient,
  unitId: string
): Promise<OrganizationalUnit | null> {
  const { data: unit } = await supabase
    .from('organizational_units')
    .select('parent_id')
    .eq('id', unitId)
    .single();

  if (!unit?.parent_id) return null;

  const { data: parentUnit } = await supabase
    .from('organizational_units')
    .select('id, name, parent_id')
    .eq('id', unit.parent_id)
    .single();

  return parentUnit || null;
}

/**
 * Static position'daki çalışanı bulur
 */
async function getEmployeeByPosition(
  supabase: SupabaseClient,
  positionId: string
): Promise<string | null> {
  const { data: assignment } = await supabase
    .from('employee_positions')
    .select('employee_id')
    .eq('position_id', positionId)
    .is('end_date', null)  // Aktif atama = bitiş tarihi yok
    .single();

  return assignment?.employee_id || null;
}



// ============================================================================
// Main Functions
// ============================================================================

/**
 * Bir adım için onaycıyı belirler
 *
 * Kurallar:
 * - REQUESTER: Talep eden kişi
 * - UNIT_HEAD: Talep edenin birim müdürü (escalation ile)
 * - STATIC_POSITION: Belirtilen pozisyondaki kişi
 */
export async function determineApprover(
  supabase: SupabaseClient,
  step: WorkflowStep,
  requesterEmployeeId: string
): Promise<string | null> {

  // REQUESTER: Talep eden kişi
  if (step.approver_type === 'REQUESTER') {
    return requesterEmployeeId;
  }

  // STATIC_POSITION: Belirtilen pozisyondaki kişi
  // Talep eden = pozisyondaki kişi ise → self-approval (alternatif aranmaz)
  if (step.approver_type === 'STATIC_POSITION') {
    if (!step.static_position_id) {
      throw new ApprovalChainResolutionError(
        `"${step.name}" adımına onaycı pozisyonu tanımlanmamış. Talebiniz oluşturulmadı; lütfen sistem yöneticisine bildirin.`
      );
    }

    // Pozisyondaki kişiyi bul ve direkt döndür
    // Eğer talep eden kendisiyse, self-approval olarak işaretlenecek (createApprovalChain'de)
    const approverEmployeeId = await getEmployeeByPosition(supabase, step.static_position_id);
    return approverEmployeeId;
  }

  // UNIT_HEAD: Talep edenin birim müdürü (escalation mantığı ile)
  if (step.approver_type === 'UNIT_HEAD') {
    return determineUnitHeadApprover(supabase, requesterEmployeeId);
  }

  return null;
}

/**
 * UNIT_HEAD için onaycıyı belirler (escalation mantığı ile)
 *
 * Kural:
 * 1. Talep edenin birim müdürünü bul
 * 2. Eğer talep eden = birim müdürü ise → üst birime git
 * 3. Üst birim yoksa → kendi kendini onaylar (self-approval)
 */
async function determineUnitHeadApprover(
  supabase: SupabaseClient,
  requesterEmployeeId: string
): Promise<string | null> {

  // 1. Talep edenin primary pozisyonunu al
  const requesterPosition = await getEmployeePrimaryPosition(supabase, requesterEmployeeId);
  if (!requesterPosition) {
    throw new ApprovalChainResolutionError(
      'Birincil pozisyon atamanız bulunamadığı için birim amiriniz belirlenemedi. Talebiniz oluşturulmadı; lütfen sistem yöneticisine bildirin.'
    );
  }

  let currentUnitId = requesterPosition.position.unit_id;
  let iterations = 0;
  const maxIterations = 10; // Sonsuz döngü koruması

  while (iterations < maxIterations) {
    iterations++;

    // 2. Mevcut birimin müdürünü bul
    const unitHeadEmployeeId = await getUnitHead(supabase, currentUnitId);

    // Birim müdürü bulunamadı
    if (!unitHeadEmployeeId) {
      // Üst birime bak
      const parentUnit = await getParentUnit(supabase, currentUnitId);
      if (parentUnit) {
        currentUnitId = parentUnit.id;
        continue;
      }
      // Üst birim de yoksa, en tepeye ulaştık → self-approval
      return requesterEmployeeId;
    }

    // 3. Talep eden ≠ Birim müdürü → Bu kişi onaycı
    if (unitHeadEmployeeId !== requesterEmployeeId) {
      return unitHeadEmployeeId;
    }

    // 4. Talep eden = Birim müdürü → Üst birime escalate
    const parentUnit = await getParentUnit(supabase, currentUnitId);

    if (!parentUnit) {
      // En üst birim - kendi kendini onaylar (self-approval)
      return requesterEmployeeId;
    }

    // Üst birimde devam et
    currentUnitId = parentUnit.id;
  }

  throw new Error('Max iterations reached while determining approver');
}

/**
 * Koşullu adım kontrolü yapar.
 * Adımın condition'ı varsa formData ile karşılaştırır.
 * Koşul sağlanmıyorsa adım atlanmalıdır (true döner).
 *
 * @param condition - Adımın koşul tanımı (null ise her zaman çalışır)
 * @param formData - Süreç-spesifik form verisi (undefined ise koşul kontrolü yapılmaz)
 * @returns true ise adım atlanmalı (skip), false ise normal çalışmalı
 */
function shouldSkipStep(
  condition: StepCondition | null,
  formData?: Record<string, unknown>
): boolean {
  // Koşul yoksa adım her zaman çalışır
  if (!condition) return false;

  // formData yoksa koşul kontrolü yapılamaz, adım normal çalışır
  if (!formData) return false;

  // Koşul kontrolü: formData'daki değer, beklenen değerle eşleşiyor mu?
  const actualValue = formData[condition.field];
  return actualValue !== condition.value;
}

/**
 * Bir talep için tüm approval kayıtlarını oluşturur.
 *
 * Oluşturma anında otomatik onaylama (yalnızca):
 * 1. İlk adım REQUESTER tipinde ise (talep eden kendi formunu imzalıyor/gönderiyor)
 *
 * Koşullu adım (step.condition) formData ile eşleşmiyorsa adım HİÇ oluşturulmaz
 * (skip — DYNAMIC_USER_LIST ile aynı). Böylece sahte onaycı/sahte imza oluşmaz ve
 * sequence_order sürekli kalır; ilerleme motoru (PATCH /api/approvals/[id]) bozulmaz.
 *
 * İlk adım auto-approve edildikten sonra, talep edenin ilerideki SIGN_ONLY adımları da
 * otomatik onaylanır (form doldurmaya gerek olmayan mükerrer imzalar).
 *
 * Mükerrer onaycı (aynı kişi birden fazla adımda) iki farklı yerde handle edilir:
 * - UNIT_HEAD adımı: Çözümlenen onaycı zincirin ileriki bir APPROVAL-fazı adımında
 *   zaten varsa, adım oluşturma anında SKIP edilir (satır yok — escalation ile GM'e
 *   tırmanan 2. adımların GM'in önüne erken düşmemesi için; kişi tek imzasını asıl
 *   adımında atar).
 * - Diğer tipler: Oluşturma anında DEĞİL, onay verilme anında (PATCH
 *   /api/approvals/[id]) handle edilir. Böylece onaycı gerçekten onay verdikten
 *   sonra ilerideki SIGN_ONLY adımları otomatik onaylanır.
 *
 * @param formData - Opsiyonel. Koşullu adımlar için süreç-spesifik form verisi.
 * @param dynamicApprovers - Opsiyonel. DYNAMIC_USER_LIST adımları için workflow_step_id → sıralı employee_id listesi eşlemesi.
 *                           Liste boş/tanımsız olan DYNAMIC_USER_LIST adımları atlanır.
 * @param cycle - V5: Bu chain'in hangi revize turuna ait olduğunu belirtir. İlk submit'te 0 (default),
 *                resubmit'te artırılarak çağrılır. Eski cycle'ın kayıtları audit için silinmez.
 * @param options.firstStepComment - Opsiyonel. Oto-onaylanan ilk REQUESTER satırının comment'i.
 *                Resubmit'te talep sahibinin "Revize Açıklaması" buraya yazılır (tur başına ayrı
 *                kayıt; onaycının revize notu önceki turun kendi satırında kalır).
 * @param options.carryOverFrom - Opsiyonel. Önceki turun satırları. Verilirse (resubmit, revize
 *                "doğrudan bana dönsün" modunda) önceki turda onay vermiş ve yeni zincirde AYNI
 *                adım + AYNI kişiyle yer alan bekleyen satırlar yeniden onay beklemez, taşınır.
 *                Zincirde yeni olan kişi (ör. eklenen İlgili Kişi) yine onaylar. 1. satır bu
 *                gönderimin kendisidir, taşınmaz.
 *
 * Talep oluşturma uçları bunun yerine iki aşamayı ayrı çağırır: resolveApprovalChain
 * talep kaydından ÖNCE, insertApprovalChain sonra (onaycısı bulunamayan zincir hiç
 * kayıt bırakmasın diye).
 */
export async function createApprovalChain(
  supabase: SupabaseClient,
  requestId: string,
  workflowDefinitionId: string,
  requesterEmployeeId: string,
  formData?: Record<string, unknown>,
  dynamicApprovers?: CreateRequestDynamicApprovers,
  cycle: number = 0,
  options?: { firstStepComment?: string | null; carryOverFrom?: CarryOverSourceRow[] }
): Promise<void> {
  const chain = await resolveApprovalChain(
    supabase,
    workflowDefinitionId,
    requesterEmployeeId,
    formData,
    dynamicApprovers
  );
  await insertApprovalChain(supabase, requestId, chain, cycle, options);
}

/**
 * Onay zincirini DB'ye yazmadan çözer: adımlar, onaycılar, koşullu / dinamik /
 * mükerrer onaycı skip'leri ve 1..N sıra. Talepten bağımsızdır (request_id yok).
 *
 * Onaycısı bulunamayan adım varsa ApprovalChainResolutionError fırlatır. Talep
 * oluşturma uçları bunu requests insert'inden ÖNCE çağırır; böylece hata hiçbir
 * kayıt bırakmaz (eskiden talep PENDING + onay satırsız kalıyordu).
 */
export async function resolveApprovalChain(
  supabase: SupabaseClient,
  workflowDefinitionId: string,
  requesterEmployeeId: string,
  formData?: Record<string, unknown>,
  dynamicApprovers?: CreateRequestDynamicApprovers
): Promise<ResolvedApprovalChain> {

  // 1. Workflow adımlarını al — yalnız aktif adımlar. Emekli adım (is_active=false)
  // yeni zincire girmez; eski taleplerin onay satırları ona bağlı kalır (silinemez, FK).
  const { data: steps, error: stepsError } = await supabase
    .from('workflow_steps')
    .select('*')
    .eq('workflow_definition_id', workflowDefinitionId)
    .eq('is_active', true)
    .order('step_order', { ascending: true });

  if (stepsError || !steps || steps.length === 0) {
    throw new Error('Failed to fetch workflow steps');
  }

  // 2. Her adım için onaycı(lar)ı belirle ve approval kayıtları oluştur
  const approvals: ChainApprovalDraft[] = [];
  let sequenceCounter = 0; // DYNAMIC_USER_LIST adımları dahil mutlak sıra

  for (const step of steps) {
    // Koşullu adım kontrolü (tüm tipler için geçerli).
    // Koşulu sağlanmayan adım HİÇ oluşturulmaz (skip) — tüm onaycı tipleri için
    // DYNAMIC_USER_LIST ile aynı davranış. Skip edilen adım sequence_order
    // numarası tüketmez, böylece zincir sürekli (1..N) kalır ve ilerleme motoru
    // (PATCH /api/approvals/[id]) bozulmaz. Eskiden standart tipler için APPROVED
    // satır yazılıyordu; bu "sahte onaycı + PDF'te sahte imza" üretiyordu.
    const isConditionNotMet = shouldSkipStep(
      (step as WorkflowStep).condition,
      formData
    );
    if (isConditionNotMet) continue;

    // DYNAMIC_USER_LIST: tek step, N sıralı approval satırı
    if (step.approver_type === 'DYNAMIC_USER_LIST') {
      // Liste boş/tanımsız ise adım tamamen atlanır
      const selectedIds = dynamicApprovers?.[step.id] ?? [];
      if (selectedIds.length === 0) continue;

      for (const employeeId of selectedIds) {
        sequenceCounter++;
        approvals.push({
          workflow_step_id: step.id,
          approver_employee_id: employeeId,
          status: 'PENDING',
          decided_at: null,
          sequence_order: sequenceCounter,
          action_type: step.action_type,
          approver_type: step.approver_type, // Mükerrer-onaycı skip kontrolü için
          phase: step.phase,
          is_first_requester_step: false,
        });
      }
      continue;
    }

    // Standart tipler (REQUESTER, UNIT_HEAD, STATIC_POSITION): tek approval satırı
    const approverEmployeeId = await determineApprover(
      supabase,
      step as WorkflowStep,
      requesterEmployeeId
    );

    if (!approverEmployeeId) {
      // STATIC_POSITION: pozisyonda aktif çalışan yok ya da birden fazla açık atama var
      // (getEmployeeByPosition .single() ikisinde de null döner).
      throw new ApprovalChainResolutionError(
        `"${step.name}" adımının onaycısı belirlenemedi (pozisyonda aktif çalışan yok ya da birden fazla). Talebiniz oluşturulmadı; lütfen sistem yöneticisine bildirin.`
      );
    }

    // Otomatik onaylama (oluşturma anında):
    // İlk adım REQUESTER tipinde ise (talep gönderimi = ilk onay).
    // NOT: Koşulu sağlanmayan adımlar yukarıda zaten skip edildi (satır oluşmaz).
    const isFirstRequesterStep = step.step_order === 1 && step.approver_type === 'REQUESTER';
    const autoApproveThisStep = isFirstRequesterStep;

    sequenceCounter++;
    approvals.push({
      workflow_step_id: step.id,
      approver_employee_id: approverEmployeeId,
      status: autoApproveThisStep ? 'APPROVED' : 'PENDING',
      decided_at: autoApproveThisStep ? new Date().toISOString() : null,
      sequence_order: sequenceCounter,
      action_type: step.action_type, // Forward-approve kontrolü için
      approver_type: step.approver_type, // Mükerrer-onaycı skip kontrolü için
      phase: step.phase,
      is_first_requester_step: isFirstRequesterStep, // firstStepComment hedefi
    });
  }

  // 2a. Ek onaycı desteği olan süreçlerde (workflow_steps.can_add_extra_approvers —
  // Olur) DYNAMIC_USER_LIST satırları standart zincirle çakışamaz: talep eden veya
  // standart bir adımın onaycısı olan kişi dinamik listeden düşer (imzasını asıl
  // adımında atar, PDF'te iki kez görünmez); listede tekrar eden kişi bir kez kalır.
  // UNIT_HEAD skip'inden ÖNCE çalışır: aksi halde "Birim Amiri" ek onaycı olarak da
  // seçildiğinde kendi adımı düşer, imzası "Ek Onaycı" başlığına kayardı.
  // Bayraksız süreçlerde (Finans/Muhasebe kapağı) davranış değişmez.
  if (hasExtraApproverSupport(steps as ExtraApproverStepLike[])) {
    const standardApprovers = new Set<string>([requesterEmployeeId]);
    for (const a of approvals) {
      if (a.approver_type !== 'DYNAMIC_USER_LIST') standardApprovers.add(a.approver_employee_id);
    }
    const seenDynamic = new Set<string>();
    const deduped = approvals.filter((a) => {
      if (a.approver_type !== 'DYNAMIC_USER_LIST') return true;
      if (standardApprovers.has(a.approver_employee_id) || seenDynamic.has(a.approver_employee_id)) {
        return false;
      }
      seenDynamic.add(a.approver_employee_id);
      return true;
    });
    approvals.splice(0, approvals.length, ...deduped);
  }

  // 2b. Mükerrer onaycı skip (yalnız UNIT_HEAD): Escalation ile çözümlenen onaycı,
  // zincirin İLERİKİ bir APPROVAL-fazı satırında zaten onaycıysa bu adım hiç
  // oluşturulmaz — koşullu adım skip'iyle aynı desen. Kişi imzasını asıl
  // (ileriki) adımında atar; PDF'te bu adımın kolonu hiç render edilmez.
  // İleride satırı OLMAYAN onaycının adımı asla düşürülmez (güvenlik ağı:
  // GM'in ileride yer almadığı bir süreçte 2. adım ona düşmeye devam eder).
  // Kontrol, koşullu/dynamic skip'ler çözüldükten SONRAKİ nihai satır setine
  // karşı yapılır — ileriki adımı da skip edilen onaycının adımı korunur.
  for (let i = approvals.length - 1; i >= 0; i--) {
    const current = approvals[i];
    if (current.approver_type !== 'UNIT_HEAD') continue;
    const appearsLater = approvals.some(
      (later, j) =>
        j > i &&
        later.phase === 'APPROVAL' &&
        later.approver_employee_id === current.approver_employee_id
    );
    if (appearsLater) approvals.splice(i, 1);
  }

  // Skip sonrası sequence yeniden atanır: ilerleme motoru (PATCH /api/approvals/[id])
  // satır sayısı üzerinden yürüdüğü için zincir 1..N sürekli kalmak zorunda.
  approvals.forEach((a, idx) => {
    a.sequence_order = idx + 1;
  });

  return { workflowDefinitionId, requesterEmployeeId, drafts: approvals };
}

/**
 * resolveApprovalChain ile çözülmüş zinciri talebe yazar: oto-onaylar, revize
 * taşıması, insert ve current_step / tüm-adımlar-onaylı tamamlama.
 * Parametreler createApprovalChain ile aynı anlamdadır.
 *
 * Onay satırlarını ve talep durumunu yalnız sunucu yazar (service role):
 * authenticated'ın request_approvals INSERT ve requests UPDATE yetkisi yoktur
 * (sql/hardening_2_server_side_state_writes.sql) — aksi halde talep sahibi API'ye
 * doğrudan istek atıp kendi talebine onaylı satır ekleyebilirdi. Çağıran talebi
 * kendi oturumuyla (RLS: requester = ben) oluşturmuş olmalıdır; `supabase` yalnız
 * okuma ve bildirim için kullanılır.
 */
export async function insertApprovalChain(
  supabase: SupabaseClient,
  requestId: string,
  chain: ResolvedApprovalChain,
  cycle: number = 0,
  options?: { firstStepComment?: string | null; carryOverFrom?: CarryOverSourceRow[] }
): Promise<void> {
  const { workflowDefinitionId, requesterEmployeeId } = chain;
  // Satırlar aşağıda yerinde güncellenir; çağıranın elindeki çözüm değişmesin.
  const approvals = chain.drafts.map((d) => ({ ...d }));
  const admin = createServiceRoleClient();

  // Oto-onaylanan ilk REQUESTER satırı (gönderim imzası): karar anı çözüm anı değil
  // yazma anıdır — zincir talep kaydından önce çözüldüğü için aksi halde
  // submitted_at'ten önceye düşer. Resubmit'te talep sahibinin Revize Açıklaması
  // da bu satıra yazılır.
  const firstRequesterRow = approvals.find((a) => a.is_first_requester_step);
  if (firstRequesterRow) {
    if (firstRequesterRow.status === 'APPROVED') {
      firstRequesterRow.decided_at = new Date().toISOString();
    }
    if (options?.firstStepComment) firstRequesterRow.comment = options.firstStepComment;
  }

  // 3. İlk adım auto-approve edildiyse, talep edenin ilerideki SIGN_ONLY adımlarını da onayla
  const firstApproval = approvals[0];
  if (firstApproval && firstApproval.status === 'APPROVED' && firstApproval.approver_employee_id === requesterEmployeeId) {
    const now = new Date().toISOString();
    for (let i = 1; i < approvals.length; i++) {
      const futureApproval = approvals[i];
      if (
        futureApproval.status === 'PENDING' &&
        futureApproval.approver_employee_id === requesterEmployeeId &&
        futureApproval.action_type === 'SIGN_ONLY'
      ) {
        futureApproval.status = 'APPROVED';
        futureApproval.decided_at = now;
      }
    }
  }

  // 3b. Revize sonrası taşıma (resubmit, "doğrudan bana dönsün"): önceki turda
  // onaylamış ve yeni zincirde aynı adım + aynı kişiyle yer alan bekleyen satır
  // yeniden onay beklemez. Revizeyi isteyenin satırı önceki turda
  // REVISION_REQUESTED olduğundan taşınmaz → akış doğrudan ona döner. Adım 5'teki
  // current_step hesabı baştaki ardışık onayları atlar; ilerleme motoru da
  // aradaki onaylı satırları atlar.
  if (options?.carryOverFrom?.length) {
    const approvedByKey = new Map<string, CarryOverSourceRow>();
    for (const row of options.carryOverFrom) {
      if (row.status === 'APPROVED') {
        approvedByKey.set(`${row.workflow_step_id}:${row.approver_employee_id}`, row);
      }
    }
    for (let i = 1; i < approvals.length; i++) {
      const draft = approvals[i];
      if (draft.status !== 'PENDING') continue;
      const source = approvedByKey.get(`${draft.workflow_step_id}:${draft.approver_employee_id}`);
      if (!source) continue;
      Object.assign(draft, buildCarriedApprovalFields(source, false));
    }
  }

  // 4. Yardımcı alanları çıkar (DB'de yok), talep/tur bilgisini ekle, sonra tüm approval kayıtlarını ekle
  const approvalsForInsert = approvals.map((a) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { action_type, approver_type, phase, is_first_requester_step, ...rest } = a;
    return { ...rest, request_id: requestId, revision_cycle: cycle };
  });

  const { error: insertError } = await admin
    .from('request_approvals')
    .insert(approvalsForInsert);

  if (insertError) {
    throw new Error(`Failed to create approval chain: ${insertError.message}`);
  }

  // 5. Baştan itibaren ardışık APPROVED adımları atla ve current_step'i ayarla
  let currentStep = 1;
  for (const approval of approvals) {
    if (approval.status === 'APPROVED') {
      currentStep++;
    } else {
      break; // İlk PENDING adıma ulaştık
    }
  }

  // Tüm adımlar auto-approve olduysa request'i tamamla + PDF üret + bildirim gönder
  const allApproved = currentStep > approvals.length;
  if (allApproved) {
    const { error: updateError } = await admin
      .from('requests')
      .update({
        status: 'APPROVED',
        current_step: approvals.length,
        completed_at: new Date().toISOString(),
      })
      .eq('id', requestId);

    if (updateError) {
      console.error('Failed to complete request after all auto-approvals:', updateError);
    }

    // PDF üret (stamp approval hariç — canvas imzası gerektirir)
    const { data: workflowDef } = await supabase
      .from('workflow_definitions')
      .select('code, name')
      .eq('id', workflowDefinitionId)
      .single();

    if (workflowDef?.code !== 'STAMP_APPROVAL') {
      try {
        const { generateRequestPDF } = await import('../pdf/generate-request-pdf');
        const { mergeAttachments } = await import('../pdf/merge-attachments');
        const { uploadRequestPDF } = await import('../storage/upload-request-pdf');

        console.log('Generating PDF after all auto-approvals for request:', requestId);
        // Render service role ile: RLS'li oturum zincirin tüm satırlarını göremeyebilir
        // (bkz. lib/pdf/build-and-upload-request-pdf.ts).
        // Saklanan PDF hassas alanlarla (bkz. lib/pdf/build-and-upload-request-pdf.ts)
        const pdfBuffer = await generateRequestPDF({ requestId, supabase: admin, includeSensitive: true });
        const finalPdfBuffer = await mergeAttachments(pdfBuffer, requestId, admin);
        const pdfPath = await uploadRequestPDF({ requestId, pdfBuffer: finalPdfBuffer });

        await admin.from('requests').update({ pdf_path: pdfPath }).eq('id', requestId);
        console.log('PDF generated after all auto-approvals:', pdfPath);
      } catch (pdfError) {
        console.error('Error generating PDF after all auto-approvals:', pdfError);
      }
    }

    // Talep edene "onaylandı" bildirimi gönder
    try {
      const { notifyRequestApproved } = await import('./notification-service');
      await notifyRequestApproved(
        supabase,
        requesterEmployeeId,
        requestId,
        workflowDef?.name || 'Talep',
      );
    } catch (notifError) {
      console.error('Error sending notification after all auto-approvals:', notifError);
    }
  } else if (currentStep > 1) {
    // current_step'i ilk PENDING adıma ayarla
    const { error: updateError } = await admin
      .from('requests')
      .update({ current_step: currentStep })
      .eq('id', requestId);

    if (updateError) {
      console.error('Failed to update current_step after auto-approval:', updateError);
    }
  }
}

/**
 * Workflow definition'ı code'a göre getirir
 */
export async function getWorkflowDefinitionByCode(
  supabase: SupabaseClient,
  code: string
): Promise<{ id: string; name: string; is_restricted: boolean } | null> {
  const { data } = await supabase
    .from('workflow_definitions')
    .select('id, name, is_restricted')
    .eq('code', code)
    .eq('is_active', true)
    .single();

  return data;
}

// ============================================================================
// V3: Workflow Yetkilendirme Fonksiyonları
// ============================================================================

/**
 * Çalışanın tüm pozisyonlarını getirir (primary ve secondary)
 */
async function getEmployeePositionIds(
  supabase: SupabaseClient,
  employeeId: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from('employee_positions')
    .select('position_id')
    .eq('employee_id', employeeId)
    .is('end_date', null); // Aktif atamalar

  if (error || !data) return [];
  return data.map(ep => ep.position_id);
}

interface InitiatorRule {
  position_id: string | null;
  unit_id: string | null;
}

/**
 * Bir workflow'u başlatabilecek kuralları getirir (pozisyon veya departman bazlı)
 */
async function getWorkflowInitiatorRules(
  supabase: SupabaseClient,
  workflowDefinitionId: string
): Promise<InitiatorRule[]> {
  const { data, error } = await supabase
    .from('workflow_initiators')
    .select('position_id, unit_id')
    .eq('workflow_definition_id', workflowDefinitionId);

  if (error || !data) return [];
  return data as InitiatorRule[];
}

/**
 * Çalışanın primary pozisyonunun unit_id'sini getirir
 */
async function getEmployeeUnitId(
  supabase: SupabaseClient,
  employeeId: string
): Promise<string | null> {
  const primaryPosition = await getEmployeePrimaryPosition(supabase, employeeId);
  return primaryPosition?.position.unit_id ?? null;
}

/**
 * Çalışanın belirli bir workflow'u başlatıp başlatamayacağını kontrol eder.
 * Kural bazlı kontrol: position_id eşleşmesi VEYA unit_id eşleşmesi yeterli.
 * workflows.start_any izni (Admin) tüm workflow'ları başlatabilir.
 */
export async function canStartWorkflow(
  supabase: SupabaseClient,
  employeeId: string,
  workflowDefinitionId: string,
  canStartAny = false
): Promise<boolean> {
  // workflows.start_any: başlatıcı kısıtı olmadan her workflow
  if (canStartAny) return true;

  // 1. Workflow'u al
  const { data: workflow } = await supabase
    .from('workflow_definitions')
    .select('is_restricted')
    .eq('id', workflowDefinitionId)
    .eq('is_active', true)
    .single();

  if (!workflow) return false;

  // 2. Kısıtlı değilse herkes başlatabilir
  if (!workflow.is_restricted) return true;

  // 3. Initiator kurallarını al
  const rules = await getWorkflowInitiatorRules(supabase, workflowDefinitionId);
  if (rules.length === 0) return false;

  // 4. Çalışanın pozisyon ve departman bilgilerini al
  const [employeePositionIds, employeeUnitId] = await Promise.all([
    getEmployeePositionIds(supabase, employeeId),
    getEmployeeUnitId(supabase, employeeId),
  ]);

  // 5. Herhangi bir kural eşleşiyor mu?
  return rules.some(rule => {
    if (rule.position_id && employeePositionIds.includes(rule.position_id)) return true;
    if (rule.unit_id && employeeUnitId === rule.unit_id) return true;
    return false;
  });
}

/**
 * Çalışanın bir workflow'un taleplerini departman görünürlüğü kapsamında
 * görüntüleyip görüntüleyemeyeceğini kontrol eder — RLS'teki
 * can_view_workflow_requests() fonksiyonunun initiator-kuralı dalının
 * uygulama katmanı karşılığı (PDF/ek indirme gibi elle yetki kontrolü
 * yapan uçlar için).
 *
 * canStartWorkflow'dan iki bilinçli farkı var:
 * - Kısıtsız (is_restricted=false) workflow'lar için HER ZAMAN false döner;
 *   kişisel taleplerin (izin, avans vb.) dosyaları herkese açılmamalı.
 * - RLS ile aynı şekilde primary şartı aramaz; çalışanın herhangi bir
 *   aktif pozisyon ataması kurala uyuyorsa yeterlidir.
 */
export async function isDepartmentViewer(
  supabase: SupabaseClient,
  employeeId: string,
  workflowDefinitionId: string
): Promise<boolean> {
  // 1. Workflow'u al — yalnızca kısıtlı workflow'larda departman görünürlüğü var
  const { data: workflow } = await supabase
    .from('workflow_definitions')
    .select('is_restricted')
    .eq('id', workflowDefinitionId)
    .eq('is_active', true)
    .single();

  if (!workflow?.is_restricted) return false;

  // 2. Initiator kurallarını al
  const rules = await getWorkflowInitiatorRules(supabase, workflowDefinitionId);
  if (rules.length === 0) return false;

  // 3. Çalışanın tüm aktif pozisyon atamalarını al (birim bilgisiyle)
  const { data: assignments } = await supabase
    .from('employee_positions')
    .select(`
      position_id,
      position:positions (
        unit_id
      )
    `)
    .eq('employee_id', employeeId)
    .is('end_date', null); // Aktif atama = bitiş tarihi yok

  if (!assignments || assignments.length === 0) return false;

  // 4. Herhangi bir atama herhangi bir kurala uyuyor mu?
  return rules.some(rule =>
    assignments.some(assignment => {
      if (rule.position_id && rule.position_id === assignment.position_id) return true;
      const position = Array.isArray(assignment.position)
        ? assignment.position[0]
        : assignment.position;
      if (rule.unit_id && position?.unit_id === rule.unit_id) return true;
      return false;
    })
  );
}

/**
 * Müdür kapsamı: oturumdaki kişi talebi birim amiri olarak (salt okunur) görebilir mi?
 * RLS'teki private.rls_unit_manager_request_ids() ile aynı kural (birimi + alt
 * birimleri, "Müdür görür" işaretli süreçler, taslak ve içerik kısıtlı hariç).
 * PDF/ek gibi service role ile sunan uçlar için. Kendi talebi bu kümede değildir
 * (talep sahibi dalı ayrıca kontrol edilir).
 *
 * @param isUnitManager my_access().is_unit_manager — false ise sorgu atılmaz.
 */
export async function isUnitManagerViewer(
  supabase: SupabaseClient,
  isUnitManager: boolean,
  requestId: string
): Promise<boolean> {
  if (!isUnitManager) return false;
  const { data, error } = await supabase
    .rpc('unit_manager_requests')
    .select('id')
    .eq('id', requestId)
    .maybeSingle();
  if (error) {
    console.error('[isUnitManagerViewer] unit_manager_requests failed:', error);
    return false;
  }
  return !!data;
}

/**
 * Çalışanın başlatabileceği tüm workflow'ları getirir.
 * workflows.start_any izni (Admin) tüm aktif workflow'ları görebilir.
 */
export async function getAvailableWorkflows(
  supabase: SupabaseClient,
  employeeId: string,
  canStartAny = false
): Promise<WorkflowDefinition[]> {
  // 1. Tüm aktif workflow'ları al
  const { data: workflows, error } = await supabase
    .from('workflow_definitions')
    .select(`
      id,
      code,
      name,
      description,
      is_active,
      is_restricted,
      created_at,
      updated_at
    `)
    .eq('is_active', true)
    .order('name');

  if (error || !workflows) return [];

  // workflows.start_any: tüm aktif workflow'lar
  if (canStartAny) {
    return workflows as WorkflowDefinition[];
  }

  // 2. Çalışanın pozisyon ve departman bilgilerini al
  const [employeePositionIds, employeeUnitId] = await Promise.all([
    getEmployeePositionIds(supabase, employeeId),
    getEmployeeUnitId(supabase, employeeId),
  ]);

  // 3. Her workflow için yetki kontrolü yap
  const availableWorkflows: WorkflowDefinition[] = [];

  for (const workflow of workflows) {
    // Kısıtlı değilse ekle
    if (!workflow.is_restricted) {
      availableWorkflows.push(workflow as WorkflowDefinition);
      continue;
    }

    // Kısıtlıysa, kural bazlı kontrol yap (pozisyon veya departman)
    const rules = await getWorkflowInitiatorRules(supabase, workflow.id);
    const hasPermission = rules.some(rule => {
      if (rule.position_id && employeePositionIds.includes(rule.position_id)) return true;
      if (rule.unit_id && employeeUnitId === rule.unit_id) return true;
      return false;
    });

    if (hasPermission) {
      availableWorkflows.push(workflow as WorkflowDefinition);
    }
  }

  return availableWorkflows;
}

