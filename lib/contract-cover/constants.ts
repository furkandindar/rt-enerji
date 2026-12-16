// Sözleşme Kapağı (CONTRACT_COVER, Jira REBV-46) — client + server ortak sabitler.
//
// Kağıt karşılıkları: "Sözleşme Özet Bilgi / İmza Formu" (kapak) + "Sözleşme İletişim
// Formu". Zincir (sql/feature_rebv46_contract_cover_2_steps.sql):
//   1 Sözleşme İlgilisi (talep eden) → 2 Muhasebe Müdürü (damga vergisi) →
//   3 Sözleşme İlgilisi (hazırlayan) → 4 Hukuk Müşaviri → 5 Genel Müdür (kaşe + imza) →
//   6 Yönetim Kurulu Başkanı (ıslak imzalı kapak taramasını yönetici asistanı yükler).
// Formu yalnız Hukuk Birimi açar; "Sözleşme No / Adı"nı hazırlayan girer (REBV-46 comment 10833).

export const CONTRACT_COVER_CODE = 'CONTRACT_COVER';

/** workflow_steps.form_section_key değerleri */
export const CONTRACT_SECTION = {
  REQUEST: 'request_info',
  STAMP_DUTY: 'contract_stamp_duty',
  PREPARER: 'contract_preparer',
  STAMP_SIGN: 'contract_stamp_sign',
} as const;

/** workflow_step_attachments.attachment_key değerleri (1. adım slotları) */
export const CONTRACT_ATTACHMENT_KEY = {
  CONTRACT: 'contract',
  ANNEX: 'contract_annex',
  COMPARISON: 'comparison',
  OLUR: 'olur',
} as const;
export type ContractAttachmentKey = (typeof CONTRACT_ATTACHMENT_KEY)[keyof typeof CONTRACT_ATTACHMENT_KEY];

/** Kaşe + GM imzası basılan slotlar (Mukayese / Olur kaşelenmez — Saadet, 10819 s.6) */
export const STAMPED_ATTACHMENT_KEYS: readonly ContractAttachmentKey[] = [
  CONTRACT_ATTACHMENT_KEY.CONTRACT,
  CONTRACT_ATTACHMENT_KEY.ANNEX,
];

/** Slotların formdaki sırası ve açıklaması */
export const CONTRACT_ATTACHMENT_SLOTS: ReadonlyArray<{
  key: ContractAttachmentKey;
  hint: string;
}> = [
  { key: CONTRACT_ATTACHMENT_KEY.CONTRACT, hint: 'İmzaya gidecek sözleşme metni (PDF). Her sayfasına kaşe ve Genel Müdür imzası basılır.' },
  { key: CONTRACT_ATTACHMENT_KEY.ANNEX, hint: 'Sözleşmenin ekleri (PDF). Her sayfasına kaşe ve Genel Müdür imzası basılır.' },
  { key: CONTRACT_ATTACHMENT_KEY.COMPARISON, hint: 'Önceden onaylanmış Mukayese Formu (opsiyonel). Kaşelenmez, arşivin sonuna eklenir.' },
  { key: CONTRACT_ATTACHMENT_KEY.OLUR, hint: 'Önceden onaylanmış Olur yazısı (opsiyonel). Kaşelenmez, arşivin sonuna eklenir.' },
];

// ---------------------------------------------------------------------------
// Seçenekler
// ---------------------------------------------------------------------------

export const PRICING_TYPES = ['UNIT_PRICE', 'LUMP_SUM'] as const;
export type PricingType = (typeof PRICING_TYPES)[number];
export const pricingTypeLabels: Record<PricingType, string> = {
  UNIT_PRICE: 'Birim Fiyatlı',
  LUMP_SUM: 'Götürü Bedel',
};

export const CONTRACT_TYPES = ['GOODS', 'SERVICE', 'RENTAL', 'OTHER'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];
export const contractTypeLabels: Record<ContractType, string> = {
  GOODS: 'Mal',
  SERVICE: 'Hizmet',
  RENTAL: 'Kira',
  OTHER: 'Diğer',
};

