import type { PdfApproval } from './types';

/**
 * PDF'te kolonu çizilen ama zincirde hiç oluşmamış adımın durumu (REBV-49).
 * Şablonlar bu satıra ad/imza/"İmza" yer tutucusu basmaz; kutu boş kalır.
 */
export const SKIPPED_STEP_STATUS = 'SKIPPED';

export interface UnitHeadStepDef {
  step_order: number;
  name: string | null;
  form_section_key: string | null;
}

/**
 * Birim Amiri (UNIT_HEAD) adımı talep oluşturulurken atlandıysa — çözülen amir
 * zincirin ilerisinde zaten onaycı (workflow-service, 2026-07-23) — PDF'te kolonu
 * kaybolmasın, boş görünsün diye aktif turun onay listesine yer tutucu satır ekler.
 *
 * Satır yalnız zincir kurulmuşsa eklenir: adımdan sonraki bir adımın satırı var,
 * kendi satırı yok. Yer tutucu imza toplamaya ve ilerleme hesabına girmez; yalnız
 * şablonlara verilen listede durur.
 */
export function withSkippedUnitHeadColumns(
  approvals: PdfApproval[],
  unitHeadSteps: UnitHeadStepDef[],
): PdfApproval[] {
  const placeholders: PdfApproval[] = [];
  for (const step of unitHeadSteps) {
    const hasOwnRow = approvals.some((a) => a.workflow_step?.step_order === step.step_order);
    const chainBuilt = approvals.some((a) => (a.workflow_step?.step_order ?? 0) > step.step_order);
    if (hasOwnRow || !chainBuilt) continue;

    // sequence_order 1..N yeniden numaralanmış olabilir (atlanan adım delik bırakmaz);
    // yer tutucuyu önceki adımların hemen arkasına koy (sequence_order'a göre sıralayan şablonlar için).
    const before = approvals
      .filter((a) => (a.workflow_step?.step_order ?? 0) < step.step_order)
      .map((a) => a.sequence_order ?? a.workflow_step.step_order);
    const sequenceOrder = (before.length > 0 ? Math.max(...before) : 0) + 0.5;

    placeholders.push({
      status: SKIPPED_STEP_STATUS,
      comment: null,
      decided_at: null,
      sequence_order: sequenceOrder,
      workflow_step: {
        step_order: step.step_order,
        name: step.name,
        approver_type: 'UNIT_HEAD',
        phase: 'APPROVAL',
        form_section_key: step.form_section_key,
        static_position: null,
      },
      approver: {
        id: `__skipped_step_${step.step_order}__`,
        first_name: '',
        last_name: '',
        signature_text: null,
        signature_font: null,
      },
      acted_by: null,
    });
  }
  return placeholders.length > 0 ? [...approvals, ...placeholders] : approvals;
}
