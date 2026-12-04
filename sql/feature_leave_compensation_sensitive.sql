-- REBV-48 (2026-12-04): Yıllık İzin formu — "İzin Günü Karşılığı Ücret" gizli alanı.
--
-- Ücreti (ve formdaki "İzin günlerine karşılık gelen ücret…" cümlesini) yalnız talep sahibi
-- ile sürecin hassas alan görüntüleyicileri görür: workflow_content_viewers satırları
-- (ANNUAL_LEAVE için İK Departmanı birimi + Genel Müdür pozisyonu). Admin rolü yetki vermez
-- (İK Onay formlarındaki ücret istisnasıyla aynı karar, 2026-12-04 Furkan onayı).
--
-- Neden ayrı tablo: leave_requests takvim, listeler, ekip görünümü, e-posta gibi birçok yerden
-- okunur; ücret orada dursaydı her okumada süzmek gerekirdi. Bu tabloyu RLS korur, varsayılan
-- olarak hiçbir okumaya karışmaz. Yazma yalnız onay ucundan (İK adımı, service role).
--
-- Saklanan PDF (+ SharePoint kopyası) ücretlidir (kullanıcı kararı 2026-12-04). PDF uçları
-- yetkisiz görüntüleyene ücretsiz hali anlık üretir; Storage'dan DOĞRUDAN okumada ise onaycı
-- dalı (bölüm müdürü, muhasebe) ücretli dosyayı alabilirdi → bölüm 2 o dalı hassas alan
-- kuralına bağlar.
--
-- workflow_content_viewers: içerik kısıtlı süreçte "tam içerik görüntüleyicisi", içerik kısıtlı
-- OLMAYAN süreçte "hassas alan görüntüleyicisi" anlamına gelir.
-- private.rls_content_viewer_workflow_ids() yalnız content_restricted süreçleri döndüğü için
-- ANNUAL_LEAVE satırları içerik kısıtlı mantığını etkilemez.
--
-- Kod: lib/leave/compensation.ts (okuma/yetki), app/api/approvals/[id]/route.ts (yazma),
-- lib/pdf/request-pdf-template.tsx (PDF satırı).
--
-- DEV: 2026-12-04 uygulandı (2 migration: feature_leave_compensation_sensitive +
--      _storage). RLS: talep sahibi / İK / GM görür, Muhasebe görmez, zincir dışı görmez;
--      anon + authenticated yazma kapalı. Storage: yıllık izin PDF'ini Muhasebe/Bölüm Müdürü
--      doğrudan okuyamaz, diğer süreçler birebir (40/40). Tarayıcı e2e (2026-000358): İK
--      ücreti girdi, PDF matrisi 14/14 (yetkili ücretli, Muhasebe/Bölüm Müdürü ücretsiz).
-- PROD: 2026-12-04 uygulandı. Görüntüleyiciler 7 kişi (6 İK + Bekir Korkmaz). Storage:
--      Sevda Çal (Muhasebe) yıllık izin PDF'leri 0/69, diğer süreçler 192/192; Halime Keskin
--      69/69.

BEGIN;