export const PAYMENT_METHODS = ['SINGLE', 'INSTALLMENTS'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const paymentMethodLabels: Record<PaymentMethod, string> = {
  SINGLE: 'Tek Seferde',
  INSTALLMENTS: 'Aşamalı',
};

/** Damga vergisi varsayılan paylaşımı (bizim pay %) — Saadet, 10819 s.2 */
export const DEFAULT_STAMP_DUTY_COMPANY_SHARE = 50;
/** Kapaktaki ilke notu */
export const STAMP_DUTY_PRINCIPLE =
  'Prensip olarak %50 paylaşılır; %100 ödeme RT/SPV tarafından yapılarak ilk ödemeden mahsup edilir.';

/** Aşamalı ödeme planı en fazla satır */
export const PAYMENT_SCHEDULE_MAX_ROWS = 60;

// ---------------------------------------------------------------------------
// İletişim Formu
// ---------------------------------------------------------------------------

/**
 * Sarı (sabit) alanlar — formda düzenlenmez, PDF'e olduğu gibi basılır
 * (Saadet, 10819 s.9; örnek: iletisim_formu.docx).
 */
export const CONTACT_FORM_FIXED = {
  address: 'Merkez: Kemerağzı Mah. Yaşar Sobutay Bulvarı No:70 Aksu / ANTALYA',
  phone: '0 (242) 352 12 06 – 0535 456 26 07',
  web: 'www.rtenerji.com',
} as const;

/** Düzenlenebilir irtibat alanlarının varsayılanları (örnek formdaki değerler). */
export const CONTACT_FORM_DEFAULTS = {
  contact_legal_liaison: 'GÜLİZ KAYA / Hukuk Müşaviri / guliz.kaya@rtenerji.com\nhukuk@rtenerji.com',
  contact_invoice_liaison: 'SEVDA ÇAL / Muhasebe Müdürü / sevda.cal@rtenerji.com\nfatura@rtenerji.com',
  contact_technical_liaison:
    'SAMET BATTAL / samet.battal@rtenerji.com\nprojeler@rtenerji.com; insaat@rtenerji.com; isletme@rtenerji.com',
  contact_project_liaison: '\nprojeler@rtenerji.com; insaat@rtenerji.com',
} as const;

/** İletişim Formu satırları (form + PDF aynı sırayı kullanır). */
export const CONTACT_FORM_ROWS = [
  { key: 'contact_legal_name', label: 'Unvan' },
  { key: 'contact_project_info', label: 'Proje Bilgileri' },
  { key: 'fixed_address', label: 'Şirket ve Resmi Yazışma Adresi' },
  { key: 'fixed_phone', label: 'Telefon' },
  { key: 'contact_kep_email', label: 'KEP / E-Mail' },
  { key: 'fixed_web', label: 'WEB Adres' },
  { key: 'contact_tax_info', label: 'Vergi Dairesi / Vergi No' },
  { key: 'contact_project_liaison', label: 'Proje İrtibat Yetkilisi' },
  { key: 'contact_legal_liaison', label: 'Sözleşme / Hukuk İşlemleri İrtibat Yetkilisi' },
  { key: 'contact_invoice_liaison', label: 'Fatura İşlemleri İrtibat Yetkilisi' },
  { key: 'contact_technical_liaison', label: 'Teknik İşlemler İrtibat Yetkilisi' },
] as const;

/** Kapaktaki asistan bildirim kutusu (yanlarına işlem tarihi yazılır). */
export const ASSISTANT_NOTICE_ITEMS = [
  'TARAMA',
  'TAKVİM KAYITLARI',
  'İLGİLİLERİNE BİLDİRİM',
  'DV BİLDİRİM',
  'SÖZLEŞME ASLI TESLİMİ',
] as const;

export const ASSISTANT_NOTICE_TEXT =
  'Tarama, takvim kayıtları ve ilgililerine bildirim asistan tarafından yapılır. İmza süreci tamamlanan ' +
  'sözleşme taranarak arşive yüklenir; taraması Hukuk Müşavirine gönderilir. Sözleşme aslı Hukuk ' +
  'Müşavirine teslim edilir. Yan kutu başlıklarının yanına işlem tarihi yazılır.';

/** Kapaktaki ONAY kutusu (sistem dışı ıslak imza) */
export const CONTRACT_FINAL_APPROVER = {
  name: 'Ramazan TAŞ',
  title: 'Yönetim Kurulu Başkanı',
} as const;
