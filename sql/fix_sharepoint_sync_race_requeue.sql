-- ============================================================================
-- SharePoint eşzamanlı yükleme yarışı — 4 talebin yeniden kuyruğa alınması
-- (2026-12-17, kullanıcı onayı: "eger dogrusu buysa yap")
-- ============================================================================
--
-- Bulgu: requests.sharepoint_sync_status='failed' görünen 4 talebin kuyruk
-- satırı 'success' (attempt 2). Aynı kuyruk kaydı iki işlem tarafından aynı anda
-- yüklendi (kuyruğa girişteki fire-and-forget yükleme + cron); kaybeden PUT
-- 409 nameAlreadyExists aldı ve talebin durumunu 'failed'e ezdi. Dosyalar
-- SharePoint'te; 2026-001867'nin sharepoint_item_id / web_url'i boş.
--   2026-000204  6dfd87f5-6e21-4bdd-8990-40f476726d48  (Temmuz, 504 + yarış)
--   2026-001010  f0017017-936f-49fc-8841-c9b90fa5cfa4  (Eylül, 409)
--   2026-001867  be54a5e8-c5f3-48ad-abc7-82885cfdfe78  (Ekim, 409, link boş)
--   2026-002257  1f5f4c01-548b-41a5-8635-315534efebef  (Kasım, 409)
--
-- Kod düzeltmesi: lib/sharepoint/upload-pdf.ts claimQueueEntry + korumalı hata
-- yazımı (aynı gün deploy edildi). Bu script deploy SONRASI çalıştırılır.
--
-- Düzeltme: kuyruk satırları 'pending' + attempt_count=0 → prod cron'u (5 dk)
-- Storage'daki aynı PDF'i dondurulmuş aynı yola yeniden yükler (simple PUT var
-- olan dosyanın üzerine yazar, aynı yol = aynı item id, eski kopya silinmez) ve
-- requests'e success + item_id + web_url yazar. Talep içeriği değişmez.
--
-- PROD: 2026-12-17 18:28 UTC uygulandı (cd38542 deploy'undan sonra), 4 satır.
-- Doğrulama 18:33 UTC: 18:30 cron'u dördünü de tek denemede (attempt_count=1) yükledi;
-- requests.sharepoint_sync_status='success', item_id + web_url dolu (2026-001867 dahil);
-- prod'da sharepoint_sync_status='failed' talep: 0, 'processing' kuyruk kaydı: 0.
-- ============================================================================

UPDATE public.sharepoint_sync_queue q
SET sync_status = 'pending',
    attempt_count = 0,
    last_attempt_at = NULL,
    last_error = NULL,
    completed_at = NULL
WHERE q.request_id IN (
        '6dfd87f5-6e21-4bdd-8990-40f476726d48',
        'f0017017-936f-49fc-8841-c9b90fa5cfa4',
        'be54a5e8-c5f3-48ad-abc7-82885cfdfe78',
        '1f5f4c01-548b-41a5-8635-315534efebef'
      )
  AND q.sync_status = 'success'
  AND EXISTS (SELECT 1 FROM public.requests r
              WHERE r.id = q.request_id AND r.sharepoint_sync_status = 'failed');

-- Doğrulama (cron'dan ~5-10 dk sonra):
-- SELECT r.id, r.sharepoint_sync_status, r.sharepoint_item_id IS NOT NULL AS has_item,
--        q.sync_status, q.attempt_count
-- FROM requests r JOIN sharepoint_sync_queue q ON q.request_id = r.id
-- WHERE r.id IN ('6dfd87f5-6e21-4bdd-8990-40f476726d48','f0017017-936f-49fc-8841-c9b90fa5cfa4',
--                'be54a5e8-c5f3-48ad-abc7-82885cfdfe78','1f5f4c01-548b-41a5-8635-315534efebef');
