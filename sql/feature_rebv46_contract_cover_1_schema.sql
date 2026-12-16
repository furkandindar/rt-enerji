-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 1/3: süreç tanımı + kaşe↔şirket bağı + detay tablosu
-- ============================================================================
--
-- Kağıt formlar: "Sözleşme Özet Bilgi / İmza Formu" (kapak, xlsx) + "Sözleşme
-- İletişim Formu" (docx). Saadet Hanım'ın cevapları: Jira REBV-46 comment 10819
-- (2026-12-08). Özet:
--   - Herkes başlatır (kısıtsız). Formu sözleşmenin ilgilisi (talep eden) hazırlar
--     ve "hazırlayan" onayını da o verir (zincirde 3. adım, REQUESTER).
--   - Damga vergisi varsayılan %50/%50; Muhasebe Müdürü (M100, Sevda Çal) kendi
--     adımında tutarı ve paylaşımı düzenler ("M100 BİLDİRİM" = bu adım).
--   - Kaşe kapaktaki şirkete göre otomatik → stamps.company_id.
--   - Sözleşme + TÜM eklerin her sayfasına kaşe + Genel Müdür imzası; Mukayese /
--     Olur kaşelenmez (ekler workflow_step_attachments.attachment_key ile ayrılır).
--   - İletişim Formu'nda adres / telefon / web sabit (kodda), diğerleri düzenlenir.
--   - YKB ıslak imzalı kapağı yönetici asistanı yükler (ykb_signed_pdf, COMPLETION).
--   - Sözleşme numarası otomatik — kuralı bekleniyor; contract_no şimdilik boş kalır.
--
-- Adımlar ayrı dosyada (pozisyonlar dev/prod farklı): feature_rebv46_contract_cover_2_steps.sql
-- Ek dosya slotları: feature_rebv46_contract_cover_3_attachments.sql
--
-- Süreç is_active = false eklenir: kod deploy'una kadar menüde görünmez.
-- Sıra: bu dosya → 2 → 3. Önce DEV, sonra PROD.
-- DEV : 2026-12-10 uygulandı (agent, MCP).
-- PROD: 2026-12-16 uygulandı (agent, MCP; süreç kod deploy'undan sonra açıldı).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1) Süreç tanımı (kısıtsız, kapalı başlar)
-- ----------------------------------------------------------------------------
INSERT INTO public.workflow_definitions (code, name, description, is_active, is_restricted)
VALUES (
  'CONTRACT_COVER',
  'Sözleşme Kapağı',
  'Sözleşme özet bilgi / imza formu ve İletişim Formu: damga vergisi, hukuk incelemesi, '
  'Genel Müdür kaşe + imzası, Yönetim Kurulu Başkanı ıslak imzalı kapak taraması.',
  false,
  false
)
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2) Kaşe ↔ şirket bağı (kapakta seçilen şirketin kaşesi otomatik gelir)
-- ----------------------------------------------------------------------------
ALTER TABLE public.stamps
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS stamps_company_id_key
  ON public.stamps(company_id) WHERE company_id IS NOT NULL;

COMMENT ON COLUMN public.stamps.company_id IS
  'Kaşenin ait olduğu şirket (Sözleşme Kapağı kaşeyi şirketten çözer). Şirket başına tek kaşe.';

-- İsimle eşleşenler (dev 19/19; prod'da 2026-12-15'te Korkmazlar şirketinin adı ticari
-- unvanına çevrildi → o kaşe aşağıda koduyla bağlanır)
UPDATE public.stamps s
SET company_id = c.id, updated_at = now()
FROM public.companies c
WHERE c.name = s.name
  AND s.company_id IS NULL;

UPDATE public.stamps s
SET company_id = c.id, updated_at = now()
FROM public.companies c
WHERE c.code = 'KORKMAZLAR_ENERJI'
  AND s.name = 'Korkmazlar Enerji'
  AND s.company_id IS NULL;

