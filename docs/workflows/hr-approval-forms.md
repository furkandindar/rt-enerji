# İşe Giriş / İşten Çıkış ONAY Formları

> **Workflow kodları:** `EMPLOYEE_ONBOARDING_APPROVAL` · `EMPLOYEE_SEPARATION_APPROVAL`
> **Kağıt karşılığı:** MİY-EK-03_11 İşe Giriş Onay Formu · MİY-EK-03_10 İşten Çıkış Onay Formu
> **Tarih:** 2026-11-09

Takip formlarıyla (`EMPLOYEE_ONBOARDING` / `EMPLOYEE_SEPARATION`, bkz. [onboarding.md](onboarding.md), [separation.md](separation.md)) **aynı şey değildir ve bağlı değildir**: onay formları ücret / hak ediş içerir, bu yüzden ayrı süreçtir (Takip formunu görenler maaşı görmesin). Takip formundan ön doldurma yoktur (İK kararı, 2026-11-07).

---

## 1. Görünürlük — ücret bilgisi kısıtlı (2026-12-03; önce 2026-11-20 içerik kısıtı)

**Güncel kural (şirket talebi, 2026-12-03, acil):** ücret bilgisini yalnız İnsan Kaynakları ve Genel Müdür (Bekir Bey) görür; formun **diğer kısımlarını onay zincirindekiler görür**. Ücret alanları ekranda "Gizli" yazar, form düzeni aynı kalır. Ek dosyalar (CV / ücret skalası, istifa dilekçesi / hesap tablosu) ve PDF ücret içerdiği için yalnız İK + Genel Müdür'e açıktır. Aday / çalışan adı Bekleyen Onaylar ve Onay Geçmişi listelerinde zincire de görünür.

| Kim? | Talebi görür / adımını işler | Ücret dışı alanlar | Ücret alanları, ekler, PDF |
|---|---|---|---|
| Talep sahibi (İK) | ✔ | ✔ | ✔ |
| İnsan Kaynakları birimi (`workflow_initiators`) | ✔ | ✔ | ✔ |
| Genel Müdür pozisyonu (`workflow_content_viewers`) | ✔ | ✔ | ✔ |
| Diğer onaycılar (Asistan, Hukuk Müşaviri) | ✔ | ✔ | ✘ — "Gizli" |
| `requests.view_all` (Admin) | ✔ | ✔ | ✘ |

- **Gizli alanlar.** İşe Giriş Onay: adayın son ücreti, ayrılan personelin son ücreti, ücret skala aralığı, önerilen net ücret, uygun görülen ücret. İşten Çıkış Onay: son maaş, hak ediş satırlarının TL karşılıkları, kesintiler, toplam.
- **Görünür alanlar.** Görünür alanlar bir **izin listesidir** (`lib/hr-approval/salary-visibility.ts`). Tabloya eklenen yeni kolon, listeye bilinçli olarak eklenene kadar zincire gizli kalır. Hak ediş satırlarının süresi (Gün/Ay/Yıl) görünür.
- **Mekanizma.** Detay tabloları RLS'te yine yalnız tam yetkililere açıktır; zincir tabloyu doğrudan okuyamaz.
  - Onay detayı (`GET /api/approvals/[id]`) ve talep detayı (`GET /api/my-requests/[id]`) satırı service role ile okur ve izin listesiyle süzer: `applyRestrictedContentView`, yanıtta `salary_hidden: true`. Böylece ücret değerleri tarayıcıya hiç gitmez.
  - Liste adları `lib/hr-approval/list-names.ts` ile tamamlanır.
  - Kod değişikliğidir; SQL yoktur.

Aşağıdaki bölüm 2026-11-20 kuralının (tüm içerik gizli) mekanizmasıdır; "içerik" yetkisi (ücret + ekler + PDF) aynı mekanizmayla belirlenmeye devam eder.

### 2026-11-20 — içerik kısıtlı süreç

Şirket kararı (2026-11-20, acil revize): formun **içeriğini** yalnız İnsan Kaynakları ekibi ve Genel Müdür (Bekir Bey) görür. Onay zincirindeki diğer kişiler (Asistan, Hukuk Müşaviri) ve admin kullanıcılar **talebi ve kendi onay adımını** görür, onaylar; içeriği (form alanları, ekler, PDF, anlık önizleme) göremez. Admin rolü içerik yetkisi vermez — Bekir Bey Genel Müdür pozisyonu sayesinde görür.

