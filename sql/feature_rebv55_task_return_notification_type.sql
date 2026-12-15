-- ============================================================================
-- REBV-55 (3. madde) — görev dönüşü bildirimi için bildirim tipi
-- ============================================================================
--
-- Şehir İçi/Dışı Görev Formu'nda göreve giden kişi dönüş bilgisini (gerçekleşen
-- tarihler + görev özeti) gönderince Genel Koordinatör'e BYS içi bilgilendirme
-- bildirimi gider (lib/workflow/notification-service.ts → notifyTaskReturnReported).
-- Yeni onay adımı yok; bildirim talep detayına (/requests/[id]) yönlendirir.
--
-- ADD VALUE geri alınamaz (enum değeri silinemez) ama eklemeli ve zararsızdır.
-- DEV : 2026-12-16 uygulandı.   PROD: 2026-12-16 uygulandı.
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'TASK_RETURN_REPORTED';

-- Doğrulama:
-- SELECT enum_range(NULL::public.notification_type);   -- ... TASK_RETURN_REPORTED
