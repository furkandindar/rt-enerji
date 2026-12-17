-- ============================================================================
-- workflow_steps.is_active — adımı emekliye ayırma (2026-12-17, REBV-44)
-- ============================================================================
--
-- Sorun: bir onay adımını süreçten çıkarmanın güvenli yolu yoktu. Adımı silmek
-- mümkün değil (request_approvals.workflow_step_id FK, ON DELETE NO ACTION) ve
-- doğru da olmazdı: eski taleplerin onay geçmişi o adıma bağlı. Koşulu hep
-- tutmayan `condition` yazmak yanıltıcı bir hile olurdu.
--
-- Çözüm: is_active=false adım yeni onay zincirine girmez
-- (lib/workflow/workflow-service.ts resolveApprovalChain), Süreç Tanımları
-- ekranında görünmez (lib/workflow/config-overview.ts). Eski taleplerin onay
-- satırları, PDF'leri ve revize geçmişi adıma bağlı kalır.
--
-- Sıra: bu DDL kod deploy'undan ÖNCE uygulanır (kod kolona filtre atar; kolon
-- yoksa zincir kurulamaz). Varsayılan true → mevcut davranış değişmez.
--
-- DEV: 2026-12-17 uygulandı. PROD: 2026-12-17 uygulandı.
-- ============================================================================

ALTER TABLE public.workflow_steps
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.workflow_steps.is_active IS
  'false = emekli adım: yeni onay zincirlerine girmez; eski taleplerin onay kayıtları adıma bağlı kalır (FK, silinmez).';