| Kim? | Talebi görür / adımını işler | İçeriği görür |
|---|---|---|
| Talep sahibi (İK) | ✔ | ✔ |
| İnsan Kaynakları birimi (`workflow_initiators`) | ✔ | ✔ |
| Genel Müdür pozisyonu (`workflow_content_viewers`) | ✔ | ✔ |
| Diğer onaycılar (Asistan, Hukuk Müşaviri) | ✔ | ✘ — "içerik gizli" notu |
| ORG_ADMIN | ✔ | ✘ |

Mekanizma (genel, ayarlanabilir — `sql/feature_content_restricted_workflows.sql`):
- `workflow_definitions.content_restricted = true` + içerik görebilecek ek pozisyon/birimler `workflow_content_viewers` tablosunda (GM satırı "Genel Müdür" adımının pozisyonundan türetildi; GM değişirse pozisyon aynı kalır).
- DB tek karar noktası: `public.can_view_request_content(request_id)` (SECURITY INVOKER) + `private.rls_content_viewer_workflow_ids()`.
- RLS: detay tabloları, `request_attachments` (`ra_select`), Storage talep PDF'i ("Users can view related request PDFs" — onaycı dalı).
- Kod: service role ile okuyan/sunan uçlar `lib/workflow/content-access.ts` ile süzer — onay detayı (`GET /api/approvals/[id]` redaksiyon + `content_hidden`), talep detayı, PDF uçları (`authorizePdfAccess`), ek listesi/indirme/önizleme. UI `content_hidden` ile not gösterir, PDF/önizleme düğmelerini gizler.
- E-posta: kişi/ücret bilgisi hiç yazılmaz ("Form İçeriği: Gizli…"); uygulama içi bildirimlerde zaten içerik yok.
- SharePoint: `İnsan Kaynakları/Birim Süreçleri/İşe Giriş Onay Formu` ve `.../İşten Çıkış Onay Formu` klasör izni **BT tarafından yalnız İK + Genel Müdür'e** daraltılmalı (adminler dahil değil).
- Kalıcı PDF service role ile render edilir (zincirin tüm parafları için); erişim indirmede kontrol edilir.

> Geçmiş: 2026-11-07'de admin'i dışlayan `is_confidential` denemesi kullanıcı kararıyla (2026-11-09) geri alınmıştı; 2026-11-20'de şirket içerik düzeyinde kısıtlama istedi — talep başlığı/onay akışı herkese açık kalır, yalnız içerik kapanır.

---

## 2. Onay zinciri (kağıttaki sıra)

**İşe Giriş Onay:** İK (talep sahibi) → Genel Müdür → Yönetici Asistanı Antalya → YKB tarama

**İşten Çıkış Onay:** İK (talep sahibi) → Hukuk Müşaviri → Genel Müdür → YKB tarama

| Adım | Onaycı | approver_type | action_type | form_section_key | phase |
|---|---|---|---|---|---|
| 1 | İnsan Kaynakları | `REQUESTER` | `FILL_AND_SIGN` | `request_info` | APPROVAL |
| 2–3 | Sabit pozisyonlar (yukarıdaki sıra) | `STATIC_POSITION` | `SIGN_ONLY` | — | APPROVAL |
| 4 | Yönetim Kurulu Başkanı | `REQUESTER` | `FILL_AND_SIGN` | `ykb_signed_pdf` | COMPLETION |

- Formun **tamamını İK doldurur**; onaycılar yalnız paraflar (SIGN_ONLY).
- YKB (Ramazan Taş) sistemde yok: PDF'teki ONAY kutusu ıslak imza içindir. İmzalanan kağıdı İK (fiziksel taramayı Burcu Hanım da yapabilir) tamamlama adımında yükler → `requests.pdf_path` taramaya döner (finans/muhasebe kapağıyla aynı desen). Yükleme yolu talep kimliğine bağlıdır ve onayda doğrulanır (`lib/storage/ykb-signed-pdf-path.ts`).
- SQL: `sql/feature_hr_approval_forms_2_schema.sql` → `_2b_steps.sql` → `_3_attachments.sql`.

