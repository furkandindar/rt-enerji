-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 3/3: ek dosya slotları (1. adım, Sözleşme İlgilisi)
-- ============================================================================
--
-- Slotlar attachment_key ile tanınır (kod: lib/contract-cover/constants.ts):
--   contract        Sözleşme            ZORUNLU, 1 dosya  → kaşe + GM imzası her sayfaya
--   contract_annex  Sözleşme Ekleri     opsiyonel, 20     → kaşe + GM imzası her sayfaya
--   comparison      Mukayese Formu      opsiyonel, 3      → kaşelenmez, arşivin sonunda
--   olur            Olur Yazısı         opsiyonel, 3      → kaşelenmez, arşivin sonunda
-- Yalnız PDF (kaşe basılabilmesi için; workflow-attachments bucket'ı da yalnız PDF).
-- 20 MB: doğrudan Storage yükleme akışında gerçek (bucket limiti 25 MB).
--
-- DEV : 2026-12-10 uygulandı.  PROD: 2026-12-16 uygulandı.
-- ============================================================================

BEGIN;

INSERT INTO public.workflow_step_attachments
  (workflow_step_id, attachment_key, label, is_required, allowed_mime_types, max_file_size_bytes, max_files)
SELECT ws.id, v.attachment_key, v.label, v.is_required, '{application/pdf}', 20971520, v.max_files
FROM public.workflow_steps ws
JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
CROSS JOIN (VALUES
  ('contract',       'Sözleşme',         true,  1),
  ('contract_annex', 'Sözleşme Ekleri',  false, 20),
  ('comparison',     'Mukayese Formu',   false, 3),
  ('olur',           'Olur Yazısı',      false, 3)
) AS v(attachment_key, label, is_required, max_files)
WHERE wd.code = 'CONTRACT_COVER' AND ws.step_order = 1
ON CONFLICT DO NOTHING;

COMMIT;

-- Doğrulama:
-- SELECT wsa.attachment_key, wsa.label, wsa.is_required, wsa.max_files, wsa.max_file_size_bytes, wsa.allowed_mime_types
-- FROM public.workflow_step_attachments wsa
-- JOIN public.workflow_steps ws ON ws.id = wsa.workflow_step_id
-- JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
-- WHERE wd.code = 'CONTRACT_COVER' ORDER BY wsa.created_at;   -- 4 satır
--
-- Geri alma: DELETE FROM public.workflow_step_attachments WHERE workflow_step_id IN
--   (SELECT ws.id FROM public.workflow_steps ws JOIN public.workflow_definitions wd
--      ON wd.id = ws.workflow_definition_id WHERE wd.code = 'CONTRACT_COVER');
