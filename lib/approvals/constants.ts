import type { ChecklistItem, ChecklistStatus } from "./types";

// Onboarding checklist section tanımları.
// Madde adları ve "Açıklama" kuralları kâğıt formla birebir: İşe Giriş İşlemleri
// Takip Formu REV7 (03.07.2026, REBV-44). PDF şablonu da adları buradan okur.
export const onboardingSectionConfig: Record<string, { title: string; items: ChecklistItem[] }> = {
  section_2: {
    title: "IT İşlemleri",
    items: [
      { key: "mail_setup", label: "Mail Adresinin Açılması" },
      { key: "mail_groups", label: "Ekleneceği Mail/Sharepoint/Bulut Grupları" },
    ],
  },
  section_3: {
    title: "İK İşlemleri",
    items: [
      { key: "exit_reason_check", label: "İşten Çıkış Sebebi Kontrolü (Daha Önce Çalışanlar İçin)" },
      { key: "sgk_verification", label: "Referans ve CV'de Yazan Şirketlerin SGK Hizmet Dökümü İle Kontrolü" },
      { key: "pdks_card", label: "PDKS Kayıtları / Kart Tanımı" },
      { key: "stationery_request", label: "Kırtasiye Taleplerinin Yapılması" },
      { key: "desk_cabinet", label: "Masa / Dolap Tanımı", notesPlaceholder: "Masa / dolap no..." },
      { key: "phone_setup", label: "Sabit Telefon Temini ve Tanımı", notesPlaceholder: "Telefon no..." },
      { key: "hiring_announcement", label: "İşe Alım Duyurusu" },
      { key: "hospital_notification", label: "Anlaşmalı Hastaneye Yeni Personel Bildirimi" },
      { key: "hospital_rights_notification", label: "Personele, Hastaneye İlişkin Haklarının Bildirimi" },
      { key: "contact_info", label: "Adres Bilgileri, Şahsi E-posta ve Mobil Numarası Bilgi Temini" },
      { key: "org_chart", label: "Organizasyon Şemasına Eklenmesi ve Yayımı" },
      { key: "sgk_iskur_notification", label: "SGK, İşkur ve Emniyet Bildirimlerinin Yapılması" },
      { key: "safety_instructions", label: "İş Kazası Talimatı ve İş Sağlığı Güvenliği Talimatının İmzalatılması" },
      {
        key: "entry_registration",
        label: "İşe Giriş İşlemleri ve Sicil Numarasının Yapılması",
        hint: "Ramazan Taş imzası olmadan işe giriş yapılamaz.",
      },
      { key: "documents_upload", label: "İşe Giriş Evraklarının Bulut'a Yüklenmesi (İK/Belgeler)" },
    ],
  },
  section_4: {
    title: "Sözleşme İşlemleri",
    items: [
      {
        key: "contract_signature",
        label: "İş Sözleşmesi, Ekleri ve Zimmet Tutanağının (Ekte Olmalı) İmzalatılması",
        hint: "Teslimden önce form imzalanmalı. İş sözleşmesi imzalanmadan işe giriş yapılamaz.",
      },
      {
        key: "s4_guidelines_delivery",
        label: "Yönergelerin Basılı ve Elektronik Olarak Teslimi (İdari, Mali İşler ve Tüm Diğer Yönergeler)",
        hint: "Yönergeler özel e-posta adresine gönderilmeli ve yazılı olarak teyit alınmalı.",
      },
    ],
  },
  section_5: {
    title: "IT İşlemleri",
    items: [
      {
        key: "computer_setup",
        label: "Bilgisayar Temini",
        hint: "Zimmet formu imzalatıldıktan sonra bilgisayar gönderilmelidir.",
      },
    ],
  },
  // section_5'ten ayrıldı: QNAP maddesi ayrı bir adımda (Bilgi İşlem Personeli) doldurulur.
  section_5b: {
    title: "IT İşlemleri",
    items: [
      { key: "qnap_o365_ip", label: "QNAP Kaydı, O365 Arşiv ve IP Telefon Kaydı" },
    ],
  },
  section_6: {
    title: "Diğer",
    items: [
      {
        key: "smoking_info",
        label: "Sigara Kullanımı",
        hint: "Sigara kullanımı olmamalı. Var ise Bekir Korkmaz'a bildirilmeli.",
      },
      { key: "evaluation_calendar", label: "2/6/12. Aylarda Değerlendirme Form Tarihlerinin Takvime Kaydedilmesi" },
    ],
  },
};

