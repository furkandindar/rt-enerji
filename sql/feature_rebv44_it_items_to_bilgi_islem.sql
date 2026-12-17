-- ============================================================================
-- REBV-44: Bilgisayar Temini / PC Kontrolü → Bilgi İşlem (2026-12-17)
-- ============================================================================
--
-- Karar: Saadet Nur (Jira REBV-44, 2026-12-17) — revize takip formlarında (REV7/REV9)
-- bu iki maddenin sorumlusu Bilgi İşlem Personeli; "iki formda da bilgi işlem
-- birimine geçecek". Kullanıcı onayı aynı gün. (Eylül 2026'da yalnız QNAP maddesi
-- taşınmış, bu maddeler İdari İşler'de bırakılmıştı.)
--
-- Yapılan: İdari İşler adımı (İşe Giriş section_5 / İşten Çıkış section_6) emekliye
-- ayrılır (is_active=false). Maddeleri kod tarafında aynı süreçteki Bilgi İşlem
-- adımına (section_5b / section_6b) geçer: resolveChecklistSections /
-- resolveSignerSectionKey (lib/approvals/constants.ts) — üst bölümün adımı zincirde
-- yoksa maddeleri alt bölüme. İdari İşler adımı zincirinde olan devam eden talepler
-- eski düzende kapanır (maddeyi yine İdari İşler doldurur).
--
-- Önkoşul: sql/feature_workflow_steps_is_active.sql + kod deploy'u.
--
-- DEV: 2026-12-17 uygulandı (dev'de önce sql/dev_only_rebv44_bilgi_islem_steps.sql).
-- PROD: 2026-12-17 uygulandı.
-- ============================================================================

UPDATE public.workflow_steps s
SET is_active = false
FROM public.workflow_definitions w
WHERE w.id = s.workflow_definition_id
  AND ((w.code = 'EMPLOYEE_ONBOARDING' AND s.form_section_key = 'section_5')
    OR (w.code = 'EMPLOYEE_SEPARATION' AND s.form_section_key = 'section_6'))
  -- Bilgi İşlem adımı süreçte aktifse emekliye ayır (maddeler oraya geçecek)
  AND EXISTS (
    SELECT 1 FROM public.workflow_steps c
    WHERE c.workflow_definition_id = s.workflow_definition_id
      AND c.is_active
      AND c.form_section_key = CASE w.code WHEN 'EMPLOYEE_ONBOARDING' THEN 'section_5b' ELSE 'section_6b' END
  );
