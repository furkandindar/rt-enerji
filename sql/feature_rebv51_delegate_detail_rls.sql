-- =============================================================================
-- REBV-51 — Vekil, form detaylarını ve ekleri de görsün (2026-12-05)
-- =============================================================================
-- Sorun: Faz B (sql/feature_approval_delegation_v1.sql) requests ve
-- request_approvals RLS'ini vekile açtı (private.rls_approver_request_ids:
-- onaycı ∪ vekaleten işleyen (acted_by) ∪ şu an aktif vekil). Ancak 2026-11
-- RLS perf çalışmasında yeniden yazılan FORM DETAY tabloları ve
-- request_attachments hâlâ "ra.approver_employee_id = ben" alt sorgusunu
-- kullanıyordu → vekil onay ekranını açar ama form içeriğini ve ekleri göremez.
--
-- Düzeltme: 13 select politikasında yalnız o alt sorgu
--   private.rls_approver_request_ids()   (requests_select'in kullandığı küme)
-- ile değiştirilir. Eski koşulun üst kümesidir (onaycı yine dahil); politikanın
-- geri kalanı — içerik kısıtı (İK onay formları), birim amiri, view_all vb. —
-- aynen kalır. Kalıp bulunamazsa / sayı tutmazsa blok hata verir, hiçbir şey
-- değişmez.
--
-- Kapsam dışı: storage.objects politikaları (PDF/ek/imza dosyaları uygulamada
-- service-role ile API rotalarından servis edilir; rotalar
-- lib/workflow/delegation.ts → hasApproverAccessToRequest ile vekili tanır).
--
-- Uygulama: dev → doğrula → prod.
-- =============================================================================

DO $$
DECLARE
  rec record;
  new_q text;
  -- Detay tablolarının kalıbı (EXISTS ... ra.approver_employee_id = ben)
  pat_a constant text := '\(EXISTS \( SELECT 1\s+FROM request_approvals ra\s+WHERE \(\(ra\.request_id = r\.id\) AND \(ra\.approver_employee_id = \( SELECT private\.get_current_employee_id\(\) AS get_current_employee_id\)\)\)\)\)';
  -- request_attachments.ra_select kalıbı (r.id IN (SELECT ra2.request_id ...))
  pat_b constant text := '\(r\.id IN \( SELECT ra2\.request_id\s+FROM request_approvals ra2\s+WHERE \(ra2\.approver_employee_id = \( SELECT private\.get_current_employee_id\(\) AS get_current_employee_id\)\)\)\)';
  repl  constant text := '(r.id IN ( SELECT private.rls_approver_request_ids() AS rls_approver_request_ids))';
  n int := 0;
BEGIN
  FOR rec IN
    SELECT c.relname, p.polname, pg_get_expr(p.polqual, p.polrelid) AS q
    FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    WHERE c.relnamespace = 'public'::regnamespace
      AND (c.relname, p.polname) IN (
        ('approval_letter_requests',   'approval_letter_requests_select'),
        ('expense_items',              'expense_items_select'),
        ('expense_requests',           'expense_requests_select'),
        ('leave_requests',             'leave_requests_select'),
        ('mukayese_items',             'mukayese_items_select'),
        ('mukayese_prices',            'mukayese_prices_select'),
        ('mukayese_requests',          'mukayese_requests_select'),
        ('mukayese_suppliers',         'mukayese_suppliers_select'),
        ('request_attachments',        'ra_select'),
        ('request_form_requests',      'request_form_requests_select'),
        ('salary_advance_requests',    'salary_advance_requests_select'),
        ('stamp_requests',             'stamp_requests_select'),
        ('travel_assignment_requests', 'travel_assignment_requests_select')
      )
  LOOP
    new_q := regexp_replace(regexp_replace(rec.q, pat_a, repl, 'g'), pat_b, repl, 'g');
    IF new_q = rec.q THEN
      RAISE EXCEPTION 'REBV-51: kalıp bulunamadı: %.%', rec.relname, rec.polname;
    END IF;
    IF new_q ILIKE '%approver_employee_id%' THEN
      RAISE EXCEPTION 'REBV-51: değişmemiş onaycı koşulu kaldı: %.%', rec.relname, rec.polname;
    END IF;
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', rec.polname, rec.relname, new_q);
    n := n + 1;
  END LOOP;

  IF n <> 13 THEN
    RAISE EXCEPTION 'REBV-51: 13 politika bekleniyordu, % bulundu', n;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- Doğrulama: 13 politika rls_approver_request_ids kullanıyor, direkt onaycı
-- karşılaştırması yalnız request_approvals_select (zaten vekil dalı var) ve
-- storage politikalarında kaldı.
-- -----------------------------------------------------------------------------
-- SELECT c.relname, p.polname,
--        pg_get_expr(p.polqual,p.polrelid) ILIKE '%rls_approver_request_ids%' AS uses_set,
--        pg_get_expr(p.polqual,p.polrelid) ILIKE '%approver_employee_id%'     AS direct
--   FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
--  WHERE pg_get_expr(p.polqual,p.polrelid) ~* '(approver_employee_id|rls_approver_request_ids)'
--  ORDER BY 1;

-- -----------------------------------------------------------------------------
-- Geri alma (eski alt sorguyu geri koyar; ra_select'te kendi kalıbı)
-- -----------------------------------------------------------------------------
-- DO $$
-- DECLARE
--   rec record;
--   set_pat constant text := '\(r\.id IN \( SELECT private\.rls_approver_request_ids\(\) AS rls_approver_request_ids\)\)';
--   old_a constant text := '(EXISTS (SELECT 1 FROM request_approvals ra WHERE ra.request_id = r.id AND ra.approver_employee_id = (SELECT private.get_current_employee_id())))';
--   old_b constant text := '(r.id IN (SELECT ra2.request_id FROM request_approvals ra2 WHERE ra2.approver_employee_id = (SELECT private.get_current_employee_id())))';
-- BEGIN
--   FOR rec IN
--     SELECT c.relname, p.polname, pg_get_expr(p.polqual, p.polrelid) AS q
--     FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
--     WHERE c.relnamespace = 'public'::regnamespace
--       AND c.relname IN ('approval_letter_requests','expense_items','expense_requests','leave_requests',
--                         'mukayese_items','mukayese_prices','mukayese_requests','mukayese_suppliers',
--                         'request_attachments','request_form_requests','salary_advance_requests',
--                         'stamp_requests','travel_assignment_requests')
--       AND p.polcmd = 'r'
--       AND pg_get_expr(p.polqual, p.polrelid) ILIKE '%rls_approver_request_ids%'
--   LOOP
--     EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', rec.polname, rec.relname,
--       regexp_replace(rec.q, set_pat, CASE WHEN rec.relname = 'request_attachments' THEN old_b ELSE old_a END, 'g'));
--   END LOOP;
-- END $$;