/**
 * Kâğıt formun üst bilgisi (REBV-44): PDF başlığı, revizyon ve formun başındaki
 * Genel Koordinatör talimatı. Onay ekranında da gösterilir.
 */
export interface TrackingFormMeta {
  title: string;
  revision: string;
  intro: string[];
  introSignedBy: string;
}

export const ONBOARDING_FORM_META: TrackingFormMeta = {
  title: "İŞE GİRİŞ İŞLEMLERİ TAKİP FORMU",
  revision: "REV7 - 03.07.2026",
  intro: [
    "Aşağıda bilgileri yazılı personelin giriş işlemleri için ilgililerince yapılacak işlemler aşağıdaki gibidir.",
    "Formun takibi İnsan Kaynakları Müdürü'nün sorumluluğundadır.",
    "Formun 5 iş günü içinde tamamlanması için kendisine en hızlı şekilde destek olunmasını önemle rica ederim.",
  ],
  introSignedBy: "BEKİR KORKMAZ",
};

export const SEPARATION_FORM_META: TrackingFormMeta = {
  title: "İŞTEN ÇIKIŞ İŞLEMLERİ TAKİP FORMU",
  revision: "REV9 - 03.07.2026",
  intro: [
    "Aşağıda bilgileri yazılı personelin çıkış işlemleri için ilgililerince yapılacaklar aşağıdaki gibidir.",
    "Form tamamlanmadan ÇIKIŞ YAPILAMAZ.",
    "Formun takibi İnsan Kaynakları Müdürü'nün sorumluluğundadır.",
    "Formun 2 iş günü içinde tamamlanması için kendisine en hızlı şekilde destek olunmasını önemle rica ederim.",
  ],
  introSignedBy: "BEKİR KORKMAZ",
};

/** Bölüm config'indeki maddeleri anahtarla erişilebilir hale getirir (PDF satırları adı buradan okur). */
export function checklistItemsByKey(
  config: Record<string, { title: string; items: ChecklistItem[] }>
): Record<string, ChecklistItem> {
  const byKey: Record<string, ChecklistItem> = {};
  for (const section of Object.values(config)) {
    for (const item of section.items) byKey[item.key] = item;
  }
  return byKey;
}

export const checklistStatusLabels: Record<ChecklistStatus, string> = {
  DONE: "Yapıldı",
  NOT_DONE: "Yapılmadı",
  NA: "Uygulanmaz",
};

export const leaveTypeLabels: Record<string, string> = {
  ANNUAL_LEAVE: "Yıllık İzin",
  SHORT_LEAVE: "Kısa Süreli İzin",
  REMOTE_WORK: "Uzaktan Çalışma",
};

export const overtimeTypeLabels: Record<string, string> = {
  EMERGENCY: "Olağan Dışı Durumlar",
  STAFF_SHORTAGE: "Olağan Durumlar",
};

export const financeExpenseAreaLabels: Record<string, string> = {
  ANA_SAHA: "Ana Saha",
  ELEKTRIKSEL_KAPASITE_ARTISI: "Elektriksel Kapasite Artışı",
  YEKA_1: "YEKA 1",
  YEKA_2: "YEKA 2",
};

export const financeFundingSourceLabels: Record<string, string> = {
  KREDI: "Kredi",
  OZ_KAYNAK: "Öz Kaynak",
  NAKIT_FAZLASI: "Nakit Fazlası",
  DIGER: "Diğer",
};

// Finans kapağının financeExpenseAreaLabels'ı ile aynı adlar (DB kodları farklı)
export const accountingCapacityTypeLabels: Record<string, string> = {
  ANASAHA: "Ana Saha",
  KAPASITE: "Elektriksel Kapasite Artışı",
  YEKA_1: "YEKA 1",
  YEKA_2: "YEKA 2",
};

