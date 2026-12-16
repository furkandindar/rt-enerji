// Sözleşme Kapağı — client + server ortak tipler ve gövde doğrulaması.
// POST (/api/contract-cover) ve PATCH (/api/contract-cover/[id]) aynı tam payload'ı alır;
// damga vergisi alanları burada YOK (Muhasebe Müdürü adımında onay ucu yazar:
// parseStampDutyInput).

import {
  CONTRACT_TYPES,
  PAYMENT_METHODS,
  PAYMENT_SCHEDULE_MAX_ROWS,
  PRICING_TYPES,
  type ContractType,
  type PaymentMethod,
  type PricingType,
} from './constants';
import { PAYMENT_CURRENCIES, type PaymentCurrency } from '@/lib/currency';

export const SHORT_TEXT_MAX = 300;
export const LONG_TEXT_MAX = 2000;
export const CONTRACT_NO_MAX = 150;
/** numeric(16,2) üst sınırı */
const AMOUNT_MAX = 99_999_999_999_999.99;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PaymentScheduleRow {
  due_date: string;
  amount: number | null;
  description: string | null;
}

export interface ContractCoverInput {
  /** Sözleşme No / Adı — hazırlayan girer (REBV-46 comment 10833; otomatik numara yok) */
  contract_no: string;
  company_id: string;
  project_name: string;
  contract_amount: number;
  contract_currency: PaymentCurrency;
  pricing_type: PricingType;
  is_template_contract: boolean;
  contract_type: ContractType;
  contract_type_other: string | null;
  counterparty_name: string;
  subject: string;
  start_date: string | null;
  end_date: string | null;
  signing_date: string | null;
  duration_text: string | null;
  has_precondition: boolean;
  precondition_detail: string | null;
  has_penalty: boolean;
  penalty_rate: string | null;
  has_advance_payment: boolean;
  advance_rate: string | null;
  has_guarantee_letter: boolean;
  guarantee_rate: string | null;
  guarantee_expiry_date: string | null;
  payment_method: PaymentMethod;
  payment_followup_person: string | null;
  payment_schedule: PaymentScheduleRow[];
  notes: string | null;
  contact_legal_name: string;
  contact_project_info: string | null;
  contact_kep_email: string | null;
  contact_tax_info: string | null;
  contact_project_liaison: string | null;
  contact_legal_liaison: string | null;
  contact_invoice_liaison: string | null;
  contact_technical_liaison: string | null;
}

export interface StampDutyInput {
  stamp_duty_amount: number;
  stamp_duty_company_share_pct: number;
  stamp_duty_note: string | null;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

class InputError extends Error {}

const text = (raw: unknown, label: string, opts: { required?: boolean; max?: number } = {}): string | null => {
  const max = opts.max ?? SHORT_TEXT_MAX;
  if (raw !== null && raw !== undefined && typeof raw !== 'string') throw new InputError(`${label} geçersiz`);
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    if (opts.required) throw new InputError(`${label} zorunludur`);
    return null;
  }
  if (value.length > max) throw new InputError(`${label} en fazla ${max} karakter olabilir`);
  return value;
};

const requiredText = (raw: unknown, label: string, max?: number): string =>
  text(raw, label, { required: true, max }) as string;

const optionalDate = (raw: unknown, label: string): string | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string' || !DATE_RE.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) {
    throw new InputError(`${label} geçersiz`);
  }
  return raw;
};

const amount = (raw: unknown, label: string, opts: { required?: boolean } = {}): number | null => {
  if (raw === null || raw === undefined || raw === '') {
    if (opts.required) throw new InputError(`${label} zorunludur`);
    return null;
  }
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n > AMOUNT_MAX) throw new InputError(`${label} geçersiz`);
  if (n < 0) throw new InputError(`${label} eksi olamaz`);
  return Math.round(n * 100) / 100;
};

const bool = (raw: unknown, label: string): boolean => {
  if (typeof raw !== 'boolean') throw new InputError(`${label} seçilmelidir`);
  return raw;
};

