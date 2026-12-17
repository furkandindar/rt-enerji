-- ============================================================================
-- YALNIZ DEV — REBV-44 testi için dev zincirlerini prod'la hizalar (2026-12-17)
-- ============================================================================
-- Prod'da İşe Giriş section_5b (Bilgi İşlem, QNAP) ve İşten Çıkış section_6b
-- adımları var (2026-09/10); dev'de hiç eklenmemişti. Dev'de Bilgi İşlem pozisyonu
-- olmadığı için test kullanıcıları: İşe Giriş → GMY100 (Genel Müdür Yardımcısı
-- Kullanici), İşten Çıkış → IK200 (İnsan Kaynakları Şefi Kullanici). İkisi de ilgili
-- zincirde başka adımda yok. PROD'A UYGULANMAZ.
-- ============================================================================

BEGIN;

-- İşe Giriş: section_5b adımı 6. sıraya (Asistan/GM bir kayar)
UPDATE public.workflow_steps s SET step_order = s.step_order + 100
FROM public.workflow_definitions w
WHERE w.id = s.workflow_definition_id AND w.code = 'EMPLOYEE_ONBOARDING' AND s.step_order >= 6;

INSERT INTO public.workflow_steps (workflow_definition_id, step_order, name, approver_type, static_position_id, action_type, form_section_key, phase, is_required)
SELECT w.id, 6, 'Bilgi İşlem Personeli (dev test)', 'STATIC_POSITION', p.id, 'FILL_AND_SIGN', 'section_5b', 'APPROVAL', true
FROM public.workflow_definitions w, public.positions p
WHERE w.code = 'EMPLOYEE_ONBOARDING' AND p.job_code = 'GMY100'
  AND NOT EXISTS (SELECT 1 FROM public.workflow_steps x WHERE x.workflow_definition_id = w.id AND x.form_section_key = 'section_5b');

UPDATE public.workflow_steps s SET step_order = s.step_order - 99
FROM public.workflow_definitions w
WHERE w.id = s.workflow_definition_id AND w.code = 'EMPLOYEE_ONBOARDING' AND s.step_order >= 106;

-- İşten Çıkış: section_6b adımı 7. sıraya (İK Uzmanı/Asistan/GM bir kayar)
UPDATE public.workflow_steps s SET step_order = s.step_order + 100
FROM public.workflow_definitions w
WHERE w.id = s.workflow_definition_id AND w.code = 'EMPLOYEE_SEPARATION' AND s.step_order >= 7;

INSERT INTO public.workflow_steps (workflow_definition_id, step_order, name, approver_type, static_position_id, action_type, form_section_key, phase, is_required)
SELECT w.id, 7, 'Bilgi İşlem Personeli (dev test)', 'STATIC_POSITION', p.id, 'FILL_AND_SIGN', 'section_6b', 'APPROVAL', true
FROM public.workflow_definitions w, public.positions p
WHERE w.code = 'EMPLOYEE_SEPARATION' AND p.job_code = 'IK200'
  AND NOT EXISTS (SELECT 1 FROM public.workflow_steps x WHERE x.workflow_definition_id = w.id AND x.form_section_key = 'section_6b');

UPDATE public.workflow_steps s SET step_order = s.step_order - 99
FROM public.workflow_definitions w
WHERE w.id = s.workflow_definition_id AND w.code = 'EMPLOYEE_SEPARATION' AND s.step_order >= 107;

COMMIT;