-- Bağlanmayan aktif kaşe kalırsa dur: o şirketle sözleşme kapağı açılamaz
DO $$
DECLARE v_unlinked text;
BEGIN
  SELECT string_agg(name, ', ') INTO v_unlinked
  FROM public.stamps WHERE is_active AND company_id IS NULL;
  IF v_unlinked IS NOT NULL THEN
    RAISE EXCEPTION 'Şirkete bağlanamayan kaşe(ler): %', v_unlinked;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3) Ek dosya slotu anahtarı (etiket değişse de kod slotu tanır)
-- ----------------------------------------------------------------------------
ALTER TABLE public.workflow_step_attachments
  ADD COLUMN IF NOT EXISTS attachment_key text;

CREATE UNIQUE INDEX IF NOT EXISTS workflow_step_attachments_step_key_key
  ON public.workflow_step_attachments(workflow_step_id, attachment_key)
  WHERE attachment_key IS NOT NULL;

COMMENT ON COLUMN public.workflow_step_attachments.attachment_key IS
  'Kodun slotu tanıdığı sabit anahtar (ör. Sözleşme Kapağı: contract / contract_annex / '
  'comparison / olur). Boşsa slot yalnız etiketiyle yaşar.';

-- ----------------------------------------------------------------------------
-- 4) Detay tablosu — contract_cover_requests (kapak + İletişim Formu)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contract_cover_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.requests(id) ON DELETE CASCADE,

  -- Başlık
  company_id            uuid NOT NULL REFERENCES public.companies(id),  -- Sözleşmeyi imzalayan grup şirketi (kaşe buradan)
  contract_no           text,                                           -- Sözleşme formu numarası (otomatik; kural bekleniyor)
  project_name          text NOT NULL,                                  -- PROJE ADI
  contract_amount       numeric(16,2),                                  -- SÖZLEŞME BEDELİ
  contract_currency     public.payment_currency NOT NULL DEFAULT 'TRY',
  pricing_type          text NOT NULL,                                  -- BİRİM FİYATLI / GÖTÜRÜ BEDEL
  is_template_contract  boolean NOT NULL DEFAULT false,                 -- TİP SÖZLEŞME: EVET/HAYIR
  contract_type         text NOT NULL,                                  -- MAL / HİZMET / KİRA / DİĞER
  contract_type_other   text,                                           -- DİĞER ise açıklama

  -- 1-5
  counterparty_name     text NOT NULL,   -- TARAFLAR (karşı taraf; bizim taraf = company_id)
  subject               text NOT NULL,   -- KONU
  start_date            date,            -- BAŞLANGIÇ
  end_date              date,            -- BİTİŞ
  signing_date          date,            -- SÖZLEŞME İMZA (YÜRÜRLÜK) TARİHİ
  duration_text         text,            -- SÖZLEŞME SÜRESİ (serbest metin: "12 ay")

  -- 6 Başlangıcı şarta bağlı mı?
  has_precondition      boolean NOT NULL DEFAULT false,
  precondition_detail   text,            -- EVET ise ilgilisi ve konusu

  -- 7 Gecikme tazminatı / cezai şart
  has_penalty           boolean NOT NULL DEFAULT false,
  penalty_rate          text,            -- oranı (serbest metin: "%0,1 / gün")

  -- 8 Avans / teminat mektubu
  has_advance_payment   boolean NOT NULL DEFAULT false,
  advance_rate          text,
  has_guarantee_letter  boolean NOT NULL DEFAULT false,
  guarantee_rate        text,
  guarantee_expiry_date date,            -- TM son günü (takvim)

  -- 9 Ödeme şekli ve düzeni
  payment_method          text NOT NULL,                 -- TEK SEFERDE / AŞAMALI
  payment_followup_person text,                          -- aşamaların takip ilgilisi
  payment_schedule        jsonb NOT NULL DEFAULT '[]',   -- [{due_date, amount, description}] (takvim)

  -- 10 Damga vergisi (Muhasebe Müdürü adımında yazılır — route + service role)
  stamp_duty_amount                 numeric(16,2),
  stamp_duty_company_share_pct      numeric(5,2) NOT NULL DEFAULT 50,  -- bizim payımız; karşı taraf = 100 - bu
  stamp_duty_note                   text,
  stamp_duty_entered_by_employee_id uuid REFERENCES public.employees(id),
  stamp_duty_entered_at             timestamptz,

  notes text,                            -- 11 / açıklama

  -- Sözleşme İletişim Formu (sarı alanlar — adres/telefon/web — kodda sabit)
  contact_legal_name        text NOT NULL,  -- Unvan
  contact_project_info      text,           -- Proje Bilgileri (çok satır)
  contact_kep_email         text,           -- KEP / E-Mail
  contact_tax_info          text,           -- Vergi Dairesi / Vergi No
  contact_project_liaison   text,           -- Proje İrtibat Yetkilisi (çok satır)
  contact_legal_liaison     text,           -- Sözleşme / Hukuk İşlemleri İrtibat Yetkilisi
  contact_invoice_liaison   text,           -- Fatura İşlemleri İrtibat Yetkilisi
  contact_technical_liaison text,           -- Teknik İşlemler İrtibat Yetkilisi

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT contract_cover_pricing_type_check   CHECK (pricing_type IN ('UNIT_PRICE', 'LUMP_SUM')),
  CONSTRAINT contract_cover_contract_type_check  CHECK (contract_type IN ('GOODS', 'SERVICE', 'RENTAL', 'OTHER')),
  CONSTRAINT contract_cover_payment_method_check CHECK (payment_method IN ('SINGLE', 'INSTALLMENTS')),
  CONSTRAINT contract_cover_amount_non_negative  CHECK (coalesce(contract_amount, 0) >= 0),
  CONSTRAINT contract_cover_dates_order          CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date),
  CONSTRAINT contract_cover_schedule_is_array    CHECK (jsonb_typeof(payment_schedule) = 'array'),
  CONSTRAINT contract_cover_stamp_duty_non_negative CHECK (coalesce(stamp_duty_amount, 0) >= 0),
  CONSTRAINT contract_cover_stamp_duty_share_range  CHECK (stamp_duty_company_share_pct BETWEEN 0 AND 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS contract_cover_requests_contract_no_key
  ON public.contract_cover_requests(contract_no) WHERE contract_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS contract_cover_requests_company_id_idx
  ON public.contract_cover_requests(company_id);

COMMENT ON TABLE public.contract_cover_requests IS
  'Sözleşme Kapağı (CONTRACT_COVER) — kapak + İletişim Formu alanları. Görünürlük requests '
  'RLS''inden; @bahsedilen kişi içerik görmez (detay politikası açık liste).';

-- ----------------------------------------------------------------------------
-- 5) RLS
-- ----------------------------------------------------------------------------
-- Okuma: talep sahibi / onaycı (vekil dahil) / requests.view_all / Müdür kapsamı
--        (approval_letter_requests ile aynı açık liste — @bahsedilen içerik görmez).
-- Ekleme: yalnız talep sahibi. Güncelleme: talep sahibi, Taslak/Revize'de.
-- Damga vergisi + numara alanlarını oturum yazamaz (kolon düzeyi yetki): onay ucu
-- service role ile yazar.
ALTER TABLE public.contract_cover_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contract_cover_requests_select ON public.contract_cover_requests;
CREATE POLICY contract_cover_requests_select ON public.contract_cover_requests
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.requests r
    WHERE r.id = contract_cover_requests.request_id
      AND (
        r.requester_employee_id = (SELECT private.get_current_employee_id())
        OR r.id IN (SELECT private.rls_approver_request_ids())
        OR (SELECT private.has_permission('requests.view_all'))
        OR r.id IN (SELECT private.rls_unit_manager_request_ids())
      )
  ));

