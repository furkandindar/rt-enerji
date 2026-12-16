-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 4: kaşeli belgeler + imzalı kapak taraması (Faz 2)
-- ============================================================================
--
-- Genel Müdür adımında (contract_stamp_sign) sözleşme + eklerin her sayfasına ve
-- İletişim Formu'na şirket kaşesi + GM imzası basılır; kaşeli kopyalar
-- request-documents bucket'ına yazılır, listesi stamped_documents'ta tutulur:
--   [{ kind: 'contact_form' | 'contract' | 'contract_annex', attachment_id, file_name, path, pages }]
-- Orijinal ekler workflow-attachments'ta olduğu gibi kalır (Mukayese / Olur dahil).
-- Süreç tamamlanınca asistanın yüklediği YKB imzalı kapak taraması signed_cover_path'e
-- alınır, requests.pdf_path birleşik arşive (tarama + kaşeli belgeler + Mukayese + Olur) döner.
--
-- Kolonları yalnız sunucu (service role) yazar: authenticated'a INSERT/UPDATE yetkisi
-- kolon düzeyinde verildiği için yeni kolonlar oturuma kapalıdır; SELECT tablo düzeyinde.
--
-- DEV : 2026-12-10 uygulandı.  PROD: 2026-12-16 uygulandı.
-- ============================================================================

BEGIN;

ALTER TABLE public.contract_cover_requests
  ADD COLUMN IF NOT EXISTS stamped_documents jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS stamp_signed_at timestamptz,
  ADD COLUMN IF NOT EXISTS stamp_signed_by_employee_id uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS signed_cover_path text;

ALTER TABLE public.contract_cover_requests
  DROP CONSTRAINT IF EXISTS contract_cover_stamped_documents_is_array;
ALTER TABLE public.contract_cover_requests
  ADD CONSTRAINT contract_cover_stamped_documents_is_array CHECK (jsonb_typeof(stamped_documents) = 'array');

COMMENT ON COLUMN public.contract_cover_requests.stamped_documents IS
  'GM adımında kaşe + imza basılmış belgeler (request-documents yolları). Yalnız sunucu yazar.';
COMMENT ON COLUMN public.contract_cover_requests.signed_cover_path IS
  'YKB ıslak imzalı kapak taraması (asistan yükler); requests.pdf_path birleşik arşivdir.';

COMMIT;

-- Doğrulama:
-- SELECT column_name FROM information_schema.columns
--  WHERE table_name = 'contract_cover_requests'
--    AND column_name IN ('stamped_documents','stamp_signed_at','stamp_signed_by_employee_id','signed_cover_path');  -- 4
-- SELECT has_column_privilege('authenticated','public.contract_cover_requests','stamped_documents','UPDATE');    -- false
-- SELECT has_column_privilege('authenticated','public.contract_cover_requests','stamped_documents','SELECT');    -- true
--
-- Geri alma:
-- ALTER TABLE public.contract_cover_requests
--   DROP COLUMN IF EXISTS stamped_documents, DROP COLUMN IF EXISTS stamp_signed_at,
--   DROP COLUMN IF EXISTS stamp_signed_by_employee_id, DROP COLUMN IF EXISTS signed_cover_path;