const oneOf = <T extends string>(raw: unknown, values: readonly T[], label: string): T => {
  if (typeof raw !== 'string' || !(values as readonly string[]).includes(raw)) {
    throw new InputError(`${label} seçilmelidir`);
  }
  return raw as T;
};

const parse = <T>(fn: () => T): ParseResult<T> => {
  try {
    return { ok: true, data: fn() };
  } catch (err) {
    if (err instanceof InputError) return { ok: false, error: err.message };
    throw err;
  }
};

/** Evet/Hayır sorusunun açıklaması: Evet ise zorunlu, Hayır ise boşaltılır. */
const conditionalText = (flag: boolean, raw: unknown, label: string, max = LONG_TEXT_MAX): string | null =>
  flag ? requiredText(raw, label, max) : null;

function parseSchedule(raw: unknown, method: PaymentMethod): PaymentScheduleRow[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) throw new InputError('Ödeme planı geçersiz');
  if (raw.length > PAYMENT_SCHEDULE_MAX_ROWS) {
    throw new InputError(`Ödeme planı en fazla ${PAYMENT_SCHEDULE_MAX_ROWS} satır olabilir`);
  }
  const rows = raw.map((r, i) => {
    if (!r || typeof r !== 'object') throw new InputError(`Ödeme planı ${i + 1}. satır geçersiz`);
    const row = r as Record<string, unknown>;
    const due = optionalDate(row.due_date, `Ödeme planı ${i + 1}. satır tarihi`);
    if (!due) throw new InputError(`Ödeme planı ${i + 1}. satırın tarihi zorunludur`);
    return {
      due_date: due,
      amount: amount(row.amount, `Ödeme planı ${i + 1}. satır tutarı`),
      description: text(row.description, `Ödeme planı ${i + 1}. satır açıklaması`),
    };
  });
  if (method === 'INSTALLMENTS' && rows.length === 0) {
    throw new InputError('Aşamalı ödemede en az bir ödeme tarihi girilmelidir');
  }
  return rows.sort((a, b) => a.due_date.localeCompare(b.due_date));
}

// ---------------------------------------------------------------------------
// Kapak + İletişim Formu
// ---------------------------------------------------------------------------