DROP POLICY IF EXISTS contract_cover_requests_insert ON public.contract_cover_requests;
CREATE POLICY contract_cover_requests_insert ON public.contract_cover_requests
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.requests r
    WHERE r.id = contract_cover_requests.request_id
      AND r.requester_employee_id = (SELECT private.get_current_employee_id())
  ));

DROP POLICY IF EXISTS contract_cover_requests_update ON public.contract_cover_requests;
CREATE POLICY contract_cover_requests_update ON public.contract_cover_requests
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.requests r
    WHERE r.id = contract_cover_requests.request_id
      AND r.requester_employee_id = (SELECT private.get_current_employee_id())
      AND r.status IN ('DRAFT', 'REVISION_REQUESTED')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.requests r
    WHERE r.id = contract_cover_requests.request_id
      AND r.requester_employee_id = (SELECT private.get_current_employee_id())
      AND r.status IN ('DRAFT', 'REVISION_REQUESTED')
  ));

-- Yetkiler: anon hiçbir şey; istemci okur, kendi alanlarını ekler/günceller, silmez.
REVOKE ALL ON public.contract_cover_requests FROM anon, authenticated;
GRANT SELECT ON public.contract_cover_requests TO authenticated;
GRANT INSERT (
  request_id, company_id, project_name, contract_amount, contract_currency, pricing_type,
  is_template_contract, contract_type, contract_type_other, counterparty_name, subject,
  start_date, end_date, signing_date, duration_text, has_precondition, precondition_detail,
  has_penalty, penalty_rate, has_advance_payment, advance_rate, has_guarantee_letter,
  guarantee_rate, guarantee_expiry_date, payment_method, payment_followup_person,
  payment_schedule, notes, contact_legal_name, contact_project_info, contact_kep_email,
  contact_tax_info, contact_project_liaison, contact_legal_liaison, contact_invoice_liaison,
  contact_technical_liaison
) ON public.contract_cover_requests TO authenticated;
GRANT UPDATE (
  company_id, project_name, contract_amount, contract_currency, pricing_type,
  is_template_contract, contract_type, contract_type_other, counterparty_name, subject,
  start_date, end_date, signing_date, duration_text, has_precondition, precondition_detail,
  has_penalty, penalty_rate, has_advance_payment, advance_rate, has_guarantee_letter,
  guarantee_rate, guarantee_expiry_date, payment_method, payment_followup_person,
  payment_schedule, notes, contact_legal_name, contact_project_info, contact_kep_email,
  contact_tax_info, contact_project_liaison, contact_legal_liaison, contact_invoice_liaison,
  contact_technical_liaison, updated_at
) ON public.contract_cover_requests TO authenticated;
GRANT ALL ON public.contract_cover_requests TO service_role;

