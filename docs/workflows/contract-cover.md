# Sözleşme Kapağı (CONTRACT_COVER) — Jira REBV-46

Kağıt karşılığı: "Sözleşme Özet Bilgi / İmza Formu" (kapak) + "Sözleşme İletişim Formu".
İş kuralları Saadet Hanım'ın cevaplarından (REBV-46 comment 10811 akış, 10819 cevaplar).

> **Durum (2026-12-11):** Faz 1 + Faz 2 yalnız DEV'de. Süreç prod'da yok; kod commit edilmedi.
> `APPROVAL_LIST_SELECT` yeni tabloyu gömer → **prod SQL'i uygulanmadan kod deploy edilmez**
> (onay listeleri kırılır).

## Saadet Hanım kararları (comment 10833, 2026-12-16)

- **Yalnız Hukuk Birimi açar** (10819'daki "herkes başlatır" yerine): süreç kısıtlı, başlatıcı
  Hukuk Müşavirliği birimi; birim tüm kapakları görür (`_5_hukuk_only.sql`, menüde "Hukuk" grubu).
- **SharePoint:** Hukuk Birimi'nin alanı → `Hukuk Müşavirliği/Birim Süreçleri/Sözleşme Kapağı`.
- **Numara:** otomatik numara yok; Hukuk'taki hazırlayan zorunlu "Sözleşme No / Adı" (`contract_no`) alanını
  doldurur; kapakta, listede, onay kuyruğunda ve arşiv dosya adında (`request-metadata.ts` typeToken) görünür
  (kullanıcı kararı 2026-12-16; `_6_contract_no_legal_step.sql`).
- **Güliz Hanım kendisi açarsa:** 4. adım (Hukuk Müşaviri) yine ona gelir, sırası gelince onaylar —
  adım FILL_AND_SIGN (SIGN_ONLY olsaydı talep edenin ileri oto-onayına takılırdı).
- **Bildirimler:** mevcut bildirim sistemi korunur → takvim kaydı ve asistan bildirimleri şimdilik YOK.
- **Tarama/birleştirme:** asistan yalnız kapağı tarar; tarama nihai belgenin ilk sayfası, ardından
  diğer sayfalar ve ekler; SharePoint'e yalnız birleşik nihai belge (Faz 2'deki arşiv akışı bu).

## Zincir

| # | Adım | Onaycı | Tip | form_section_key | Faz |
|---|------|--------|-----|------------------|-----|
| 1 | Sözleşme İlgilisi | talep eden | FILL_AND_SIGN | `request_info` | APPROVAL |
| 2 | Muhasebe Müdürü (Damga Vergisi) | M100 | FILL_AND_SIGN | `contract_stamp_duty` | APPROVAL |
| 3 | Sözleşme İlgilisi (Hazırlayan) | talep eden | FILL_AND_SIGN | `contract_preparer` | APPROVAL |
| 4 | Hukuk Müşaviri | HM100 | FILL_AND_SIGN | — | APPROVAL |
| 5 | Genel Müdür (Kaşe ve İmza) | GM | SIGN_ONLY | `contract_stamp_sign` | APPROVAL |
| 6 | Yönetim Kurulu Başkanı | ASIST100 (yönetici asistanı yükler) | FILL_AND_SIGN | `ykb_signed_pdf` | COMPLETION |

- 3. adım **FILL_AND_SIGN olmak zorunda**: 1. adım oto-onaylanınca talep edenin ilerideki
  SIGN_ONLY adımları da oto-onaylanır (`insertApprovalChain`) → "hazırlayan" imzası kendiliğinden atılırdı.
- "M100 BİLDİRİM" (kapaktaki DV bildirimi) = 2. adım: M100 Sevda Çal'ın pozisyonu.
- 6. adım diğer kapaklardaki desen: asistan YKB'nin ıslak imzalı kapak taramasını yükler; PDF'te
  ve onay geçmişinde "RAMAZAN TAŞ" görünür (`generate-request-pdf.ts` FOUNDER override).

## Veri

- `contract_cover_requests` (1:1): kapak alanları + damga vergisi + İletişim Formu alanları.
  Ödeme günleri `payment_schedule` jsonb (`[{due_date, amount, description}]`, tarihe göre sıralı).
- Damga vergisi kolonları (`stamp_duty_*`) ve `contract_no` **oturuma kapalı** (kolon düzeyi
  INSERT/UPDATE yetkisi): 2. adımda onay ucu service role ile yazar (`contract_stamp_duty_fields`,
  `parseStampDutyInput`). Varsayılan pay %50.
