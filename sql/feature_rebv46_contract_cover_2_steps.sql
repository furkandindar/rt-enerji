-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 2/3: onay zinciri (workflow_steps)
-- ============================================================================
--
-- Zincir (Saadet Hanım, Jira REBV-46 comment 10811 + 10819):
--   1 Sözleşme İlgilisi            REQUESTER        FILL_AND_SIGN  request_info          APPROVAL
--   2 Muhasebe Müdürü (Damga V.)   STATIC_POSITION  FILL_AND_SIGN  contract_stamp_duty   APPROVAL
--   3 Sözleşme İlgilisi (Hazırlayan) REQUESTER      FILL_AND_SIGN  contract_preparer     APPROVAL
--   4 Hukuk Müşaviri               STATIC_POSITION  SIGN_ONLY      -                     APPROVAL
--   5 Genel Müdür (Kaşe ve İmza)   STATIC_POSITION  SIGN_ONLY      contract_stamp_sign   APPROVAL
--   6 Yönetim Kurulu Başkanı       STATIC_POSITION  FILL_AND_SIGN  ykb_signed_pdf        COMPLETION
--
-- Notlar:
--   - 3. adım FILL_AND_SIGN olmak ZORUNDA: talep eden 1. adımda oto-onaylanınca
--     ilerideki SIGN_ONLY adımları da oto-onaylanır (workflow-service.ts
--     insertApprovalChain) → "hazırlayan" imzası kendiliğinden atılırdı.
--   - 6. adım: YKB (Ramazan Taş) sistem dışı, ıslak imzalı kapağı yönetici asistanı
--     yükler (diğer kapaklardaki ykb_signed_pdf deseni; PDF'te YKB olarak görünür).
--
-- Pozisyonlar job_code ile çözülür (dev/prod id'leri farklı). Pozisyon seçimi
-- kullanıcı kararıdır (CLAUDE.md kural 2):
--   PROD (kullanıcı onaylı 2026-12-10): M100 Muhasebe Müdürü (Sevda Çal), HM100 Hukuk Müşaviri
--     (Av. Güliz Kaya), GM Genel Müdür (Bekir Korkmaz), ASIST100 Yönetici Asistanı
--     Antalya (Burcu Akdoğan).
--   DEV (test hesapları; HM100/ASIST100 dev'de boş/yok): M100 (deneme.yonetici),
--     GMY100 (deneme3.kullanici, Hukuk yerine), GM100 (deneme.admin), F100
--     (deneme2.kullanici, asistan yerine).
--
-- DEV : 2026-12-10 uygulandı (dev kodlarıyla).
-- PROD: 2026-12-16 uygulandı (agent, MCP; süreç kod deploy'undan sonra açıldı).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  -- >>> ORTAMA GÖRE DOLDUR (aşağıdaki değerler PROD) <<<
  c_stamp_duty text := 'M100';
  c_legal      text := 'HM100';
  c_gm         text := 'GM';
  c_assistant  text := 'ASIST100';

  v_wf uuid;
  v_stamp_duty uuid;
  v_legal uuid;
  v_gm uuid;
  v_assistant uuid;
BEGIN
  SELECT id INTO STRICT v_wf FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER';

  IF EXISTS (SELECT 1 FROM public.workflow_steps WHERE workflow_definition_id = v_wf) THEN
    RAISE EXCEPTION 'CONTRACT_COVER adımları zaten var';
  END IF;

  -- STRICT: kod 0 ya da 1'den fazla aktif pozisyona denk gelirse hata, işlem geri alınır
  SELECT id INTO STRICT v_stamp_duty FROM public.positions WHERE job_code = c_stamp_duty AND is_active;
  SELECT id INTO STRICT v_legal      FROM public.positions WHERE job_code = c_legal      AND is_active;
  SELECT id INTO STRICT v_gm         FROM public.positions WHERE job_code = c_gm         AND is_active;
  SELECT id INTO STRICT v_assistant  FROM public.positions WHERE job_code = c_assistant  AND is_active;

  INSERT INTO public.workflow_steps
    (workflow_definition_id, step_order, name, approver_type, static_position_id,
     action_type, form_section_key, phase, is_required)
  VALUES
    (v_wf, 1, 'Sözleşme İlgilisi',              'REQUESTER',       NULL,         'FILL_AND_SIGN', 'request_info',        'APPROVAL',   true),
    (v_wf, 2, 'Muhasebe Müdürü (Damga Vergisi)', 'STATIC_POSITION', v_stamp_duty, 'FILL_AND_SIGN', 'contract_stamp_duty', 'APPROVAL',   true),
    (v_wf, 3, 'Sözleşme İlgilisi (Hazırlayan)', 'REQUESTER',       NULL,         'FILL_AND_SIGN', 'contract_preparer',   'APPROVAL',   true),
    (v_wf, 4, 'Hukuk Müşaviri',                 'STATIC_POSITION', v_legal,      'SIGN_ONLY',     NULL,                  'APPROVAL',   true),
    (v_wf, 5, 'Genel Müdür (Kaşe ve İmza)',     'STATIC_POSITION', v_gm,         'SIGN_ONLY',     'contract_stamp_sign', 'APPROVAL',   true),
    (v_wf, 6, 'Yönetim Kurulu Başkanı',         'STATIC_POSITION', v_assistant,  'FILL_AND_SIGN', 'ykb_signed_pdf',      'COMPLETION', true);
END $$;

COMMIT;

-- ----------------------------------------------------------------------------
-- Doğrulama
-- ----------------------------------------------------------------------------
-- SELECT ws.step_order, ws.name, ws.approver_type, ws.action_type, ws.form_section_key, ws.phase,
--        p.job_code, p.title,
--        (SELECT string_agg(e.first_name || ' ' || e.last_name, ', ')
--           FROM public.employee_positions ep JOIN public.employees e ON e.id = ep.employee_id
--          WHERE ep.position_id = p.id AND (ep.end_date IS NULL OR ep.end_date >= current_date)) AS sahibi
-- FROM public.workflow_steps ws
-- JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
-- LEFT JOIN public.positions p ON p.id = ws.static_position_id
-- WHERE wd.code = 'CONTRACT_COVER' ORDER BY 1;   -- 6 satır

-- Geri alma: DELETE FROM public.workflow_steps WHERE workflow_definition_id =
--   (SELECT id FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER');  -- önce 3/3 geri alınır