export const accountingCapacityTypeShortLabels: Record<string, string> = {
  ANASAHA: "A",
  KAPASITE: "K",
  YEKA_1: "YEKA 1",
  YEKA_2: "YEKA 2",
};

export const overtimeReasonLabels: Record<string, string> = {
  SHIFT_OUTSIDE: "Vardiya Dışı",
  NON_CONTINUOUS: "Sürekli Olmayan",
  EMERGENCY_CASE: "Acil Durumlar",
  SUDDEN_DEVELOPMENT: "Ani Gelişen",
  ON_REQUEST: "Talep Üzerine",
  STAFF_SHORTAGE: "Personel Eksikliği",
  REPORTING: "Raporlama",
  ENERGY_PRODUCTION: "7/24 Enerji Üretimi",
};

export const approvalStatusLabels: Record<string, string> = {
  PENDING: "Bekliyor",
  APPROVED: "Onayladı",
  REJECTED: "Reddetti",
  REVISION_REQUESTED: "Revize İstedi",
};

export const approvalStatusColors: Record<string, string> = {
  PENDING: "bg-yellow-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  REVISION_REQUESTED: "bg-orange-500",
};

export const requestStatusLabels: Record<string, string> = {
  DRAFT: "Taslak",
  PENDING: "Beklemede",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  CANCELLED: "İptal Edildi",
  AWAITING_COMPLETION: "RT Onayı",
  COMPLETED: "Tamamlandı",
  REVISION_REQUESTED: "Revize İstendi",
};

// AWAITING_COMPLETION süreçten sürece farklı anlama gelir: ykb_signed_pdf'li
// süreçlerde RT'nin (YKB) ıslak imzası beklenir → "RT Onayı" doğru. Travel'da
// completion'ı göreve giden kişi doldurur, RT dahil değil → farklı etiket.
const workflowStatusLabelOverrides: Record<string, Record<string, string>> = {
  TRAVEL_ASSIGNMENT: {
    AWAITING_COMPLETION: "Görev Dönüşü Bekleniyor",
  },
};

export function getRequestStatusLabel(
  status: string | null | undefined,
  workflowCode?: string | null
): string {
  if (!status) return "";
  return (
    (workflowCode ? workflowStatusLabelOverrides[workflowCode]?.[status] : undefined) ??
    requestStatusLabels[status] ??
    status
  );
}

export const requestStatusColors: Record<string, string> = {
  DRAFT: "bg-gray-500",
  PENDING: "bg-yellow-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-400",
  AWAITING_COMPLETION: "bg-blue-500",
  COMPLETED: "bg-green-700",
  REVISION_REQUESTED: "bg-orange-500",
};

export const ONBOARDING_SECTION_KEYS = ['section_2', 'section_3', 'section_4', 'section_5', 'section_5b', 'section_6'] as const;

// Ayrılmış (alt) bölüm → ayrıldığı (üst) bölüm. Maddeler talebin onay zincirine göre
// iki yönde yer değiştirir (resolveChecklistSections / resolveSignerSectionKey):
//  - Alt bölümün adımı zincirde yoksa (adım eklenmeden önce açılmış talep) alt bölümün
//    maddeleri üst bölümde kalır: eski onaycı doldurur, PDF'te onun imzası basılır.
//  - Üst bölümün adımı zincirde yoksa (adım emekliye ayrıldı, workflow_steps.is_active
//    = false) üst bölümün maddeleri alt bölüme geçer.
// İşe Giriş: section_5 = Bilgisayar Temini (İdari İşler, 2026-12-17'de emekli — REBV-44),
// section_5b = QNAP (Bilgi İşlem). Yeni zincirde ikisini de Bilgi İşlem doldurur;
// İdari İşler adımı olan eski talepler eski düzende kapanır.
export const ONBOARDING_SPLIT_SECTIONS: Record<string, string> = { section_5b: 'section_5' };
// İşten Çıkış: section_6 = PC Kontrolü (İdari İşler, 2026-12-17'de emekli — REBV-44),
// section_6b = QNAP/O365/IP kaldırma (Bilgi İşlem). Kural yukarıdakiyle aynı.
export const SEPARATION_SPLIT_SECTIONS: Record<string, string> = { section_6b: 'section_6' };