---

## 3. Form alanları

### İşe Giriş Onay (`onboarding_approval_requests`)

| Alan | Sütun | Zorunlu |
|---|---|---|
| Şirket Unvanı (SGK kaydı olan; `companies` sözlüğünden) | `company_name` | ✅ |
| Proje Adı (fiilen çalışacağı proje/ofis) | `project_name` | ✅ |
| Adayın Adı Soyadı / Görev Unvanı | `candidate_name` / `candidate_title` | ✅ |
| İşe Başlama Tarihi | `start_date` (date) | ✅ |
| Personel Talep Nedeni (serbest metin) | `request_reason` | ✅ |
| Ayrılan Personelin Adı Soyadı / Son Ücreti | `replaced_employee_name` / `replaced_employee_last_salary` | — |
| Adayın Son Aldığı Ücret | `candidate_last_salary` | — |
| Bilgi Notu | `info_note` | — |
| Mevcut Ücret Skala Aralığı | `salary_scale_range` (metin) | — |
| Önerilen Ücret (Net) | `proposed_net_salary` | ✅ |
| Uygun Görülen Ücret | `approved_salary` | — |

### İşten Çıkış Onay (`separation_approval_requests`)

Üst bilgiler: `company_name`, `project_name`, `employee_name`, `employee_title`, `hire_date`, `separation_date` (≥ işe giriş), `separation_reason` (zorunlu), `last_salary` (opsiyonel).

Hak tablosu — satırlar tek kaynaktan: `lib/hr-approval/separation-entitlements.ts` (form, API ve PDF aynı listeyi kullanır). Her satır `<key>_period` (GÜN/AY/YIL, serbest metin: "5 Gün", "1 Yıl") + `<key>_amount` (TL):

`final_salary` Hakedilen Son Maaş · `severance` Kıdem Tazminat Hakkı · `notice` İhbar · `ugbt` UGBT Çalışmalarına Ait Hak · `overtime` Fazla Mesai · `weekend_work` Hafta Sonu Çalışması · `annual_leave` Yıllık İzin Bakiyesi · `deductions` Yapılacak Kesintiler

- Şirket alacaklıysa hak satırı **eksi** girilir (formda ve PDF'te kırmızı). Kesintiler pozitif girilir, toplamdan düşülür.
- **TOPLAM** = haklar − kesintiler (kuruş üzerinden). Formda otomatik hesaplanır; İK elle değiştirebilir (`total_is_manual = true`) ve "Otomatik hesaplamaya dön" ile geri alır. Sunucu toplamı her kayıtta yeniden hesaplar; elle girilen değer hesaplananla aynıysa elle sayılmaz. Detay ekranı elle girilen toplamın yanında hesaplananı da gösterir.

Ekler: 1. adımda opsiyonel slot (PDF/JPEG/PNG, 20 dosya, 20 MB).

---

## 4. Kod haritası

| Konu | Dosya |
|---|---|
| Doğrulama (client+server ortak) | `lib/hr-approval/forms.ts` |
| API (liste / oluştur / güncelle) | `lib/hr-approval/api.ts`, `api-config.ts`; rotalar `app/api/onboarding-approval`, `app/api/separation-approval` |
| Form sayfaları | `app/onboarding-approval/new`, `app/separation-approval/new` (+ `components/hr-approval/*`) |
| Liste sayfaları | `app/onboarding-approval`, `app/separation-approval` (`DepartmentProcessListPage`) |
| Detay özeti (onaycı + talep detayı) | `components/hr-approval/hr-approval-summary.tsx` |
| PDF | `lib/pdf/onboarding-approval-pdf-template.tsx`, `separation-approval-pdf-template.tsx`, ortak `hr-approval-form-shared.tsx` |

---

## 5. Devreye alma sırası

1. Prod SQL: `_2_schema` → `_2b_steps` → `_3_attachments` (yalnız ekleme; süreçler kapalı başlar).
2. Deploy.
3. Açma: `UPDATE workflow_definitions SET is_active = true WHERE code IN ('EMPLOYEE_ONBOARDING_APPROVAL','EMPLOYEE_SEPARATION_APPROVAL');`
4. BT: iki SharePoint klasörünün iznini İK'ya daralt.
