// Notification Service - V2
// Bildirim oluşturma ve yönetimi + Email gönderimi

import { SupabaseClient } from '@supabase/supabase-js';
import { NotificationType } from './types';
import { sendNotificationEmail, type SendNotificationEmailParams } from '@/lib/email/email-service';
import { buildRequestEmailContext } from '@/lib/email/request-summary';
import { formatTrDateTime } from '@/lib/timezone';
import { getActiveDelegateIdsForRequest, getEmployeeFullName } from './delegation';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

// ============================================================================
// Types
// ============================================================================

interface CreateNotificationParams {
  userId: string;  // app_users.id (auth user id)
  title: string;
  message: string;
  type: NotificationType;
  referenceId?: string;  // request_id veya başka bir referans
}

interface UserInfo {
  id: string;
  email: string | null;
  fullName: string | null;
}

export interface DecisionExtras {
  decidedByName?: string;
  decisionComment?: string;
  /** E-posta meta satırı / not kutusu etiketi (varsayılan: türe göre). */
  decidedByLabel?: string;
  commentLabel?: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Employee ID'den user ID, email ve ad-soyad bilgisini bulur.
 */
async function getUserInfoByEmployeeId(
  supabase: SupabaseClient,
  employeeId: string
): Promise<UserInfo | null> {
  const { data } = await supabase
    .from('app_users')
    .select('id, email, employee:employees(first_name, last_name)')
    .eq('employee_id', employeeId)
    .single();

  if (!data) return null;
  const emp = (data as { employee?: { first_name?: string; last_name?: string } }).employee;
  const fullName = emp ? `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || null : null;
  return { id: data.id, email: data.email, fullName };
}

/**
 * Bildirim e-postası bağlamı (adım/sıradaki onaycı, deep-link, revize yazışması)
 * için salt-okuma client'ı. Bildirimi tetikleyen kişinin oturumu kullanılamaz:
 * kısıtlı süreçlerde (is_restricted) request_approvals RLS'i onaycıya yalnız kendi
 * satırlarını gösterir → "Adım 3/1", boş "Sıradaki", genel /approvals linki çıkıyordu.
 * Alıcı zaten talebin onaycısı/sahibi/vekili olduğundan içerik yetki dışına çıkmaz.
 * Oturumsuz (persistSession: false) olduğundan modül seviyesinde tek örnek paylaşılır.
 */
let emailContextClient: SupabaseClient | null = null;
function createEmailContextClient(): SupabaseClient {
  emailContextClient ??= createServiceRoleClient() as unknown as SupabaseClient;
  return emailContextClient;
}

/** Revize yazışması (revize notu + Revize Açıklaması) yalnız onaycıya giden bildirimlerde. */
const REVISION_EXCHANGE_EMAIL_TYPES: ReadonlySet<string> = new Set([
  'APPROVAL_REQUIRED',
  'REQUEST_UPDATED',
]);

/**
 * Email payload'ını request bağlamından zenginleştirir.
 * Helper hata verirse minimal payload döner — email gönderimi engellenmemeli.
 */
async function enrichEmailPayload(
  requestId: string,
  base: SendNotificationEmailParams,
  recipientName: string | null,
  extras?: DecisionExtras
): Promise<SendNotificationEmailParams> {
  try {
    const ctx = await buildRequestEmailContext(createEmailContextClient(), requestId);
    if (!ctx) return base;
    return {
      ...base,
      recipientName: recipientName || undefined,
      requesterName: ctx.requesterName || undefined,
      requesterPosition: ctx.requesterPosition || undefined,
      workflowName: ctx.workflowName,
      workflowCode: ctx.workflowCode,
      requestId: ctx.requestId,
      submittedAt: ctx.submittedAt || undefined,
      details: ctx.details,
      currentStep: ctx.currentStep,
      totalSteps: ctx.totalSteps,
      nextApproverName: ctx.nextApproverName || undefined,
      decidedByName: extras?.decidedByName,
      decisionComment: extras?.decisionComment,
      decidedByLabel: extras?.decidedByLabel,
      commentLabel: extras?.commentLabel,
      revisionExchange:
        REVISION_EXCHANGE_EMAIL_TYPES.has(base.type) && ctx.revisionExchange
          ? ctx.revisionExchange
          : undefined,
    };
  } catch (err) {
    console.error('[Email] enrichEmailPayload failed, sending minimal payload:', err);
    return base;
  }
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Tek bir bildirim oluşturur.
 *
 * Bildirimi her zaman sunucu (service role) yazar: kullanıcı oturumu bildirim
 * oluşturamaz (DB'de authenticated için INSERT ve create_notification yetkisi
 * yok — sql/hardening_2_server_side_state_writes.sql). Böylece giriş yapmış biri
 * API'ye doğrudan istek atıp başkası adına bildirim üretemez. `supabase`
 * parametresi imza uyumu için durur; yazma için kullanılmaz.
 */
export async function createNotification(
  supabase: SupabaseClient,
  params: CreateNotificationParams
): Promise<void> {
  const { data, error } = await createServiceRoleClient().rpc('create_notification', {
    p_user_id: params.userId,
    p_title: params.title,
    p_message: params.message,
    p_type: params.type,
    p_reference_id: params.referenceId || null,
  });

  if (error) {
    console.error('Failed to create notification:', error);
  } else {
    console.log('Notification created with id:', data);
  }
}

/**
 * Onaycıya "onay bekliyor" bildirimi gönderir + zenginleştirilmiş email
 */
export async function notifyApprover(
  supabase: SupabaseClient,
  approverEmployeeId: string,
  requesterName: string,
  requestId: string,
  workflowName: string,
  subject?: string,
  // Revize sorumlusuna giden bildirim gibi özel metinler (tip, deep-link ve vekil
  // fan-out aynı kalır). message verilirse vekile "(X adına vekaleten)" eklenir.
  content?: { title: string; message: string; extras?: DecisionExtras; ctaLabel?: string }
): Promise<void> {
  const title = content?.title ?? 'Onay Bekleyen Talep';
  const subjectLine = subject ? `\nKonu: ${subject}` : '';
  const message =
    content?.message ??
    `${requesterName} tarafından oluşturulan ${workflowName} süreci onayınızı bekliyor.${subjectLine}`;
  const type = 'APPROVAL_REQUIRED';

  // V5: Onaycının bu request'teki aktif PENDING approval id'sini bulup deep-link'e ekle.
  // Vekil için de aynı link geçerli: /approvals/[id] satırı RLS ile vekile açık.
  const ctaPath = await buildApproverCtaPath(approverEmployeeId, requestId, 'PENDING');

  const userInfo = await getUserInfoByEmployeeId(supabase, approverEmployeeId);
  if (userInfo) {
    // In-app bildirim — kısa metin
    await createNotification(supabase, {
      userId: userInfo.id,
      title,
      message,
      type,
      referenceId: requestId,
    });

    // Email — zengin payload (helper hata verirse minimal payload ile fallback).
    if (userInfo.email) {
      const payload = await enrichEmailPayload(
        requestId,
        { to: userInfo.email, title, message, type, ctaPath, ctaLabel: content?.ctaLabel },
        userInfo.fullName,
        content?.extras
      );
      await sendNotificationEmail(payload);
    }
  }

  // Vekalet (Faz B): onaycının bu süreçte aktif vekili varsa aynı bildirim ona da
  // gider (onaycıya da gitmeye devam eder — döndüğünde görsün). Hata ana akışı
  // engellemesin.
  try {
    const delegateIds = await getActiveDelegateIdsForRequest(approverEmployeeId, requestId);
    if (delegateIds.length === 0) return;

    const approverName =
      userInfo?.fullName ?? (await getEmployeeFullName(supabase, approverEmployeeId));
    const onBehalf = approverName ? `${approverName} adına vekaleten` : 'vekaleten';
    const delegateMessage = content?.message
      ? `${content.message} (${onBehalf})`
      : `${requesterName} tarafından oluşturulan ${workflowName} süreci onayınızı bekliyor (${onBehalf}).${subjectLine}`;

    for (const delegateId of delegateIds) {
      const delegateInfo = await getUserInfoByEmployeeId(supabase, delegateId);
      if (!delegateInfo) continue;
      await createNotification(supabase, {
        userId: delegateInfo.id,
        title,
        message: delegateMessage,
        type,
        referenceId: requestId,
      });
      if (delegateInfo.email) {
        const payload = await enrichEmailPayload(
          requestId,
          { to: delegateInfo.email, title, message: delegateMessage, type, ctaPath, ctaLabel: content?.ctaLabel },
          delegateInfo.fullName,
          content?.extras
        );
        await sendNotificationEmail(payload);
      }
    }
  } catch (err) {
    console.error('[notification] delegate fan-out failed:', err);
  }
}

/**
 * Onaycı için deep-link CTA path üretir.
 * Onaycının bu request'teki en güncel (aktif cycle) approval kaydını bulur ve
 * /approvals/[approvalId]'ye yönlendiren path döner. Bulamazsa /approvals listesine düşer.
 * Alıcının satırı tetikleyenin RLS'ine görünmeyebilir → createEmailContextClient.
 */
async function buildApproverCtaPath(
  approverEmployeeId: string,
  requestId: string,
  status: 'PENDING' | 'APPROVED'
): Promise<string> {
  try {
    const { data } = await createEmailContextClient()
      .from('request_approvals')
      .select('id')
      .eq('request_id', requestId)
      .eq('approver_employee_id', approverEmployeeId)
      .eq('status', status)
      .order('revision_cycle', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data?.id) return `/approvals/${data.id}`;
  } catch (err) {
    console.error('[notification] buildApproverCtaPath failed:', err);
  }
  return '/approvals';
}

/**
 * Talep edene "onaylandı" bildirimi gönderir + zenginleştirilmiş email
 */
export async function notifyRequestApproved(
  supabase: SupabaseClient,
  requesterEmployeeId: string,
  requestId: string,
  workflowName: string,
  subject?: string,
  extras?: DecisionExtras
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, requesterEmployeeId);
  if (!userInfo) return;

  const title = 'Talep Onaylandı';
  const subjectLine = subject ? `\nKonu: ${subject}` : '';
  const message = `${workflowName} talebiniz onaylandı.${subjectLine}`;
  const type = 'REQUEST_APPROVED';

  await createNotification(supabase, {
    userId: userInfo.id,
    title,
    message,
    type,
    referenceId: requestId,
  });

  if (userInfo.email) {
    const payload = await enrichEmailPayload(
      requestId,
      { to: userInfo.email, title, message, type, ctaPath: `/my-requests/${requestId}` },
      userInfo.fullName,
      extras
    );
    await sendNotificationEmail(payload);
  }
}

/**
 * Talep edene "reddedildi" bildirimi gönderir + zenginleştirilmiş email
 */
export async function notifyRequestRejected(
  supabase: SupabaseClient,
  requesterEmployeeId: string,
  requestId: string,
  workflowName: string,
  rejectedBy: string,
  subject?: string,
  extras?: DecisionExtras
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, requesterEmployeeId);
  if (!userInfo) return;

  const title = 'Talep Reddedildi';
  const subjectLine = subject ? `\nKonu: ${subject}` : '';
  const message = `${workflowName} talebiniz ${rejectedBy} tarafından reddedildi.${subjectLine}`;
  const type = 'REQUEST_REJECTED';

  await createNotification(supabase, {
    userId: userInfo.id,
    title,
    message,
    type,
    referenceId: requestId,
  });

  if (userInfo.email) {
    // Reddeden kişi rejectedBy parametresi olarak zaten geliyor; extras override edebilir.
    const mergedExtras: DecisionExtras = {
      decidedByName: extras?.decidedByName || rejectedBy,
      decisionComment: extras?.decisionComment,
    };
    const payload = await enrichEmailPayload(
      requestId,
      { to: userInfo.email, title, message, type, ctaPath: `/my-requests/${requestId}` },
      userInfo.fullName,
      mergedExtras
    );
    await sendNotificationEmail(payload);
  }
}

/**
 * Kullanıcının okunmamış bildirim sayısını getirir
 */
export async function getUnreadNotificationCount(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  return count || 0;
}

/**
 * V5: Talep güncellendiğinde, daha önce onaylamış onaycılara
 * "talep güncellendi" bildirimi gönderir.
 *
 * Resubmit sonrası eski cycle'da APPROVED veren onaycılara distinct olarak çağrılır
 * (talep edenin kendisi hariç).
 */
export async function notifyRequestUpdated(
  supabase: SupabaseClient,
  recipientEmployeeId: string,
  requestId: string,
  workflowName: string,
  updaterName: string,
  subject?: string
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, recipientEmployeeId);
  if (!userInfo) return;

  const title = 'Talep Güncellendi';
  const subjectLine = subject ? `\nKonu: ${subject}` : '';
  const message = `Önceden onayladığınız ${workflowName} talebi ${updaterName} tarafından güncellendi ve onay zinciri yeniden başlatıldı.${subjectLine}`;
  const type: NotificationType = 'REQUEST_UPDATED';

  await createNotification(supabase, {
    userId: userInfo.id,
    title,
    message,
    type,
    referenceId: requestId,
  });

  // V5: Bu kullanıcının request'teki en güncel APPROVED kaydına yönlendir
  // (genelde önceki cycle'da onay vermiş olduğu kayıt). Bulamazsa /approvals listesi.
  const ctaPath = await buildApproverCtaPath(recipientEmployeeId, requestId, 'APPROVED');
  if (userInfo.email) {
    const payload = await enrichEmailPayload(
      requestId,
      { to: userInfo.email, title, message, type, ctaPath },
      userInfo.fullName
    );
    await sendNotificationEmail(payload);
  }
}

/**
 * V5: Onaycı "revize iste" dediğinde talep edene
 * "düzeltmen gereken bir talep var" bildirimi gönderir.
 *
 * extraApproverNames: revizeyle birlikte onay zincirine eklenen kişiler (Olur —
 * yönetici ek onaycı). Metne eklenir; yeniden gönderimde zincire otomatik girerler.
 */
export async function notifyRevisionRequested(
  supabase: SupabaseClient,
  requesterEmployeeId: string,
  requestId: string,
  workflowName: string,
  requestedByName: string,
  comment: string,
  subject?: string,
  extraApproverNames?: string[],
  // Revizeyi isteyen "doğrudan bana dönsün" dediyse yeniden gönderimde zincir ona atlar
  // (vekaleten istendiyse asıl onaycının adı)
  returnsToName?: string | null
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, requesterEmployeeId);
  if (!userInfo) return;

  const title = 'Revize İstendi';
  const subjectLine = subject ? `\nKonu: ${subject}` : '';
  const extraLine = extraApproverNames?.length
    ? `\nOnay zincirine eklenen kişiler: ${extraApproverNames.join(', ')} (yeniden gönderdiğinizde sırayla onay verecekler).`
    : '';
  const returnLine = returnsToName
    ? `\nYeniden gönderdiğinizde talep önceki onaylar korunarak doğrudan ${returnsToName} onayına dönecek.`
    : '';
  const message = `${workflowName} talebiniz için ${requestedByName} revize istedi. "${comment}"${extraLine}${returnLine}${subjectLine}`;
  const type: NotificationType = 'REVISION_REQUESTED';

  await createNotification(supabase, {
    userId: userInfo.id,
    title,
    message,
    type,
    referenceId: requestId,
  });

  if (userInfo.email) {
    const extras: DecisionExtras = {
      decidedByName: requestedByName,
      decisionComment: comment,
    };
    const payload = await enrichEmailPayload(
      requestId,
      { to: userInfo.email, title, message, type, ctaPath: `/my-requests/${requestId}` },
      userInfo.fullName,
      extras
    );
    await sendNotificationEmail(payload);
  }
}

/**
 * Revize sorumlusu (ara adım) bildirimi: sorumluya talebin onay ekranına götüren
 * "düzeltmeniz bekleniyor" bildirimi + e-posta. APPROVAL_REQUIRED tipiyle gider
 * (zil → Bekleyen Onaylar, e-posta → satırın onay ekranı); aktif vekile de iletilir.
 */
export async function notifyRevisionAssigned(
  supabase: SupabaseClient,
  params: {
    assigneeEmployeeId: string;
    requestId: string;
    workflowName: string;
    requestedByName: string;
    comment: string;
    /** RETURN_TO_REVIEWER: düzeltme sonrası doğrudan bu kişiye döner. */
    returnsToName: string | null;
  }
): Promise<void> {
  const { assigneeEmployeeId, requestId, workflowName, requestedByName, comment, returnsToName } = params;
  const flowLine = returnsToName
    ? `Düzeltip onayladığınızda talep doğrudan ${returnsToName} onayına dönecek.`
    : 'Onayınızdan sonra zincir sizden itibaren sırayla devam edecek.';
  await notifyApprover(supabase, assigneeEmployeeId, requestedByName, requestId, workflowName, undefined, {
    title: 'Revize İstendi — Düzeltmeniz Bekleniyor',
    message: `${requestedByName}, ${workflowName} talebinde düzeltme için revizeyi size gönderdi. "${comment}"\n${flowLine}`,
    extras: {
      decidedByName: requestedByName,
      decisionComment: comment,
      decidedByLabel: 'Revize İsteyen',
      commentLabel: 'Revize Notu',
    },
    ctaLabel: 'Talebi İncele ve Düzelt',
  });
}

/**
 * Revize ara adıma gönderildiğinde talep sahibine bilgi (yalnız uygulama içi —
 * talep sahibinden işlem beklenmiyor, e-posta gürültüsü yapılmaz).
 */
export async function notifyRequesterRevisionAssigned(
  supabase: SupabaseClient,
  params: {
    requesterEmployeeId: string;
    requestId: string;
    workflowName: string;
    requestedByName: string;
    assigneeLabel: string;
    comment: string;
  }
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, params.requesterEmployeeId);
  if (!userInfo) return;
  const type: NotificationType = 'REVISION_REQUESTED';
  await createNotification(supabase, {
    userId: userInfo.id,
    title: 'Revize İstendi',
    message: `${params.workflowName} talebiniz için ${params.requestedByName} revize istedi; düzeltme sorumlusu: ${params.assigneeLabel}. Sizden işlem beklenmiyor. "${params.comment}"`,
    type,
    referenceId: params.requestId,
  });
}

/**
 * @mention: anılan kişinin talepteki rolüne göre deep-link — sırası gelmiş onay
 * satırı varsa onay ekranı, talep sahibiyse Taleplerim, değilse tarafsız detay
 * sayfası (/requests/[id], RLS'li; anılabilenler zaten talebi görebilenlerdir).
 */
async function buildMentionCtaPath(employeeId: string, requestId: string): Promise<string> {
  try {
    const client = createEmailContextClient();
    const { data: req } = await client
      .from('requests')
      .select('requester_employee_id, current_revision_cycle')
      .eq('id', requestId)
      .single();
    if (req) {
      const { data: pending } = await client
        .from('request_approvals')
        .select('id')
        .eq('request_id', requestId)
        .eq('approver_employee_id', employeeId)
        .eq('revision_cycle', req.current_revision_cycle ?? 0)
        .eq('status', 'PENDING')
        .order('sequence_order', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (pending?.id) return `/approvals/${pending.id}`;
      if (req.requester_employee_id === employeeId) return `/my-requests/${requestId}`;
    }
  } catch (err) {
    console.error('[notification] buildMentionCtaPath failed:', err);
  }
  return `/requests/${requestId}`;
}

const MENTION_EXCERPT_LENGTH = 140;

/**
 * @mention: notta anılan kişiye "sizden bahsedildi" bildirimi + e-posta (notun
 * tamamı e-postada). Vekile fan-out yapılmaz — anma kişiye özeldir.
 * @returns en az bir kanal (uygulama içi) ulaştıysa true
 */
export async function notifyMentioned(
  supabase: SupabaseClient,
  params: {
    mentionedEmployeeId: string;
    requestId: string;
    workflowName: string;
    mentionedByName: string;
    note: string;
    /** "onay notunda" | "red gerekçesinde" | "revize notunda" | "revize açıklamasında" */
    contextLabel: string;
  }
): Promise<boolean> {
  const userInfo = await getUserInfoByEmployeeId(supabase, params.mentionedEmployeeId);
  if (!userInfo) return false;

  const title = 'Bir Notta Sizden Bahsedildi';
  const excerpt =
    params.note.length > MENTION_EXCERPT_LENGTH
      ? `${params.note.slice(0, MENTION_EXCERPT_LENGTH).trimEnd()}…`
      : params.note;
  const message = `${params.mentionedByName}, ${params.workflowName} talebindeki ${params.contextLabel} sizden bahsetti: "${excerpt}"`;
  const type: NotificationType = 'MENTIONED';

  await createNotification(supabase, {
    userId: userInfo.id,
    title,
    message,
    type,
    referenceId: params.requestId,
  });

  if (userInfo.email) {
    const ctaPath = await buildMentionCtaPath(params.mentionedEmployeeId, params.requestId);
    const payload = await enrichEmailPayload(
      params.requestId,
      {
        to: userInfo.email,
        title,
        message: `${params.mentionedByName}, ${params.workflowName} talebindeki ${params.contextLabel} sizden bahsetti.`,
        type,
        ctaPath,
        ctaLabel: 'Talebi Görüntüle',
      },
      userInfo.fullName,
      { decidedByName: params.mentionedByName, decisionComment: params.note }
    );
    await sendNotificationEmail(payload);
  }
  return true;
}

/**
 * Ek onaycı (DIRECT mod): yönetici belgeyi revizeye göndermeden zincire kişi
 * ekledi → talep edene bilgi (yalnız uygulama içi; talep sahibinin aksiyonu yok).
 * Eklenen kişilere sıraları gelince standart notifyApprover gider.
 */
export async function notifyExtraApproversAdded(
  supabase: SupabaseClient,
  requesterEmployeeId: string,
  requestId: string,
  workflowName: string,
  addedByName: string,
  extraApproverNames: string[],
  note?: string | null
): Promise<void> {
  const userInfo = await getUserInfoByEmployeeId(supabase, requesterEmployeeId);
  if (!userInfo) return;

  const noteLine = note?.trim() ? ` Not: "${note.trim()}"` : '';
  await createNotification(supabase, {
    userId: userInfo.id,
    title: 'Onay Zincirine Ekleme',
    message: `${workflowName} talebinize ${addedByName} tarafından ek onaycı eklendi: ${extraApproverNames.join(', ')}. Onayları sonrası talep ${addedByName} onayına döner.${noteLine}`,
    type: 'REQUEST_UPDATED',
    referenceId: requestId,
  });
}

// ============================================================================
// Görev dönüşü (REBV-55)
// ============================================================================

/** Bildirim metnindeki görev özeti üst sınırı (tamamı talep detayında) */
const TASK_RETURN_SUMMARY_MAX = 280;

/**
 * Şehir İçi/Dışı Görev Formu: göreve giden kişi dönüş bilgisini (gerçekleşen
 * tarihler + görev özeti) gönderince Genel Koordinatör'e BYS içi bilgilendirme
 * (Saadet Hanım, REBV-55 madde 3). Onay adımı değildir. E-posta şimdilik yok —
 * Saadet Hanım'ın cevabına göre eklenecek (REBV-55 comment 10828, soru 5).
 *
 * Alıcı: talebin aktif turundaki son APPROVAL adımının onaycısı (Genel Koordinatör).
 * Göreve giden kişinin kendisiyse gönderilmez. Hata yutulur (çağıran after() içinde).
 */
export async function notifyTaskReturnReported(supabase: SupabaseClient, requestId: string): Promise<void> {
  const db = createServiceRoleClient();
  const { data: req } = await db
    .from('requests')
    .select('requester_employee_id, current_revision_cycle')
    .eq('id', requestId)
    .single();
  if (!req) return;

  const { data: approvals } = await db
    .from('request_approvals')
    .select('approver_employee_id, sequence_order, workflow_step:workflow_steps(phase)')
    .eq('request_id', requestId)
    .eq('revision_cycle', req.current_revision_cycle ?? 0)
    .order('sequence_order', { ascending: false });
  const coordinator = (approvals ?? []).find((a) => {
    const step = (Array.isArray(a.workflow_step) ? a.workflow_step[0] : a.workflow_step) as { phase?: string } | null;
    return step?.phase === 'APPROVAL';
  });
  if (!coordinator || coordinator.approver_employee_id === req.requester_employee_id) return;

  const [{ data: travel }, travelerName, userInfo] = await Promise.all([
    db
      .from('travel_assignment_requests')
      .select('assignment_subject, destination_city, actual_departure_at, actual_return_at, assignment_summary')
      .eq('request_id', requestId)
      .single(),
    getEmployeeFullName(db, req.requester_employee_id),
    getUserInfoByEmployeeId(supabase, coordinator.approver_employee_id),
  ]);
  if (!userInfo) return;

  const summary = (travel?.assignment_summary ?? '').trim();
  const shortSummary =
    summary.length > TASK_RETURN_SUMMARY_MAX ? `${summary.slice(0, TASK_RETURN_SUMMARY_MAX).trimEnd()}…` : summary;
  const place = [travel?.destination_city, travel?.assignment_subject].filter(Boolean).join(' — ');
  const lines = [
    `${travelerName ?? 'Göreve giden personel'} görev dönüşünü bildirdi${place ? `: ${place}` : '.'}`,
    travel?.actual_departure_at && travel?.actual_return_at
      ? `Gidiş: ${formatTrDateTime(travel.actual_departure_at)} · Dönüş: ${formatTrDateTime(travel.actual_return_at)}`
      : null,
    shortSummary ? `Özet: ${shortSummary}` : null,
  ].filter(Boolean);

  await createNotification(supabase, {
    userId: userInfo.id,
    title: 'Görev Dönüşü Bildirildi',
    message: lines.join('\n'),
    type: 'TASK_RETURN_REPORTED',
    referenceId: requestId,
  });
}

// ============================================================================
// Vekalet (Faz B) bildirimleri
// ============================================================================

export interface DelegationAssignedInfo {
  delegateEmployeeId: string;
  delegatorEmployeeId: string;
  delegatorName: string;
  delegateName: string;
  /** REBV-51: vekâletin kapsadığı belge türleri (süreç adları) */
  workflowNames: string[];
  startsAt: string; // ISO (UTC)
  endsAt: string;   // ISO (UTC)
  reason?: string | null;
  /** Delegator'ın şu an sırası gelmiş bekleyen onay sayısı (vekile bilgi) */
  pendingCount?: number;
  /** Admin başkası adına tanımladıysa delegator'a da bilgi gider */
  createdByOther?: boolean;
}

/**
 * Vekil atandı: vekile (in-app + e-posta) ve — admin tanımladıysa — delegator'a.
 */
export async function notifyDelegationAssigned(
  supabase: SupabaseClient,
  info: DelegationAssignedInfo
): Promise<void> {
  const type: NotificationType = 'DELEGATION_ASSIGNED';
  const range = `${formatTrDateTime(info.startsAt)} – ${formatTrDateTime(info.endsAt)}`;
  const scope = describeDelegationScope(info.workflowNames);

  const delegate = await getUserInfoByEmployeeId(supabase, info.delegateEmployeeId);
  if (delegate) {
    const pendingLine = info.pendingCount
      ? ` Şu an sırası gelmiş ${info.pendingCount} bekleyen onay var.`
      : '';
    const title = 'Vekil Olarak Tanımlandınız';
    const message = `${info.delegatorName} sizi ${range} tarihleri arasında ${scope} için vekil olarak tanımladı. Bu belgelerde ${info.delegatorName} adına onay verebilirsiniz; işlemler "vekaleten" olarak kaydedilir.${pendingLine}`;

    await createNotification(supabase, { userId: delegate.id, title, message, type });

    if (delegate.email) {
      await sendNotificationEmail({
        to: delegate.email,
        title,
        message,
        type,
        recipientName: delegate.fullName ?? undefined,
        details: [
          { label: 'Vekalet veren', value: info.delegatorName },
          { label: 'Belge türleri', value: info.workflowNames.join(', ') },
          { label: 'Başlangıç', value: formatTrDateTime(info.startsAt) },
          { label: 'Bitiş', value: formatTrDateTime(info.endsAt) },
          ...(info.reason ? [{ label: 'Gerekçe', value: info.reason }] : []),
        ],
        ctaPath: '/approvals',
        ctaLabel: 'Bekleyen Onayları Gör',
      });
    }
  }

  if (info.createdByOther) {
    const delegator = await getUserInfoByEmployeeId(supabase, info.delegatorEmployeeId);
    if (delegator) {
      const title = 'Adınıza Vekalet Tanımlandı';
      const message = `${range} tarihleri arasında ${scope} için ${info.delegateName} adınıza vekil olarak tanımlandı.`;
      await createNotification(supabase, { userId: delegator.id, title, message, type });
      if (delegator.email) {
        await sendNotificationEmail({
          to: delegator.email,
          title,
          message,
          type,
          recipientName: delegator.fullName ?? undefined,
          ctaPath: '/profile',
          ctaLabel: 'Vekaletlerimi Gör',
        });
      }
    }
  }
}

export interface DelegationCancelledInfo {
  delegateEmployeeId: string;
  delegatorName: string;
  workflowNames: string[];
  /** true: iptal edildi; false: bitiş tarihi erkene çekildi */
  cancelled: boolean;
  newEndsAt?: string | null;
}

/** Vekalet iptal edildi / kısaltıldı: vekile bilgi. */
export async function notifyDelegationCancelled(
  supabase: SupabaseClient,
  info: DelegationCancelledInfo
): Promise<void> {
  const delegate = await getUserInfoByEmployeeId(supabase, info.delegateEmployeeId);
  if (!delegate) return;

  const type: NotificationType = 'DELEGATION_CANCELLED';
  const title = info.cancelled ? 'Vekalet İptal Edildi' : 'Vekalet Süresi Kısaltıldı';
  const scope = describeDelegationScope(info.workflowNames);
  const message = info.cancelled
    ? `${info.delegatorName} adına ${scope} için tanımlı vekaletiniz iptal edildi.`
    : `${info.delegatorName} adına ${scope} için vekaletinizin bitişi ${formatTrDateTime(info.newEndsAt)} olarak güncellendi.`;

  await createNotification(supabase, { userId: delegate.id, title, message, type });

  if (delegate.email) {
    await sendNotificationEmail({
      to: delegate.email,
      title,
      message,
      type,
      recipientName: delegate.fullName ?? undefined,
      details: [{ label: 'Belge türleri', value: info.workflowNames.join(', ') }],
      ctaPath: '/profile',
      ctaLabel: 'Vekaletlerimi Gör',
    });
  }
}

/** Bildirim metni: 1–3 tür adıyla, fazlası sayıyla (tam liste e-posta detayında). */
function describeDelegationScope(names: string[]): string {
  if (names.length === 0) return 'seçilen belge türleri';
  if (names.length === 1) return `"${names[0]}" belge türü`;
  if (names.length <= 3) {
    const quoted = names.map((n) => `"${n}"`);
    return `${quoted.slice(0, -1).join(', ')} ve ${quoted[quoted.length - 1]} belge türleri`;
  }
  return `${names.length} belge türü`;
}