COMMIT;

-- ----------------------------------------------------------------------------
-- Doğrulama (salt okuma)
-- ----------------------------------------------------------------------------
-- SELECT code, name, is_active, is_restricted FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER';
-- SELECT count(*) FILTER (WHERE company_id IS NULL) AS kasesiz, count(*) FROM public.stamps;  -- 0 / 19
-- SELECT policyname, cmd FROM pg_policies WHERE tablename = 'contract_cover_requests' ORDER BY 2;  -- 3 satır
-- SELECT has_table_privilege('anon', 'public.contract_cover_requests', 'SELECT');                    -- false
-- SELECT has_column_privilege('authenticated', 'public.contract_cover_requests', 'stamp_duty_amount', 'UPDATE'); -- false
-- SELECT has_column_privilege('authenticated', 'public.contract_cover_requests', 'contract_no', 'INSERT');       -- false

-- ----------------------------------------------------------------------------
-- Geri alma (gerekirse)
-- ----------------------------------------------------------------------------
-- BEGIN;
-- DROP TABLE IF EXISTS public.contract_cover_requests;
-- DROP INDEX IF EXISTS public.workflow_step_attachments_step_key_key;
-- ALTER TABLE public.workflow_step_attachments DROP COLUMN IF EXISTS attachment_key;
-- DROP INDEX IF EXISTS public.stamps_company_id_key;
-- ALTER TABLE public.stamps DROP COLUMN IF EXISTS company_id;
-- DELETE FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER';  -- adımlar CASCADE değilse önce 2/3 geri alınır
-- COMMIT;

-- ----------------------------------------------------------------------------
-- Açma (ŞİMDİ ÇALIŞTIRMA) — DEV: testte; PROD: kod deploy edildikten sonra
-- ----------------------------------------------------------------------------
-- UPDATE public.workflow_definitions SET is_active = true, updated_at = now() WHERE code = 'CONTRACT_COVER';
