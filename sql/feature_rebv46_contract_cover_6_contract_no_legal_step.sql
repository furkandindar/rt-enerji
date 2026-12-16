-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 6: sözleşme no'yu hazırlayan girer + hukuk adımı
-- ============================================================================
--
-- Saadet Hanım, comment 10833 (2026-12-16) + kullanıcı kararları (2026-12-16):
--   1) "Form numarası, formu hazırlayan kişinin girdiği ad ile ilişkilendirilerek
--      kaydedilecek" → otomatik numara YOK; Hukuk'taki hazırlayan zorunlu
--      "Sözleşme No / Adı" alanını doldurur (contract_no), arşiv dosya adına girer.
--      Oturum artık contract_no'yu yazabilir (kolon yetkisi); tekillik kaldırılır
--      (aynı ad iki kez girilebilir, dosya adında talep no da var).
--   2) Kapağı Hukuk Müşaviri (Güliz Kaya) kendisi açarsa 4. adım ("Hukuk Müşaviri")
--      yine ona gelir ve sırası gelince o ana kadarki her şeyi görüp onaylar.
--      STATIC_POSITION onaycısı talep edenle aynıysa motor başkasına yönlendirmez,
--      ama SIGN_ONLY adım talep edenin oto-onayına takılır (insertApprovalChain ileri
--      oto-onay) → adım FILL_AND_SIGN yapılır (3. "Hazırlayan" adımıyla aynı gerekçe).
--
-- Sıra: 1 → 5 → bu dosya. DEV + PROD: 2026-12-16 uygulandı.
-- ============================================================================

BEGIN;

GRANT INSERT (contract_no), UPDATE (contract_no) ON public.contract_cover_requests TO authenticated;

DROP INDEX IF EXISTS public.contract_cover_requests_contract_no_key;
CREATE INDEX IF NOT EXISTS contract_cover_requests_contract_no_idx
  ON public.contract_cover_requests(contract_no);

COMMENT ON COLUMN public.contract_cover_requests.contract_no IS
  'Sözleşme No / Adı — Hukuk''taki hazırlayan girer (zorunlu, uygulama doğrular); arşiv dosya adına girer.';

UPDATE public.workflow_steps ws
SET action_type = 'FILL_AND_SIGN'
FROM public.workflow_definitions wd
WHERE wd.id = ws.workflow_definition_id
  AND wd.code = 'CONTRACT_COVER'
  AND ws.step_order = 4
  AND ws.action_type = 'SIGN_ONLY';

COMMIT;

-- Doğrulama:
-- SELECT has_column_privilege('authenticated','public.contract_cover_requests','contract_no','INSERT');  -- true
-- SELECT indexname FROM pg_indexes WHERE tablename = 'contract_cover_requests' AND indexname LIKE '%contract_no%';
--   -- contract_cover_requests_contract_no_idx (tekil olmayan)
-- SELECT ws.step_order, ws.name, ws.action_type FROM public.workflow_steps ws
--   JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
--  WHERE wd.code = 'CONTRACT_COVER' ORDER BY 1;                      -- 4: Hukuk Müşaviri FILL_AND_SIGN