CREATE TABLE public.leave_request_compensations (
  request_id uuid PRIMARY KEY REFERENCES public.requests(id) ON DELETE CASCADE,
  wage_amount numeric(14,2) CHECK (wage_amount IS NULL OR wage_amount >= 0),
  entered_by_employee_id uuid REFERENCES public.employees(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.leave_request_compensations IS
  'REBV-48: Yıllık izin ücreti (İzin Günü Karşılığı Ücret). Yalnız talep sahibi + workflow_content_viewers görür; yazma yalnız onay ucu (service role).';

ALTER TABLE public.leave_request_compensations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leave_request_compensations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.leave_request_compensations TO authenticated;
GRANT ALL ON public.leave_request_compensations TO service_role;

-- Oturumdaki çalışanın hassas alan görüntüleyicisi olduğu süreçler (içerik kısıtlı olsun olmasın).
CREATE FUNCTION private.rls_sensitive_viewer_workflow_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT DISTINCT cv.workflow_definition_id
  FROM public.workflow_content_viewers cv
  JOIN public.positions p
    ON (cv.position_id IS NOT NULL AND p.id = cv.position_id)
    OR (cv.unit_id IS NOT NULL AND p.unit_id = cv.unit_id)
  JOIN public.employee_positions ep
    ON ep.position_id = p.id AND ep.end_date IS NULL
  WHERE ep.employee_id = private.get_current_employee_id()
$$;
REVOKE ALL ON FUNCTION private.rls_sensitive_viewer_workflow_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.rls_sensitive_viewer_workflow_ids() TO authenticated;

-- Talebin hassas alanlarını (ücret, ücret bilgi cümlesi) oturumdaki kullanıcı görebilir mi?
-- SECURITY INVOKER: requests RLS uygulanır, talebi göremeyen için false.
CREATE FUNCTION public.can_view_sensitive_fields(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.requests r
    WHERE r.id = p_request_id
      AND (
        r.requester_employee_id = (SELECT private.get_current_employee_id())
        OR r.workflow_definition_id IN (SELECT private.rls_sensitive_viewer_workflow_ids())
      )
  )
$$;
REVOKE ALL ON FUNCTION public.can_view_sensitive_fields(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_sensitive_fields(uuid) TO authenticated;

CREATE POLICY leave_request_compensations_select
  ON public.leave_request_compensations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = leave_request_compensations.request_id
        AND (
          r.requester_employee_id = (SELECT private.get_current_employee_id())
          OR r.workflow_definition_id IN (SELECT private.rls_sensitive_viewer_workflow_ids())
        )
    )
  );

-- Görüntüleyiciler: İK Departmanı (birim) + Genel Müdür (yıllık izin zincirindeki
-- "Genel Koordinatör" adımının pozisyonu = Bekir Bey). ID'ler ortamlar arasında farklı →
-- ad üzerinden çözülür. (Dev'de İK Onay formlarının GM görüntüleyici satırı Genel Müdür
-- Yardımcısı pozisyonuna bağlı olduğu için kaynak olarak o satır KULLANILMAZ; dev'e ilk
-- uygulamada oradan kopyalanmıştı, aynı gün adım pozisyonuyla düzeltildi.)
INSERT INTO public.workflow_content_viewers (workflow_definition_id, unit_id, note)
SELECT wd.id, ou.id, 'REBV-48: yıllık izin ücreti — İK Departmanı (2026-12-04)'
FROM public.workflow_definitions wd
CROSS JOIN public.organizational_units ou
WHERE wd.code = 'ANNUAL_LEAVE' AND ou.name = 'İnsan Kaynakları Departmanı';

INSERT INTO public.workflow_content_viewers (workflow_definition_id, position_id, note)
SELECT wd.id, ws.static_position_id, 'REBV-48: yıllık izin ücreti — Genel Müdür (2026-12-04)'
FROM public.workflow_definitions wd
JOIN public.workflow_steps ws ON ws.workflow_definition_id = wd.id
WHERE wd.code = 'ANNUAL_LEAVE'
  AND ws.name = 'Genel Koordinatör'
  AND ws.static_position_id IS NOT NULL;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
  FROM public.workflow_content_viewers cv
  JOIN public.workflow_definitions wd ON wd.id = cv.workflow_definition_id
  WHERE wd.code = 'ANNUAL_LEAVE';
  IF n <> 2 THEN
    RAISE EXCEPTION 'ANNUAL_LEAVE görüntüleyici satırı 2 olmalıydı, % bulundu', n;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2) Storage: talep PDF'ini doğrudan okuma — onaycı dalı hassas alan kuralına tabi
--    (sql/feature_content_restricted_workflows.sql bölüm 4'teki tanımın üzerine).
--    Hassas alanlı süreç = içerik kısıtlı OLMAYAN ve görüntüleyici satırı olan süreç
--    (bugün yalnız ANNUAL_LEAVE). Diğer süreçlerde koşul öncekiyle birebir.
-- ----------------------------------------------------------------------------
CREATE FUNCTION private.rls_sensitive_field_workflow_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT DISTINCT cv.workflow_definition_id
  FROM public.workflow_content_viewers cv
  JOIN public.workflow_definitions wd ON wd.id = cv.workflow_definition_id
  WHERE NOT wd.content_restricted
$$;
REVOKE ALL ON FUNCTION private.rls_sensitive_field_workflow_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.rls_sensitive_field_workflow_ids() TO authenticated;

ALTER POLICY "Users can view related request PDFs" ON storage.objects
  USING (
    bucket_id = 'request-documents'
    AND (
      EXISTS (
        SELECT 1
        FROM public.app_users au
        JOIN public.employees e ON e.id = au.employee_id
        JOIN public.requests r ON r.requester_employee_id = e.id
        WHERE au.id = (SELECT auth.uid()) AND r.pdf_path = objects.name
      )
      OR EXISTS (
        SELECT 1
        FROM public.app_users au
        JOIN public.employees e ON e.id = au.employee_id
        JOIN public.request_approvals ra ON ra.approver_employee_id = e.id
        JOIN public.requests r ON r.id = ra.request_id
        WHERE au.id = (SELECT auth.uid()) AND r.pdf_path = objects.name
          AND (
            (
              r.workflow_definition_id NOT IN (SELECT private.rls_content_restricted_workflow_ids())
              AND (
                r.workflow_definition_id NOT IN (SELECT private.rls_sensitive_field_workflow_ids())
                OR r.workflow_definition_id IN (SELECT private.rls_sensitive_viewer_workflow_ids())
              )
            )
            OR r.workflow_definition_id IN (SELECT private.rls_content_viewer_workflow_ids())
          )
      )
    )
  );

COMMIT;