type SectionConfig = Record<string, { title: string; items: ChecklistItem[] }>;

/** Onay zincirindeki (aktif cycle) adımların form_section_key kümesi. */
export function getChainSectionKeys(
  approvals: ReadonlyArray<{ workflow_step?: { form_section_key?: string | null } | null }> | null | undefined
): Set<string> {
  const keys = new Set<string>();
  for (const a of approvals ?? []) {
    if (a.workflow_step?.form_section_key) keys.add(a.workflow_step.form_section_key);
  }
  return keys;
}

/**
 * Bölüm config'ini bir talebin onay zincirine göre çözer (sıra korunur).
 * `chainSectionKeys`: talebin aktif cycle'ındaki adımların form_section_key'leri.
 *
 * Ayrılmış bölüm çiftlerinde (`splitSections`: alt → üst) maddeler zincirde adımı
 * olan bölüme toplanır: alt bölümün adımı yoksa alt bölümün maddeleri üst bölümün
 * sonuna eklenir; üst bölümün adımı yoksa ama alt bölümünki varsa üst bölümün
 * maddeleri alt bölümün başına eklenir (kâğıt formdaki sıra) ve üst bölüm düşer.
 */
export function resolveChecklistSections(
  config: SectionConfig,
  splitSections: Record<string, string>,
  chainSectionKeys: ReadonlySet<string>
): SectionConfig {
  const childrenOf = (key: string) =>
    Object.entries(splitSections).filter(([, parent]) => parent === key).map(([child]) => child);

  const resolved: SectionConfig = {};
  for (const [key, section] of Object.entries(config)) {
    const parent = splitSections[key];
    if (parent) {
      // Alt bölüm: adımı zincirde yoksa maddeleri üst bölümde kalır.
      if (!chainSectionKeys.has(key)) continue;
      // Üst bölümün adımı emekliyse (zincirde yok) onun maddeleri buraya geçer.
      const inherited = chainSectionKeys.has(parent) ? [] : config[parent]?.items ?? [];
      resolved[key] = inherited.length > 0 ? { ...section, items: [...inherited, ...section.items] } : section;
      continue;
    }

    const children = childrenOf(key);
    // Üst bölüm: kendi adımı yok ama alt bölümünki var → maddeleri alt bölüme geçti.
    if (children.length > 0 && !chainSectionKeys.has(key) && children.some((c) => chainSectionKeys.has(c))) {
      continue;
    }
    const mergedItems = children
      .filter((child) => !chainSectionKeys.has(child))
      .flatMap((child) => config[child]?.items ?? []);
    resolved[key] = mergedItems.length > 0
      ? { ...section, items: [...section.items, ...mergedItems] }
      : section;
  }
  return resolved;
}

/**
 * PDF satırının imzasını basacak bölüm (resolveChecklistSections ile aynı kural):
 * alt bölümün adımı zincirde yoksa üst bölüm; üst bölümün adımı zincirde yok ama
 * alt bölümünki varsa alt bölüm imzalar.
 */
export function resolveSignerSectionKey(
  sectionKey: string,
  splitSections: Record<string, string>,
  chainSectionKeys: ReadonlySet<string>
): string {
  const parent = splitSections[sectionKey];
  if (parent) return chainSectionKeys.has(sectionKey) ? sectionKey : parent;
  if (!chainSectionKeys.has(sectionKey)) {
    const presentChild = Object.entries(splitSections).find(
      ([child, p]) => p === sectionKey && chainSectionKeys.has(child)
    )?.[0];
    if (presentChild) return presentChild;
  }
  return sectionKey;
}

// Separation checklist section tanımları.
// Madde adları ve "Açıklama" kuralları kâğıt formla birebir: İşten Çıkış İşlemleri
// Takip Formu REV9 (03.07.2026, REBV-44). PDF şablonu da adları buradan okur.
// Formda tek satır olan "Personel Avans Kontrolü" (Muhasebe / İK) ve "Zimmetli
// Eşyaların Teslim Alınması" (Hukuk / İK) burada sorumlu başına ayrı maddedir.
const SEPARATION_TRANSFER_HINT = "Ankara'dan Antalya'daki asistana gönderilmeli.";

