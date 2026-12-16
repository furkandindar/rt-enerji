-- ============================================================================
-- REBV-46 Sözleşme Kapağı — 5: formu yalnız Hukuk Birimi açar
-- ============================================================================
--
-- Saadet Hanım, REBV-46 comment 10833 (2026-12-16): "İlgili formlar yalnızca Hukuk
-- Birimi tarafından oluşturulabilecektir." (10819 s.4'teki "herkes başlatır" yerine).
--   - Süreç kısıtlı olur; başlatıcı = Hukuk Müşavirliği birimi (workflow_initiators).
--   - Kısıtlı süreçte başlatıcı birim tüm talepleri görür (requests_select →
--     private.rls_viewable_workflow_ids). Detay tablosunun açık-liste politikasına aynı
--     dal eklenir; yoksa Hukuk'taki bir avukat, açmadığı kapağın satırını görür ama
--     içeriğini göremezdi (request_attachments.ra_select'te bu dal zaten var).
--
-- Birim adı dev/prod farklı (dev'de Hukuk birimi yok → test birimi):
--   PROD: 'Hukuk Müşavirliği'     DEV: 'İdari İşler Departmanı' (deneme.mudur)
--
-- Sıra: 1 → 2 → 3 → 4 → bu dosya. DEV + PROD: 2026-12-16 uygulandı.
-- ============================================================================

BEGIN;

UPDATE public.workflow_definitions
SET is_restricted = true, updated_at = now()
WHERE code = 'CONTRACT_COVER';

DO $$
DECLARE
  c_unit_name text := 'Hukuk Müşavirliği';   -- >>> DEV: 'İdari İşler Departmanı'
  v_unit uuid;
  v_wf uuid;
BEGIN
  SELECT id INTO STRICT v_unit FROM public.organizational_units WHERE name = c_unit_name;
  SELECT id INTO STRICT v_wf FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER';
  INSERT INTO public.workflow_initiators (workflow_definition_id, unit_id)
  SELECT v_wf, v_unit
  WHERE NOT EXISTS (
    SELECT 1 FROM public.workflow_initiators WHERE workflow_definition_id = v_wf AND unit_id = v_unit
  );
END $$;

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
        OR r.workflow_definition_id IN (SELECT private.rls_viewable_workflow_ids())
        OR r.id IN (SELECT private.rls_unit_manager_request_ids())
      )
  ));

COMMIT;

-- Doğrulama:
-- SELECT is_restricted FROM public.workflow_definitions WHERE code = 'CONTRACT_COVER';   -- true
-- SELECT ou.name FROM public.workflow_initiators wi
--   JOIN public.organizational_units ou ON ou.id = wi.unit_id
--   JOIN public.workflow_definitions wd ON wd.id = wi.workflow_definition_id
--  WHERE wd.code = 'CONTRACT_COVER';                                                   -- Hukuk Müşavirliği
-- SELECT qual FROM pg_policies WHERE policyname = 'contract_cover_requests_select';     -- rls_viewable_workflow_ids
--
-- Geri alma: is_restricted = false; ilgili workflow_initiators satırını sil;
--   politika 1_schema.sql'deki haline döner.
