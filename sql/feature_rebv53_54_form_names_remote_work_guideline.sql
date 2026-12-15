-- ============================================================================
-- REBV-53 + REBV-54 — form adları ve Uzaktan Çalışma'da İK yönerge yüklemesi
-- ============================================================================
--
-- REBV-53: "Kısa Süreli İzin Talebi" → "Kısa Süreli İzin Talep Formu"
--          (PDF başlığı zaten "KISA SÜRELİ İZİN TALEP FORMU"; ekran/liste/e-posta adı DB'den)
-- REBV-54: "Uzaktan Çalışma Formu" → "Uzaktan Çalışma Talep Formu" + İnsan Kaynakları
--          onay adımına (step_order 3) ZORUNLU dosya alanı "Uzaktan Çalışma Yönergesi".
--          İK dosyayı yüklemeden onay veremez (karar ucu zorunlu ek kontrolü); dosya
--          talep detayında görünür ve tamamlanan PDF'in sonuna eklenir.
--          Not: o adımda bekleyen talepler de bundan sonra yönerge ister.
--
-- Config-only; kod tarafı yalnız etiketler (nav, sayfa başlığı, PDF başlığı).
-- DEV : 2026-12-15 uygulandı.   PROD: 2026-12-15 (kod deploy'uyla birlikte).
-- ============================================================================

BEGIN;

UPDATE public.workflow_definitions
SET name = 'Kısa Süreli İzin Talep Formu', updated_at = now()
WHERE code = 'SHORT_LEAVE' AND name <> 'Kısa Süreli İzin Talep Formu';

UPDATE public.workflow_definitions
SET name = 'Uzaktan Çalışma Talep Formu', updated_at = now()
WHERE code = 'REMOTE_WORK' AND name <> 'Uzaktan Çalışma Talep Formu';

DO $$
DECLARE
  v_step uuid;
BEGIN
  -- STRICT: İK adımı tam bir tane olmalı (ad + sıra ile doğrulanır)
  SELECT ws.id INTO STRICT v_step
  FROM public.workflow_steps ws
  JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
  WHERE wd.code = 'REMOTE_WORK' AND ws.step_order = 3 AND ws.name = 'İnsan Kaynakları';

  INSERT INTO public.workflow_step_attachments
    (workflow_step_id, label, is_required, allowed_mime_types, max_file_size_bytes, max_files)
  SELECT v_step, 'Uzaktan Çalışma Yönergesi', true, '{application/pdf}', 20971520, 3
  WHERE NOT EXISTS (
    SELECT 1 FROM public.workflow_step_attachments
    WHERE workflow_step_id = v_step AND label = 'Uzaktan Çalışma Yönergesi'
  );
END $$;

COMMIT;

-- Doğrulama:
-- SELECT code, name FROM public.workflow_definitions WHERE code IN ('SHORT_LEAVE','REMOTE_WORK');
-- SELECT ws.step_order, ws.name, wsa.label, wsa.is_required, wsa.max_files
-- FROM public.workflow_step_attachments wsa
-- JOIN public.workflow_steps ws ON ws.id = wsa.workflow_step_id
-- JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
-- WHERE wd.code = 'REMOTE_WORK' ORDER BY ws.step_order;     -- 1: talep eden eki, 3: yönerge (zorunlu)
--
-- Geri alma:
-- UPDATE public.workflow_definitions SET name = 'Kısa Süreli İzin Talebi' WHERE code = 'SHORT_LEAVE';
-- UPDATE public.workflow_definitions SET name = 'Uzaktan Çalışma Formu'  WHERE code = 'REMOTE_WORK';
-- DELETE FROM public.workflow_step_attachments WHERE label = 'Uzaktan Çalışma Yönergesi';
--   (yüklenmiş yönerge varsa request_attachments FK'sı engeller → önce kontrol)