export const separationSectionConfig: Record<string, { title: string; items: ChecklistItem[] }> = {
  section_2: {
    title: "Bilgi İşlem İşlemleri",
    items: [
      { key: "email_closure", label: "E-posta Hesaplarının Kapatılması / Yönlendirilmesi" },
      { key: "it_access_revocation", label: "Bilgi İşlem Hesaplarının ve Erişimlerin İptali" },
    ],
  },
  section_3: {
    title: "İK İşlemleri",
    items: [
      {
        key: "exit_documents",
        label: "İşten Çıkış Evraklarının Hazırlanması",
        hint: "Form tamamlanmadan işten çıkış yapılamaz.",
      },
      { key: "personnel_list_removal", label: "Personel Listesine Çıkış Kaydının Yapılması" },
      { key: "payroll_processing", label: "Bordro ile İlgili İşlemlerin Yapılması" },
      { key: "advance_check", label: "Personel Avans Kontrolü" },
      { key: "equipment_return", label: "Zimmetli Eşyaların Teslim Alınması / Tutanak", hint: SEPARATION_TRANSFER_HINT },
      { key: "uniform_return", label: "Zimmetli Kıyafetlerin Teslimi / Tutanak" },
      { key: "hospital_removal", label: "Anlaşmalı Hastane Kayıtlarından Silinmesi İçin Bildirim Yapılması" },
      { key: "access_card_return", label: "Ana Bina ve Ofis Giriş Kartı Teslimi", hint: SEPARATION_TRANSFER_HINT },
      { key: "security_notification", label: "Çalıştığı Lokasyon Güvenliğe Bilgi Verilmesi" },
      { key: "org_chart_removal", label: "Organizasyon Şemasından Çıkartılması" },
      { key: "sgk_notification", label: "SGK ve Emniyet Bildirimlerinin Yapılması" },
    ],
  },
  section_4: {
    title: "Hukuki İşlemler",
    items: [
      { key: "poa_uyap_revocation", label: "Vekaletname, Yetki Belgesi ve UYAP Kaydı Kontrolü / Azli" },
      { key: "mersis_revocation", label: "Mersis Kayıtları Kontrolü / İptali" },
      { key: "legal_equipment_return", label: "Zimmetli Eşyaların Teslim Alınması / Tutanak", hint: SEPARATION_TRANSFER_HINT },
    ],
  },
  section_5: {
    title: "Muhasebe İşlemleri",
    items: [
      { key: "expense_form_submission", label: "Personel Harcama Formunun Personel Tarafından Eksiksiz Olarak Teslimi" },
      { key: "expense_form_review", label: "Personel Harcama Formu Muhasebe Kontrolü" },
      { key: "accounting_advance_check", label: "Personel Avans Kontrolü" },
      { key: "bank_institution_access_revocation", label: "Banka ve Kurum Kayıtları Kontrolü / Erişimin Kapatılması (TEİAŞ, EPİAŞ vb.)" },
    ],
  },
  section_6: {
    title: "IT / İdari İşlemler",
    items: [
      { key: "pc_check", label: "PC Kontrolü (İhtiyaç Halinde Profesyonel Kontrol)" },
    ],
  },
  // section_6'dan ayrıldı: QNAP maddesi ayrı bir adımda (Bilgi İşlem Personeli) doldurulur.
  section_6b: {
    title: "IT / İdari İşlemler",
    items: [
      { key: "qnap_o365_ip_removal", label: "Bilg/QNAP Arşiv ve Sıfırlama, O365 Arşiv, IP Telefon Kaydı Kaldırılması" },
    ],
  },
  section_7: {
    title: "Belge Tarama",
    items: [
      { key: "documents_scan", label: "Tüm Belgelerin Taranması" },
    ],
  },
  section_8: {
    title: "Takvim İşlemleri",
    items: [
      { key: "evaluation_calendar_removal", label: "2/6/12. Aylar Değerlendirme Formlarının Takvimden Silinmesi" },
    ],
  },
};

export const SEPARATION_SECTION_KEYS = ['section_2', 'section_3', 'section_4', 'section_5', 'section_6', 'section_6b', 'section_7', 'section_8'] as const;

