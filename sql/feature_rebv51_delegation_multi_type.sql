-- =============================================================================
-- REBV-51 — Belge türü bazlı vekâlet (2026-12-05)
-- =============================================================================
-- Bekir Bey vekâlet vereceği BELGE TÜRLERİNİ (birden fazla), vekili ve tarih
-- aralığını seçer. Yetki modeli değişmez: her tür yine ayrı bir
-- approval_delegations satırıdır (private.is_active_delegate_for süreç bazlı
-- çözümler, EXCLUDE çakışmayı tür bazında engeller). Tek kayıtta seçilen türler
-- aynı group_id'yi taşır → ekranda tek vekâlet, tek tıkla iptal, tek e-posta.
--
-- Karar (Furkan, 2026-12-05): vekâleti YALNIZ Genel Müdür + admin tanımlar
-- (delegations.manage_all: Admin, Yönetici, gizli Süper Admin). Herkesin kendi
-- adına tanımlaması (Faz B karar 4) kapatıldı. İptal/kısaltma politikası
-- değişmedi (delegator veya manage_all).
-- Kapsam (kod): tüm aktif süreçler − İK onay formları (ücret gizliliği);
-- lib/workflow/delegation.ts → DELEGATION_EXCLUDED_WORKFLOW_CODES.
--
-- Uygulama: dev → doğrula → prod. Tek transaction; mevcut satırlar (prod'da 0)
-- kendi id'leriyle tek-türlü grup olur.
-- =============================================================================

BEGIN;

ALTER TABLE public.approval_delegations
  ADD COLUMN IF NOT EXISTS group_id uuid;

UPDATE public.approval_delegations
   SET group_id = id
 WHERE group_id IS NULL;

ALTER TABLE public.approval_delegations
  ALTER COLUMN group_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN group_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS approval_delegations_group_id_idx
  ON public.approval_delegations (group_id);

COMMENT ON COLUMN public.approval_delegations.group_id IS
  'REBV-51: aynı kayıtta seçilen belge türleri (satırlar) tek vekâlettir — liste, iptal ve e-posta bu grup üzerinden.';

-- Tanımlama yalnız delegations.manage_all (Genel Müdür = Admin, Yönetici)
DROP POLICY IF EXISTS "approval_delegations_insert" ON public.approval_delegations;
CREATE POLICY "approval_delegations_insert" ON public.approval_delegations
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by_user_id = (SELECT auth.uid())
    AND (SELECT private.has_permission('delegations.manage_all'))
  );

COMMIT;

-- -----------------------------------------------------------------------------
-- Doğrulama
-- -----------------------------------------------------------------------------
-- SELECT column_name, is_nullable, column_default FROM information_schema.columns
--  WHERE table_schema='public' AND table_name='approval_delegations' AND column_name='group_id';
-- SELECT pg_get_expr(polwithcheck, polrelid) FROM pg_policy
--  WHERE polrelid='public.approval_delegations'::regclass AND polname='approval_delegations_insert';
-- SELECT count(*) FILTER (WHERE group_id IS NULL) FROM public.approval_delegations;  -- 0

-- -----------------------------------------------------------------------------
-- Geri alma
-- -----------------------------------------------------------------------------
-- BEGIN;
-- DROP POLICY IF EXISTS "approval_delegations_insert" ON public.approval_delegations;
-- CREATE POLICY "approval_delegations_insert" ON public.approval_delegations
--   FOR INSERT TO authenticated
--   WITH CHECK (
--     created_by_user_id = (SELECT auth.uid())
--     AND (delegator_employee_id = (SELECT private.get_current_employee_id())
--          OR (SELECT private.has_permission('delegations.manage_all')))
--   );
-- DROP INDEX IF EXISTS public.approval_delegations_group_id_idx;
-- ALTER TABLE public.approval_delegations DROP COLUMN IF EXISTS group_id;
-- COMMIT;