- Okuma RLS'i `approval_letter_requests` ile aynı açık liste (talep sahibi / onaycı + vekil /
  `requests.view_all` / Müdür) — @bahsedilen kişi içerik görmez.
- `stamps.company_id`: kaşe kapaktaki şirketten çözülür (şirket başına tek kaşe; isimle doldu).
  Formda yalnız kaşesi tanımlı şirketler listelenir; API de kontrol eder.
- `workflow_step_attachments.attachment_key`: 1. adım slotları `contract` (zorunlu, 1),
  `contract_annex` (20), `comparison` (3), `olur` (3); yalnız PDF, 20 MB. Kaşe + imza yalnız
  `contract` ve `contract_annex`'e basılacak (Faz 2).
- İletişim Formu'nun sarı alanları (adres / telefon / web) kodda sabit: `CONTACT_FORM_FIXED`.

SQL: `sql/feature_rebv46_contract_cover_1_schema.sql`, `_2_steps.sql` (pozisyonlar job_code ile;
dev/prod kodları dosyada; prod pozisyonları kullanıcı onaylı 2026-12-10), `_3_attachments.sql`,
`_4_stamped_documents.sql` (Faz 2: `stamped_documents`, `stamp_signed_*`, `signed_cover_path`).

## Kaşe + imza ve arşiv (Faz 2)

1. **Genel Müdür adımı (`contract_stamp_sign`):** kaşe üstü kanvas imzası zorunlu (UI kanvasın
   arkasında şirketin kaşesini gösterir; API PNG data URL ister). Karar ucu kararı kaydetmeden
   ÖNCE `stampContractDocuments` çalıştırır (`lib/contract-cover/documents.ts`): İletişim Formu
   (kaşe kutusu sağ altta sabit, `CONTACT_FORM_STAMP_RATIO`) + sözleşme + eklerin HER sayfasının
   sağ altına şirket kaşesi + imza; kopyalar `request-documents/contract-cover/{requestId}/`.
   Sözleşme yoksa / PDF okunamıyorsa 400 ve onay verilmez. Vekaleten imzada kaşe altına
   "X adına vekaleten: Y". Revize sonrası yeniden imzada eski kopyalar silinir.
2. **COMPLETION'a giriş:** `buildContractPackage('approval')` → `pdf_path` = kapak + kaşeli
   belgeler + Mukayese + Olur (asistan kapağı buradan basar).
3. **Tamamlanınca:** `buildContractPackage('archive')` → YKB imzalı kapak taraması + kaşeli
   belgeler + Mukayese + Olur = tek arşiv (`{yyyy}/{mm}/{id}_archive.pdf`), tarama
   `signed_cover_path`'te, SharePoint'e arşiv gider.
4. Kaşeli belgeler detayda tek tek açılır: `/api/contract-cover/[id]/stamped/[index]`;
   İletişim Formu ucu GM'den sonra kaşeli kopyayı sunar.

Bilinen sınır: revize sorumlusu "doğrudan bana" modunda GM onayı taşınırsa ve talep sahibi ekleri
değiştirdiyse kaşeli kopyalar eski kalır (imza yeniden alınmadan yeniden basılamaz).

## Kod

- Sabitler / doğrulama / biçim: `lib/contract-cover/{constants,forms,display,api-config}.ts`
- API: `app/api/contract-cover` (İK onay formlarının ortak işleyicileri, `lib/hr-approval/api.ts`
  — `validate` kancası şirket + kaşe kontrolü için eklendi), İletişim Formu PDF'i
  `app/api/contract-cover/[id]/contact-form` (yetki `authorizePdfAccess`).
- Form: `app/contract-cover/new` (revize düzenleme `?edit=`), liste `app/contract-cover`.
- Onay ekranı: `components/contract-cover/stamp-duty-step-form.tsx` (2. adım), özet
  `contract-cover-summary.tsx` (onay + talep detayı).
- PDF: kapak `lib/pdf/contract-cover-pdf-template.tsx` (ana talep PDF'i), İletişim Formu
  `lib/pdf/contract-contact-form{,-pdf-template}.ts(x)` (ayrı belge; sağ altta kaşe/imza kutusu).

## Açık işler

- Tamamlanınca taramanın Hukuk Müşavirine bildirimi (asistan bildirimleriyle birlikte, Saadet
  Hanım'ın cevabına göre).
- **Saadet Hanım'dan bekleniyor:** sözleşme numarası kuralı, SharePoint klasörü
  (`folder-mapper.ts`'te geçici `Mali ve İdari İşler/Mali İşler/Sözleşmeler`), takvim kaydı ve
  asistan bildirimleri (REBV-46 comment 10820).