export function parseContractCoverInput(raw: unknown): ParseResult<ContractCoverInput> {
  return parse(() => {
    if (!raw || typeof raw !== 'object') throw new InputError('Geçersiz istek');
    const b = raw as Record<string, unknown>;

    if (typeof b.company_id !== 'string' || !UUID_RE.test(b.company_id)) {
      throw new InputError('Şirket seçilmelidir');
    }

    const contractType = oneOf(b.contract_type, CONTRACT_TYPES, 'Sözleşme türü');
    const paymentMethod = oneOf(b.payment_method, PAYMENT_METHODS, 'Ödeme şekli');
    const hasPrecondition = bool(b.has_precondition, 'Başlangıcın şarta bağlı olup olmadığı');
    const hasPenalty = bool(b.has_penalty, 'Gecikme tazminatı / cezai şart');
    const hasAdvance = bool(b.has_advance_payment, 'Avans ödemesi');
    const hasGuarantee = bool(b.has_guarantee_letter, 'Teminat mektubu');

    const startDate = optionalDate(b.start_date, 'Başlangıç tarihi');
    const endDate = optionalDate(b.end_date, 'Bitiş tarihi');
    if (startDate && endDate && endDate < startDate) {
      throw new InputError('Bitiş tarihi başlangıç tarihinden önce olamaz');
    }

    return {
      contract_no: requiredText(b.contract_no, 'Sözleşme no / adı', CONTRACT_NO_MAX),
      company_id: b.company_id,
      project_name: requiredText(b.project_name, 'Proje adı'),
      contract_amount: amount(b.contract_amount, 'Sözleşme bedeli', { required: true }) as number,
      contract_currency: oneOf(b.contract_currency ?? 'TRY', PAYMENT_CURRENCIES, 'Para birimi'),
      pricing_type: oneOf(b.pricing_type, PRICING_TYPES, 'Birim fiyat / götürü bedel'),
      is_template_contract: bool(b.is_template_contract, 'Tip sözleşme'),
      contract_type: contractType,
      contract_type_other: contractType === 'OTHER' ? requiredText(b.contract_type_other, 'Sözleşme türü açıklaması') : null,
      counterparty_name: requiredText(b.counterparty_name, 'Karşı taraf'),
      subject: requiredText(b.subject, 'Konu', LONG_TEXT_MAX),
      start_date: startDate,
      end_date: endDate,
      signing_date: optionalDate(b.signing_date, 'İmza (yürürlük) tarihi'),
      duration_text: text(b.duration_text, 'Sözleşme süresi'),
      has_precondition: hasPrecondition,
      precondition_detail: conditionalText(hasPrecondition, b.precondition_detail, 'Şartın ilgilisi ve konusu'),
      has_penalty: hasPenalty,
      penalty_rate: conditionalText(hasPenalty, b.penalty_rate, 'Gecikme tazminatı / cezai şart oranı', SHORT_TEXT_MAX),
      has_advance_payment: hasAdvance,
      advance_rate: conditionalText(hasAdvance, b.advance_rate, 'Avans oranı', SHORT_TEXT_MAX),
      has_guarantee_letter: hasGuarantee,
      guarantee_rate: hasGuarantee ? text(b.guarantee_rate, 'Teminat mektubu oranı') : null,
      guarantee_expiry_date: hasGuarantee ? optionalDate(b.guarantee_expiry_date, 'Teminat mektubu son günü') : null,
      payment_method: paymentMethod,
      payment_followup_person:
        paymentMethod === 'INSTALLMENTS' ? text(b.payment_followup_person, 'Aşamaların takip ilgilisi') : null,
      payment_schedule: parseSchedule(b.payment_schedule, paymentMethod),
      notes: text(b.notes, 'Açıklama', { max: LONG_TEXT_MAX }),
      contact_legal_name: requiredText(b.contact_legal_name, 'İletişim Formu: Unvan'),
      contact_project_info: text(b.contact_project_info, 'İletişim Formu: Proje bilgileri', { max: LONG_TEXT_MAX }),
      contact_kep_email: text(b.contact_kep_email, 'İletişim Formu: KEP / e-posta'),
      contact_tax_info: text(b.contact_tax_info, 'İletişim Formu: Vergi dairesi / no'),
      contact_project_liaison: text(b.contact_project_liaison, 'İletişim Formu: Proje irtibat yetkilisi', { max: LONG_TEXT_MAX }),
      contact_legal_liaison: text(b.contact_legal_liaison, 'İletişim Formu: Hukuk irtibat yetkilisi', { max: LONG_TEXT_MAX }),
      contact_invoice_liaison: text(b.contact_invoice_liaison, 'İletişim Formu: Fatura irtibat yetkilisi', { max: LONG_TEXT_MAX }),
      contact_technical_liaison: text(b.contact_technical_liaison, 'İletişim Formu: Teknik irtibat yetkilisi', { max: LONG_TEXT_MAX }),
    };
  });
}

// ---------------------------------------------------------------------------
// Damga vergisi (Muhasebe Müdürü adımı)
// ---------------------------------------------------------------------------

export function parseStampDutyInput(raw: unknown): ParseResult<StampDutyInput> {
  return parse(() => {
    if (!raw || typeof raw !== 'object') throw new InputError('Damga vergisi bilgileri zorunludur');
    const b = raw as Record<string, unknown>;
    const share = typeof b.stamp_duty_company_share_pct === 'number'
      ? b.stamp_duty_company_share_pct
      : Number(b.stamp_duty_company_share_pct);
    if (!Number.isFinite(share) || share < 0 || share > 100) {
      throw new InputError('Damga vergisi payı 0 ile 100 arasında olmalıdır');
    }
    return {
      stamp_duty_amount: amount(b.stamp_duty_amount, 'Damga vergisi tutarı', { required: true }) as number,
      stamp_duty_company_share_pct: Math.round(share * 100) / 100,
      stamp_duty_note: text(b.stamp_duty_note, 'Damga vergisi notu', { max: LONG_TEXT_MAX }),
    };
  });
}
