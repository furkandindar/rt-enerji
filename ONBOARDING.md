# RT Enerji — Proje Onboarding Dokümanı

> **Kimin için:** Projeye yeni katılan geliştirici **ve** kullandığı AI agent (Claude Code, Cursor vb.).
> **Nasıl kullanılır:** Önce baştan sona bir kez oku. AI agent kullanıyorsan bu dosyayı ve repo kökündeki `CLAUDE.md`'yi bağlama (context) ekle — `CLAUDE.md` agent'ın uyması gereken kuralların kısa özetidir, bu doküman ise tam resimdir.
> **Güncellik:** 2026-07-08 itibarıyla yazıldı. Sistemin genel anlatımı için ikinci durak: [docs/genel-bakis.md](docs/genel-bakis.md).

---

## 1. Bu sistem ne işe yarar?

RT Enerji'nin **kurumsal onay süreçleri + organizasyon yönetimi** platformu. İki ana yetenek:

1. **Onay süreçleri (workflow):** İzin, fazla mesai, harcama, maaş avansı, mukayese, görev, kaşe onayı, olur yazısı, onay kapağı, sözleşme kapağı vb. **18 süreç** dijital olarak yürütülür. Talep açılır → onay zincirinden geçer → süreç sonunda **imzalı/kaşeli PDF** üretilir → SharePoint'e otomatik arşivlenir.
2. **Organizasyon yönetimi:** Şirketler, birimler (hiyerarşik), pozisyonlar, çalışanlar ve **tarihçeli** pozisyon atamaları; ReactFlow ile org şeması.

**Durum:** Faz 1 **canlıda ve aktif kullanılıyor** (Haziran 2026'dan beri). Faz 2 (İK derinleşmesi: izin bakiyesi, zimmet, performans, mobil) tasarım aşamasında — özet: [docs/faz2-yonetici-ozeti.md](docs/faz2-yonetici-ozeti.md).

**Dil:** UI, kod yorumları ve dokümantasyon **Türkçe**; kod tanımlayıcıları (değişken/tablo/enum) İngilizce.

---

## 2. Teknoloji yığını

| Katman | Teknoloji |
|---|---|
| Frontend | **Next.js 16** (App Router) · **React 19** · TypeScript |
| UI | shadcn/ui (Radix) · Tailwind CSS v4 · lucide-react · sonner · motion |
| Form | react-hook-form + **Zod v4** |
| Backend | **Supabase** — PostgreSQL + Auth + Storage + Realtime (ayrı backend servisi yok; API = Next.js route handler'ları) |
| Kimlik | **Microsoft Azure / Entra ID SSO** (yalnızca `@rtenerji.com`; şifreli giriş YOK) |
| Entegrasyon | **Microsoft Graph** — e-posta, Outlook takvim, To-Do, SharePoint |
| Belge | `@react-pdf/renderer` (şablonlar) · `pdf-lib` (imza/kaşe/birleştirme) · ExcelJS/xlsx |
| Durum | Zustand (bildirimler) · React Context (kullanıcı) · URL query param (filtre/sayfalama) |
| Arka plan | pg_cron + pg_net (SharePoint retry — **yalnız prod'da**) |

---

## 3. Ortamlar — ⚠️ önce bunu oku

| Ortam | Supabase projesi | Ne var? |
|---|---|---|
| **dev** | `ghrfpfapklbswydmyutb` | Test verisi. Senin çalışma alanın. Şema prod ile birebir tutulur. |
| **prod** | `iiagqsbiexyukupkffwb` | **GERÇEK kullanıcılar, gerçek talepler, gerçek imzalar.** Vercel'de yayında. |

**Kurallar (pazarlıksız):**

1. Lokal `.env.local` **her zaman dev** projesine bağlanır. Prod anahtarları lokalde bulunmaz.
2. **Prod'a hiçbir koşulda yazma yapılmaz**; prod'u incelemek gerekiyorsa Furkan'la birlikte, read-only.
3. **Senin oturumlarında veritabanına yazma işlemi (INSERT/UPDATE/DELETE/DDL) yapılmaz** — dev'de bile. DB değişikliklerini Furkan'ın oturumundaki agent dev → prod sırasıyla uygular. (Ayrıntılı kural seti: [docs/workflows/README.md](docs/workflows/README.md) baş kısmı.)
4. Uygulama üzerinden (UI'dan talep açmak, onaylamak) dev DB'sine veri girmek serbest — test bunun için var.

**E-posta uyarısı:** Onay aksiyonları Microsoft Graph ile **gerçek e-posta** gönderir (`AZURE_MAIL_FROM` hesabından). `.env.local`'inde mail secret'ları varsa, dev'de onaycı olarak seçtiğin kişiye gerçekten mail gider. Test kullanıcıları dışında kimseyi onay zincirine sokma. Mail secret'ları sende yoksa e-posta bildirimi sessizce atlanır — bu bir hata değildir.

**SharePoint:** `SHAREPOINT_SYNC_ENABLED=false` iken senkron tamamen kapalıdır (killswitch). Cron retry altyapısı (pg_cron) yalnız prod'da kuruludur; lokalde PDF üretimi çalışır ama SharePoint'e gitmez — normaldir.

---

## 4. Lokal kurulum (adım adım)

**Gereksinimler:** Node.js 18+ (20 önerilir), npm, git.

```bash
git clone <repo-url>          # erişimi Furkan verir
cd rt-enerji-frontend
npm install
# .env.local dosyasını Furkan'dan hazır al, repo köküne koy
npm run dev                   # → http://localhost:3000
```

### `.env.local` değişkenleri

| Değişken | Ne işe yarar |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Dev** Supabase bağlantısı (tarayıcı + sunucu) |
| `SUPABASE_SERVICE_ROLE_KEY` | RLS'i aşan sunucu anahtarı (PDF üretimi, onay motoru). **Gizli — asla client koduna/loglara sızmasın** |
| `AZURE_TENANT_ID` / `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET` | Microsoft Graph app-only kimlik (mail, SharePoint) |
| `AZURE_MAIL_FROM` | Bildirim maillerinin gönderen hesabı |
| `NEXT_PUBLIC_APP_URL` | E-postalardaki bağlantıların taban URL'i (lokalde `http://localhost:3000`) |
| `SHAREPOINT_SITE_URL` / `SHAREPOINT_LIBRARY_NAME` / `SHAREPOINT_ROOT_FOLDER` | Arşiv hedefi |
| `SHAREPOINT_SYNC_ENABLED` | Killswitch — lokalde `false` tut |
| `SHAREPOINT_MAX_RETRY_ATTEMPTS` | Retry üst sınırı |
| `CRON_SECRET` | `/api/cron/*` uçlarının bearer token'ı |

### İlk giriş — bunlar yoksa uygulama "boş" görünür

Giriş **yalnızca Azure SSO** ile (`@rtenerji.com` hesabı şart; şifre formu yok). İlk girişte DB trigger'ı (`handle_auth_user_created`) otomatik bir `app_users` kaydı açar ve e-posta üzerinden `employees` tablosunda eşleşme arar:

- **E-posta eşleşen bir `employees` kaydı varsa** → `employee_id` otomatik bağlanır. ✅
- **Yoksa** → `employee_id` **kalıcı NULL** kalır (sonradan employee eklense bile geri bağlayan mekanizma yok). Kullanıcı giriş yapabilir ama talep açamaz, onay göremez. Bu bilinen bir boşluktur (bkz. §11).

**Bu yüzden sıralama önemli:** senin test hesabının e-postasıyla bir `employees` kaydı + aktif bir **pozisyon ataması** (`employee_positions`) **girişten önce** dev DB'de hazır olmalı. Pozisyon ataması olmazsa onay zinciri kurulamaz (birim amiri çözülemez).

> **Hazırlayan için kontrol listesi:** ① repo erişimi ② dev `.env.local` ③ `@rtenerji.com` test hesabı ④ dev DB'de aynı e-postayla `employees` kaydı ⑤ pozisyon ataması ⑥ rol kararı (`app_users.role`: test için önce `ORG_VIEWER`, sonra `ORG_ADMIN` denemesi).

İlk girişte bir **KVKK/gizlilik onayı** ekranı gelir — kabul etmeden uygulama açılmaz (`privacy_accepted_at`).

### Komutlar

```bash
npm run dev         # geliştirme sunucusu
npm run build       # production build (değişiklik sonrası kırmızı çizgi testi)
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
```

Husky pre-commit hook'u commit sırasında `eslint --fix` çalıştırır (lint-staged).

### Sık kurulum sorunları

- **Login sonrası tekrar login'e düşme** → Supabase dev projesinde Redirect URL olarak `http://localhost:3000/auth/callback` tanımlı olmalı (bkz. [docs/auth-setup.md](docs/auth-setup.md)).
- **Giriş oldu ama sidebar bomboş / talep açılmıyor** → `app_users.employee_id` NULL (yukarıdaki sıralama bozulmuş). Furkan'a söyle; düzeltme SQL ile yapılır.
- **Takvim/not widget'ları hata veriyor** → MS Graph delegated token'ı yok/expired; çıkış yapıp tekrar girmek çoğu zaman çözer. Kritik değil.
- **Telefondan yerel ağ üzerinden test** → `next.config.ts` `allowedDevOrigins` yaygın alt ağları kapsıyor; kendi alt ağın farklıysa ekle.

---

## 5. Repo haritası

```
rt-enerji-frontend/
├── proxy.ts                  # Next.js 16 middleware (middleware.ts'in yeni adı) — oturum tazeleme
│                             #   NOT: /api middleware dışındadır; her API route kendi auth'unu yapar
├── app/
│   ├── api/                  # TÜM backend uçları (aşağıda §7)
│   ├── auth/                 # login + /auth/callback (OAuth code exchange)
│   ├── <form>/new/           # 13 talep formu sayfası (düzenleme: /new?edit=<id>)
│   ├── my-requests/          # Taleplerim (+ [id] detay)   ─┐
│   ├── approvals/            # Bekleyen Onaylar + history  ─┤ herkese açık ekranlar
│   ├── notifications/ profile/ org-chart/                  ─┘
│   ├── employees/ positions/ position-assignments/
│   │   organizational-units/ # organizasyon CRUD — `org.manage` (Admin, Yönetici; layout'ta AdminPageWrapper)
│   ├── workflow-definitions/ # süreç tanımları / adımlar / onaycılar — `workflows.view`; salt okunur, sabit pozisyonu yalnız `workflows.manage` (Admin) düzenler (veri: lib/workflow/config-overview.ts)
│   └── (dictionaries)/       # companies, unit-types, position-types, grade-levels — `org.manage`
├── components/
│   ├── ui/                   # shadcn/ui primitifleri
│   ├── approvals/            # onay detayı + her form tipine bir *-details.tsx
│   ├── my-requests/          # talep detayı + yaşam döngüsü aksiyonları
│   ├── app-shell.tsx app-sidebar.tsx nav-*.tsx admin-page-wrapper.tsx
│   └── signature-*.tsx stamp-position-picker.tsx attachment-uploader.tsx ...
├── lib/
│   ├── supabase/             # 3 client: client(tarayıcı) / server(SSR-cookie) / service-role(RLS bypass)
│   ├── workflow/             # ⭐ MOTOR: workflow-service, lifecycle, notification-service, types, route-map
│   ├── approvals/            # onay UI veri katmanı: types, constants (TR etiketler), use-approvals hook
│   ├── my-requests/          # performans-kritik select tanımları (tip-farkındalıklı 2 aşamalı fetch)
│   ├── pdf/                  # generate-request-pdf + 13 form şablonu + stamp-pdf + file-naming
│   ├── signature/ stamp-position/ storage/
│   ├── msgraph/              # Graph client'ları (app-only + delegated), sharepoint, calendar, todo
│   ├── sharepoint/           # arşiv hattı: enqueue → upload → retry-worker, folder-mapper
│   ├── email/                # HTML mail şablonu + içerik kurucular
│   ├── contexts/ stores/     # UserContext, Zustand notification store
│   ├── timezone.ts           # ⭐ Europe/Istanbul dönüşüm helper'ları — tarihlerde TEK kapı
│   └── database.types.ts     # Supabase'ten üretilen tipler — ŞEMANIN GÜNCEL GERÇEĞİ
├── sql/                      # elle uygulanan migration/feature scriptleri (migration runner YOK)
├── dev_schema.sql            # Nisan 2026 sonu şema SNAPSHOT'ı — okumaya iyi ama GÜNCEL DEĞİL
├── docs/                     # konu dokümanları (bkz. §13)
└── hooks/                    # use-mobile, use-notification-subscription (Realtime)
```

---

## 6. Sistem nasıl çalışır — çekirdek kavramlar

### 6.1 Kimlik ve yetki (4 katman)

```
proxy.ts (oturum yoksa /auth/login'e yönlendir)
  → UserContext + PrivacyConsentGuard (client kabuk)
    → AdminPageWrapper (admin sayfa guard'ı) + sidebar'ın role göre filtrelenmesi
      → API route içi kontroller (getUser + canStartWorkflow / canEditRequest / authorizePdfAccess)
        → RLS (Postgres satır güvenliği) — SON SAVUNMA HATTI
```

- **Roller** (`app_users.role`, yetki izne bağlı — `role_permissions`): `ORG_ADMIN` **Admin** (her şey: tüm süreçleri başlatır ve görür, org yönetimi, takılan talepler için kurtarma, rol atama), `ORG_MANAGER` **Yönetici** (Admin'in tüm yetkileri, tek fark tüm talepleri görmez: kendi biriminin talepleri + zincirinde olduğu talepler; görebildiği taleplere müdahale eder; rol atar ama Admin veremez), `ORG_IT` **Bilgi İşlem Uzmanı** (SharePoint araçları + süreç tanımlarını görme), `ORG_VIEWER` **Kullanıcı** (varsayılan: kendi talepleri + üzerine atanan onaylar). **Müdür** rol değil: aktif birim amiri pozisyonu olan kişi birimi + alt birimlerindeki talepleri salt okunur görür (`/team-requests`; Yönetici de aynı ekranda yalnız kendi birimini görür). Matris: `/users` ekranı.
- **Kullanıcı ↔ çalışan:** `app_users.id` = Supabase auth id; `app_users.employee_id` → `employees`. İş mantığının tamamı `employee_id` üzerinden döner (`get_current_employee_id()` RLS helper'ı).
- **RLS temel deseni:** *talep sahibi VEYA o talebin onaycısı VEYA `requests.view_all` VEYA Müdür kapsamı*. Sözlük/organizasyon tablolarında: herkes okur, yalnız `org.manage` yazar. Politika rol adı değil izin sorar: `( SELECT private.has_permission('<izin>') )`.
- **`service-role` client** RLS'i aşar; yalnızca sunucuda, kimlik doğrulaması yapıldıktan sonra kullanılır (onay motorunun tüm satırları görmesi, PDF üretimi, MS token deposu). Yeni kod yazarken önce RLS'li client dene; service-role'e geçiş bilinçli bir karar olmalı.

### 6.2 Veri modeli — "hub-and-spoke"

Her talep merkezde **tek bir `requests` satırı**dır:

```
workflow_definitions (şablon) ──< workflow_steps (sıralı adımlar; koşul, faz, onaycı tipi)
        │
requests (MERKEZ: status, current_step, current_revision_cycle, pdf_path)
        ├──< request_approvals   (her adım × her onaycı × her revizyon döngüsü = 1 satır; denetim izi)
        ├──1:1 tipe özel detay tablosu (leave_requests / expense_requests / mukayese_* / ...)
        └──< request_attachments (yüklenen ekler)
```

- ~40 public tablo. Organizasyon tarafı: `companies`, `organizational_units` (self-referans ağaç), `positions` (`is_unit_head`, `reports_to_position_id`), `employees`, `employee_positions` (tarih aralıklı atamalar).
- **Şemanın güncel gerçeği `lib/database.types.ts`** — `dev_schema.sql`/`prod_schema.sql` Nisan sonu snapshot'ıdır ve sonraki migration'ları (revision cycle, YEKA_1/2 enum'ları, view'lar) içermez.
- `sql/` klasörü elle uygulanan scriptlerin kronolojik arşividir; **otomatik migration runner yok**.

### 6.3 Workflow motoru (`lib/workflow/`)

Bir adımın (`workflow_steps`) dört önemli özelliği:

| Alan | Değerler | Anlamı |
|---|---|---|
| `approver_type` | `REQUESTER` | Talep edenin imza adımı — **otomatik onaylanır**, gerçek karar değildir |
| | `UNIT_HEAD` | Talep sahibinin birim amiri. Kişi kendisi amirse **üst birime tırmanır** (`determineUnitHeadApprover`, max 10 seviye; tepede kimse yoksa self-approval) |
| | `STATIC_POSITION` | Sabit pozisyonu dolduran aktif kişi (örn. Muhasebe Müdürü) |
| | `DYNAMIC_USER_LIST` | Talep açılırken seçilen "ilgili kişiler" — her kişi ayrı onay satırı (Olur'da ayrıca GM'in "Onaycı Ekle" ile eklediği kişiler) |
| `action_type` | `FILL_AND_SIGN` / `SIGN_ONLY` | Alan doldurup imzalar / sadece imzalar. **SIGN_ONLY inceliği:** aynı kişi zincirin ilerisinde tekrar imzalayacaksa o satırlar karar anında otomatik onaylanır |
| `phase` | `APPROVAL` / `COMPLETION` | Normal onay / onaylar bittikten sonraki tamamlama fazı (örn. görev dönüşü özet girme) |
| `condition` | `{field, value}` JSON | Koşul tutmazsa adım **tamamen atlanır** — satır hiç açılmaz (örn. avans istenmediyse muhasebe adımı yok) |

**Akış:** Talep gönderilince `createApprovalChain()` şablon adımlarını okur, koşulları değerlendirir, onaycıları çözer, `request_approvals` satırlarını açar; ilk bekleyen adım `current_step` olur. Karar motoru **`PATCH /api/approvals/[id]`** dosyasıdır (`app/api/approvals/[id]/route.ts`, ~1000 satır — sistemin kalbi): sıra kontrolü ("Not your turn"), revizyon döngüsü kontrolü, statü guard'ı (terminal talep ezilemez), FILL_AND_SIGN yan etkileri (İK alanları, checklist'ler, YKB imzalı PDF), reddetme/onaylama dallanmaları ve zincir ilerletme burada.

**Kim başlatabilir:** `canStartWorkflow()` — `workflows.start_any` (Admin) her şeyi; kısıtlı (`is_restricted`) süreçlerde pozisyon/birim `workflow_initiators` kurallarıyla eşleşmeli. Sidebar bu listeye göre öğe gizler.

**Vekalet (Faz B, 2026-09):** Onaycı izindeyken tanımladığı vekil onun PENDING satırlarını işler; satır taşınmaz, yetki işlem anında DB'deki `can_act_on_approval()` ile çözülür (RLS + view + route aynı kaynak: `lib/workflow/delegation.ts`). İşlemi yapan `request_approvals.acted_by_employee_id`'ye yazılır; PDF'te vekilin kendi imzası + "Vekaleten" etiketi çıkar (kaşeli belgede kaşenin altında "X adına vekaleten: Y"). Kapsam: İK onay formları hariç tüm süreçler (`DELEGATION_EXCLUDED_WORKFLOW_CODES`); bir vekâlet birden fazla belge türünü kapsar (`group_id`). Vekâleti yalnız Genel Müdür + admin (`delegations.manage_all`) tanımlar (REBV-51). Talebe erişim (PDF/ek/kaşe rotaları) `hasApproverAccessToRequest()`; form detay tablolarının RLS'i `private.rls_approver_request_ids()`. **Route yazarken `approver_employee_id === ben` karşılaştırması yapma — `resolveActingRights()` kullan.** Detay: `docs/workflows/README.md` → Vekalet.

### 6.4 Talep yaşam döngüsü (v5)

```
DRAFT → PENDING → (REVISION_REQUESTED ⇄ PENDING) → APPROVED               (tamamlama fazı yoksa)
                                                  → AWAITING_COMPLETION → COMPLETED
        PENDING → REJECTED | CANCELLED             DRAFT ← geri çekme (gerçek imza atılmadıysa)
```

TR etiketleri `lib/approvals/constants.ts`'te (Taslak/Beklemede/Onaylandı/…). Süreç-bazlı etiket override'ı vardır (örn. travel'da `AWAITING_COMPLETION` = "Görev Dönüşü Bekleniyor").

**Revizyon döngüsü:** "Düzeltme iste / geri çek / yeniden gönder" akışlarında `current_revision_cycle` artar ve zincir yeniden kurulur; **eski döngü satırları denetim için silinmez**. Bu yüzden onay verisi okuyan HER sorgu/PDF/e-posta güncel döngüye filtrelenmelidir — filtrelemeyi unutmak klasik bug kaynağıdır.

**Revize sorumlusu:** revizeyi isteyen talebi talep sahibine (bugünkü akış) ya da önceki bir adıma gönderebilir. Ara adımda yeni tur hemen açılır ve önceki onaylar yeni tura **taşınır** (`request_approvals.carried_over_from_id` dolu, `APPROVED`, orijinal tarih/imza). Aktif turda onaylı görünen her satır o turda verilmiş karar değildir: "kim, ne zaman karar verdi" sorusunda taşınan satırları ele (Süreç Logu ve `v_user_approval_history` öyle yapar). Detay: `docs/v5-workflow-engine-lifecycle.md` §2.5.

### 6.5 Belge hattı

Onay/red/tamamlanma/iptal → `generateRequestPDF()` (form tipine özel @react-pdf şablonu) → imzalar işlenir (font tabanlı `signature_text`+`signature_font` veya çizim PNG'si) → ekler PDF'e birleştirilir → Supabase Storage `request-documents` bucket'ına yüklenir → SharePoint kuyruğuna düşer (`sharepoint_sync_queue`, prod'da 5 dk'lık cron retry). **Yalnız terminal statüler (APPROVED/COMPLETED/REJECTED/CANCELLED) arşivlenir**; hedef yol enqueue anında dondurulur, sonuç değişirse eski SharePoint kopyası yeni yükleme başarılı olduktan sonra otomatik silinir. Arşiv yapısı organizasyon şemasını izler: `{ROOT}/Departman/Birim/Form Tipi/Sonuç/Yıl/Ay` — birim talep edenin sonuçlanma anındaki biriminden çözülür (`UNIT_ARCHIVE_BASES`, `lib/sharepoint/folder-mapper.ts`); onay kapakları ve İK formları birimden bağımsız sabit `Birim Süreçleri` klasörlerine gider. Dosya adı `AD-SOYAD_YYYY-AA-GG_DEPTKOD_DEPARTMAN_TALEPNO[_TÜR]_DURUM.pdf` (TÜR yalnız izinlerde: `YILLIK-IZIN`/`KISA-IZIN`); uygulama içi indirme adları eski `KOD_YYYYAAGG_TALEPNO_AD-SOYAD_DURUM.pdf` formatında kalır ([docs/dosya-isimlendirme-standardi.md](docs/dosya-isimlendirme-standardi.md)). Boş ağaç `POST /api/admin/sharepoint-provision` (`integrations.manage`) ile önceden açılır, geçiş dönemi belgeleri `POST /api/admin/sharepoint-migrate` ile taşınır; klasör izinlerini BT SharePoint'te elle verir ([docs/sharepoint-arsiv-izin-rehberi.md](docs/sharepoint-arsiv-izin-rehberi.md)).

Kaşe süreci (`STAMP_APPROVAL`) farklıdır: kullanıcı PDF yükler, kaşe pozisyonu seçer (hazır 5 konum veya sayfa-bazlı özel konum), onay sonunda `stampPDF()` kaşeyi + imzayı basar.

### 6.6 Bildirimler

- **Uygulama içi:** `notifications` tablosu + Supabase **Realtime** aboneliği (zil ikonu; Zustand store).
- **E-posta:** Graph `sendMail` ile renk kodlu HTML şablon; onay zinciri durumu + CTA linki içerir.
- **Vekalet:** "onay bekliyor" bildirimi, onaycının aktif vekili varsa vekile de gider (`(X adına vekaleten)` notuyla); vekil atama/iptal için `DELEGATION_ASSIGNED` / `DELEGATION_CANCELLED` tipleri.

---

## 7. Süreç kataloğu (18 süreç)

| Workflow kodu | Form | Rota | Erişim |
|---|---|---|---|
| `ANNUAL_LEAVE` | Yıllık İzin | `/leave-requests/new` | Herkes |
| `SHORT_LEAVE` | Kısa Süreli İzin Talep Formu | `/leave-requests/new` (tip seçimi) | Herkes |
| `REMOTE_WORK` | Uzaktan Çalışma Talep Formu (izin altyapısı, `leave_type = REMOTE_WORK`; İK adımında zorunlu yönerge eki) | `/remote-work/new` | Herkes |
| `SALARY_ADVANCE` | Maaş Avans Talebi | `/salary-advance/new` | Herkes |
| `TRAVEL_ASSIGNMENT` | Şehir İçi/Dışı Görev Formu | `/travel-assignment/new` | Herkes |
| `REQUEST_FORM` | Talep Formu (mutfak/kırtasiye/diğer) | `/request-form/new` | Herkes |
| `STAMP_APPROVAL` | Kaşeli Belge Onayı | `/stamp-approval/new` | Herkes |
| `APPROVAL_LETTER` | Olur Yazısı | `/approval-letter/new` | Herkes |
| `COMPARISON_FORM` | Mukayese Formu (tedarikçi fiyat matrisi) | `/comparison-form/new` | Herkes |
| `EXPENSE_FORM` | Harcama Formu | `/expense-form/new` | Herkes |
| `OVERTIME` | Fazla Mesai | `/overtime/new` | Kısıtlı — İK |
| `EMPLOYEE_ONBOARDING` | İşe Giriş Takip | `/onboarding/new` | Kısıtlı — İK |
| `EMPLOYEE_SEPARATION` | İşten Çıkış Takip | `/separation/new` | Kısıtlı — İK |
| `EMPLOYEE_ONBOARDING_APPROVAL` | İşe Giriş Onay (ücret) | `/onboarding-approval/new` | Kısıtlı — İK (maaş içerir) |
| `EMPLOYEE_SEPARATION_APPROVAL` | İşten Çıkış Onay (hak ediş) | `/separation-approval/new` | Kısıtlı — İK (maaş içerir) |
| `FINANCE_APPROVAL_COVER` | Onay Kapağı (Finans) | `/finance-approval-cover/new` | Kısıtlı — Finans |
| `ACCOUNTING_APPROVAL_COVER` | Onay Kapağı (Muhasebe) | `/accounting-approval-cover/new` | Kısıtlı — Muhasebe |
| `CONTRACT_COVER` | Sözleşme Kapağı + İletişim Formu (GM kaşe + imza, YKB taraması, birleşik arşiv) | `/contract-cover/new` | Kısıtlı — Hukuk Müşavirliği |

Süreç → onay zinciri eşlemelerinin insan-okur tam listesi: [docs/surec-bilgileri-prod.md](docs/surec-bilgileri-prod.md). Kod → rota eşlemesi: `lib/workflow/route-map.ts`.

---

## 8. Konvansiyonlar ve altın kurallar

1. **Tarih/saat:** DB'de her `timestamptz` **gerçek UTC**; gösterim her zaman **Europe/Istanbul**. Dönüşüm YALNIZCA `lib/timezone.ts` helper'larıyla yapılır (`istanbulInputToTimestamptz`, `formatTrDateTime` vb.). Salt `date` tipindeki kolonlara timezone dönüşümü **uygulanmaz**.
2. **Revizyon döngüsü filtresi:** Onay satırı okuyan her sorgu `revision_cycle = requests.current_revision_cycle` filtresi ister; eski döngüler yalnız denetim/aktivite logu içindir.
3. **Şema gerçeği:** enum/tablo/tip bakarken `lib/database.types.ts` esas alınır. Tipleri yenilemek: `npx supabase gen types typescript --project-id <dev-id> > lib/database.types.ts`.
4. **Önce RLS'li client:** Server Component/route'ta `lib/supabase/server`; tarayıcıda `lib/supabase/client`; `service-role` yalnızca gerekçeli durumda.
5. **Performans deseni:** Liste uçları hafif select (`server-selects.ts`), detay uçları tip-farkındalıklı iki aşamalı fetch kullanır (13 join'i aynı anda yapmak statement timeout'a yol açıyordu). Yeni liste/detay eklerken bu deseni koru.
6. **SQL değişiklikleri:** `sql/` klasörüne açıklayıcı isimle dosya eklenir (`feature_*`, `fix_*`, `security_*`), başına sorunu/çözümü anlatan yorum bloğu yazılır; **çalıştırmayı insan yapar**. View değiştirirken `WITH (security_invoker = on)` açıkça tekrarlanmalı (yoksa RLS bypass olur — dosyalardaki uyarıları oku).
7. **Kod stili:** Mevcut dosyalardaki desenleri takip et; UI metinleri Türkçe; commit öncesi `npm run lint && npm run typecheck`.

---

## 9. Keşif ve test rehberi

Sistemi tanımanın en iyi yolu uçtan uca senaryolar koşmak (hepsi dev'de serbest):

1. **Basit zincir:** Yıllık izin talebi aç → gönder → talep `PENDING`, ilk gerçek onaycıda. `/my-requests`'ten detayına, onay zincirine, canlı PDF önizlemesine bak.
2. **Onaycı tarafı:** Onaycı olduğun bir talepte `/approvals` kuyruğundan detaya gir → onayla/reddet → statü değişimini, bildirimi ve PDF'i gözle.
3. **Yaşam döngüsü:** Bir talebi imza düşmeden **geri çek** (DRAFT'a döner) → düzenle → yeniden gönder. Onaycıyken **düzeltme iste** → talep sahibi düzeltip yeniden göndersin → aktivite logunda eski döngünün korunduğunu gör.
4. **Koşullu adım:** Görev formunu (travel) *avans istemeden* aç → muhasebe adımının zincirde hiç oluşmadığını gör; avanslı aç → adımın geldiğini gör.
5. **İki fazlı süreç:** Görev formunu sonuna kadar onaylat → `AWAITING_COMPLETION` ("Görev Dönüşü Bekleniyor") → talep eden görev özetini girip tamamlasın → `COMPLETED` + final PDF.
6. **SIGN_ONLY oto-onay:** Aynı kişinin zincirde iki imza adımı olduğu bir süreçte, ilk kararıyla sonraki imzasının otomatik atıldığını gör.
7. **Kaşe:** `STAMP_APPROVAL` ile bir PDF yükle, sayfa-bazlı özel konum seç, onay sonrası kaşeli çıktıyı inceleyip konumu doğrula.
8. **Rol farkı:** `ORG_VIEWER` iken admin sayfalarının (çalışanlar, sözlükler) hem menüden gizlendiğini hem doğrudan URL'de "Erişim Engellendi" verdiğini; API'ye doğrudan istekte RLS'in yazmayı reddettiğini doğrula.
9. **Kısıtlı süreç:** İK biriminde olmayan kullanıcıyla `/overtime`'a gitmeyi dene (403/gizli olmalı).
10. **Organizasyon:** (Admin ile) çalışan ekle → pozisyon ata → org şemasında görünmesini ve `UNIT_HEAD` çözümlemesinin yeni yapıya uymasını izle.

**Hata bulursan:** ekran görüntüsü + talep no (`2026-XXXXXX`) + beklenen/gerçekleşen davranış — Furkan'a ilet. Dev DB'de başkalarının test verisi de var; sadece kendi açtığın talepler üzerinde yıkıcı aksiyon al.

---

## 10. Süreç incelikleri (bilmezsen kafan karışır)

- **`REQUESTER` adımı gerçek karar değildir** — gönderim anında otomatik onaylanır; "geri çekilebilir mi" hesabında ve onay geçmişinde sayılmaz.
- **Onay kuyruğu view'ları:** `/approvals` sayfaları `v_user_pending_approvals` / `v_user_approval_history` view'larından beslenir (server-side pagination). Kuyruk mantığını değiştirmek = view'ı değiştirmek.
- **YKB imza adımı:** Onay kapağı süreçlerinde son tamamlama adımı, asistanın yüklediği **ıslak imzalı taranmış PDF**'tir (`form_section_key = 'ykb_signed_pdf'`); PDF'te onaycı adı her zaman "RAMAZAN TAŞ" gösterilir ve yüklenen tarama final PDF'in yerine geçer (yeniden üretilip ezilmez).
- **Talep no** `YYYY-NNNNNN` formatındadır (örn. `2026-000142`) ve SharePoint dosya adında kullanılır.
- **`/requests/[id]` vs `/my-requests/[id]`:** aynı detay bileşeni, farklı geri-dönüş hedefi (bildirim linkleri `/requests/[id]` kullanır).
- **Cookie inceltme:** Azure callback sonrası MS token'ları çerezden çıkarılıp `user_ms_tokens` tablosuna taşınır (Vercel HTTP/2 header limiti). `proxy.ts`'in `/api`'yi middleware dışında bırakması da aynı hikayenin devamıdır (`ERR_HTTP2_PROTOCOL_ERROR` fix'i) — **bu ikisini "sadeleştirme" diye geri alma.**

---

## 11. Bilinen konular ve yakın geçmiş düzeltmeler

| Tarih | Konu | Durum |
|---|---|---|
| — | **`app_users.employee_id` boşluğu:** çalışan kaydı olmadan giriş yapan kullanıcının `employee_id`'si NULL kalır; sonradan employee eklenince otomatik bağlanmaz (tek yönlü trigger). | **Açık.** Çözüm manuel SQL. Test hesabı kurulumunda sıralamaya dikkat (§4). |
| 2026-06-15 | **Koşullu adım fix'i:** koşulu sağlanmayan adım artık tamamen atlanıyor. Fix öncesi bu adımlar `APPROVED` yazılıp **sahte onaycı/imza** üretiyordu ("kendi kendine onaylandı" şikayeti). | Fix canlıda. Fix öncesi 4 travel talebinde sahte satırlar duruyor (bilinçli) — eski kayıtlarda görürsen şaşırma. |
| 2026-06-28 | **CANCELLED→REJECTED ezilmesi:** iptal edilen talebin bekleyen completion satırı onaycı kuyruğunda kalıp reddedilince statüyü eziyordu (talep 2026-000049). Karar route'una statü guard'ı + view'a canlı-talep filtresi eklendi; iptal yetkisi faz-bazlı oldu (imza düştükten sonra yalnız admin iptal edebilir). | Fix canlıda (kod + view, dev+prod doğrulandı). 2 tarihi bozuk kayıt bilinçli bırakıldı. |
| 2026-07-05 | **Görev tamamlama devri:** travel'ın son adımını artık asistan değil **göreve giden kişi** dolduruyor (+ zorunlu görev özeti). | Canlıda. Değişiklik öncesi bekleyen eski talepler bilinçli olarak eski davranışta. |
| 2026-07-08 | **`app_users` self-escalation kapatıldı:** kullanıcılar kendi `role`'lerini `ORG_ADMIN` yapabiliyordu (RLS satır bazlı olduğundan kolon korumasızdı). Tablo-geneli UPDATE yetkisi kaldırıldı; `authenticated` yalnız `privacy_accepted_at` kolonunu güncelleyebilir. | Uygulandı (dev+prod doğrulandı). `sql/security_app_users_update_column_lockdown.sql` |
| 2026-07-08 | **PDF erişimi:** 3 PDF rotasına ORG_ADMIN muafiyeti eklendi (admin her talebin PDF'ini görebilir — `authorize-pdf-access.ts`). | Canlıda. |
| 2026-09-05 | **Kapak tamamlama adımı talep edene:** Finans + Muhasebe Onay Kapağı'nın YKB imzalı tarama yükleme adımı (COMPLETION) `STATIC_POSITION` (müdür) yerine `REQUESTER` oldu — müdür izindeyken 30 talep takılmıştı. Config-only (`sql/feature_cover_completion_by_requester.sql`); yalnız yeni/yeniden gönderilen talepler. | Canlıda (dev+prod). Eski bekleyen talepler bilinçli olarak müdürde. |
| 2026-09-05 | **Vekalet sistemi (Faz B):** `approval_delegations` + `acted_by_employee_id` + `can_act_on_approval()`; profil kartı, admin sayfası, PDF "Vekaleten" etiketi. Kapsam yalnız Finans Onay Kapağı. | Prod'da (`sql/feature_approval_delegation_v1.sql` + `_v1b`); kapsam REBV-51 ile genişledi (2026-12-05). Plan: `docs/onay-havuzu-ve-vekalet-plan.md` |
| 2026-09-06 | **Süreç Tanımları ekranı (`/workflow-definitions`):** ORG_ADMIN için süreçler, adımlar, onaycı kuralları ve sabit pozisyonların bugünkü sahipleri + Birim Amirleri tablosu (UNIT_HEAD çözümlemesi). Motorun kuralına göre yapılandırma uyarıları (boş pozisyon, çift atama, pasif çalışan). **Salt okunur** — düzenleme Faz 2'de; hâlâ SQL ile yapılır. | Dev'de; kod-only, DB değişikliği yok. |
| 2026-09-27 | **Revize → Düzenle tüm formlarda:** Finans/Muhasebe Onay Kapağı, Olur Yazısı, Kaşeli Belge ve İşe Giriş'te "Düzenle" yoktu (`route-map` + `?edit=` + PATCH eksikti; prod'da 75 talep revizede takılıydı). 5 forma edit modu + `PATCH /api/<form>/[id]` eklendi; tüm formlarda revize açıklaması bandı (`revision-notice.tsx`) ve edit modunda anında ek yükle/sil (`request-edit-attachments.tsx`). Kaşeli'de PDF değiştirilebilir (eski orijinal Storage'da kalır). | Kod-only, DB değişikliği yok; deploy bekliyor. |
| 2026-09-28 | **Olur — ek onaycı:** Genel Müdür (Genel Koordinatör adımı, `workflow_steps.can_add_extra_approvers`) sırası gelince "Onaycı Ekle" ile zincire zorunlu onaycı ekler: belge değişmeden mevcut tura (DIRECT) ya da revizeyle birlikte yeni tura (REVISION). Eklenenler `request_extra_approvers`'ta kilitli, her turda GM'in hemen önünde. Talep sahibi de Olur'da opsiyonel "Ek Onaycılar" seçebilir. | SQL + Table Editor (dev+prod) uygulandı; Faz 1 backend canlıda, arayüz deploy bekliyor. `sql/feature_olur_extra_approvers.sql`, `docs/workflows/README.md` → Ek Onaycı |
| 2026-10-18 | **Revize Açıklaması:** revize sonrası düzenleme ekranında talep sahibi yaptığı değişikliği opsiyonel bir notla açıklar. Not yeni turun ilk REQUESTER satırının `comment`'ine yazılır (onaycının revize notu önceki turda ayrı kalır); Süreç Logu'nda, onaycı/talep detayındaki bantta ve onaycıya giden e-postada görünür, PDF'e girmez (merkezi filtre). Tüm 14 süreçte (12 düzenleme ekranı). | Kod-only, DB değişikliği yok; deploy bekliyor. |
| 2026-10-18 | **Bildirim e-postası RLS düzeltmesi:** kısıtlı süreçlerde (Finans/Muhasebe Kapağı, İşe Giriş/Çıkış, Fazla Mesai) onay sonrası sıradaki onaycıya giden e-posta "Adım 3/1" gösteriyor, "Sıradaki" boş kalıyor ve link talebe değil genel listeye gidiyordu (bağlam onaycının RLS'li oturumuyla kuruluyordu). Bağlam artık service-role salt-okuma ile kuruluyor. | Kod-only; deploy bekliyor. |
| 2026-10-18 | **@mention bildirimi:** onay/red/revize notunda ve Revize Açıklaması'nda "@" yazınca talebi zaten görebilen kişiler listelenir; seçilen kişiye uygulama içi bildirim + e-posta gider (yetki modeli değişmez, `employees_who_can_view_request` = `requests_select` karşılığı). Kayıt `request_mentions`; anma işlemi `after()` ile kararı bloklamaz. Kod: `lib/workflow/mentions*.ts`, `components/mentions/mention-textarea.tsx`. | **ÖNCE SQL** (`sql/feature_request_mentions_1_notification_type.sql` tek başına → `_2_schema.sql`; dev → prod) **SONRA deploy**. |
| 2026-10-25 | **Revize sorumlusu:** revizeyi isteyen talebi talep sahibi yerine önceki bir adıma gönderebilir (İşe Giriş/Çıkış'ta her revize zinciri baştan sarıyordu). Ara adımda yeni tur hemen açılır, önceki onaylar taşınır; "düzeltme sonrası" modu revizeyi isteyen seçer: aradaki adımlar yeniden onaylasın (varsayılan) / doğrudan bana dönsün. Talep sahibi + varsayılan mod = eski davranış. Kod: `lib/workflow/revision-target.ts`, `lifecycle.ts` (`rewindApprovalChain`), `components/approvals/revision-request-dialog.tsx`. | **ÖNCE SQL** (`sql/feature_revision_target_step.sql`; dev uygulandı → prod) **SONRA deploy**. |
| 2026-10-31 | **Talep oluştururken yetim kayıt kalmıyor:** onay zinciri artık talep kaydından ÖNCE çözülüyor (`resolveApprovalChain` → `insertApprovalChain`); onaycısı bulunamayan adımda kullanıcı Türkçe neden görür (422) ve hiç kayıt oluşmaz. Eskiden RLS'li rollback sessizce 0 satır silip talebi PENDING + onaysız bırakıyordu (2026-001990). Sonraki hatalarda `rollbackCreatedRequest` (service role). Kod: `lib/workflow/request-creation.ts`. | Kod-only; deploy bekliyor. |
| 2026-10-31 | **Süreç Tanımları'ndan pozisyon değiştirme (Faz 2a):** ORG_ADMIN sabit pozisyonlu adımın pozisyonunu (ve istenirse adım adını) panelden değiştirir; boş / çift atamalı / pasif çalışanlı pozisyon seçilemez (`lib/workflow/step-position-rules.ts`, motorla aynı kural). Yalnız yeni talepleri etkiler; bekleyenler mevcut onaycıda kalır (pencere sayısını gösterir). Her değişikliği (Table Editor dahil) DB trigger'ı `workflow_step_changes`'e yazar; kartta "Son değişiklik". API: `PATCH /api/workflow-steps/[id]`. | SQL (`sql/feature_workflow_step_change_log.sql`) dev → prod, sonra deploy (kod tablo yokken de çalışır). |
| 2026-10-31 | **İşe Giriş / İşten Çıkış PDF'i tek sayfa:** imza bandı 2. sayfaya bölünüyordu (2026-001706). Başlık bandı küçültüldü, alt onay kutularında yalnız ad + imza (pozisyon/tarih yok), checklist satırı 20→18, bant `wrap={false}`. Şablonlarda `density: 'normal' \| 'compact'`; `generate-request-pdf.ts` normal render >1 sayfaysa compact ile yeniden render eder. Kayıtlı eski PDF'ler değişmez (yeniden üretilmedikçe). | Kod-only; deploy bekliyor. |
| 2026-11-09 | **İşe Giriş / İşten Çıkış ONAY formları:** kağıt MİY-EK-03_11 / 03_10 ayrı süreç olarak eklendi (Takip formlarıyla bağsız; maaş Takip formunda görünmesin diye). Kısıtlı İK süreci: İK, ORG_ADMIN, talep sahibi ve zincir görür; e-postada ücret yazılmaz. İK doldurur, onaycılar paraflar, YKB ıslak imzalı taramayı İK yükler. Yan güvenlik düzeltmeleri: `workflow-attachments` bucket'ı yalnız yükleyene (prod'da uygulandı), `sharepoint-test` yalnız ORG_ADMIN, YKB tarama yolu talebe bağlı. Yan PDF düzeltmesi: kalıcı PDF artık service role ile render ediliyor — kısıtlı süreçte son onaycı başlatıcı birimden/admin değilse PDF'te önceki paraflar düşüyordu (prod'da yalnız 3 reddedilmiş finans kapağının red PDF'i etkilenmiş olabilir: 2026-001277/-001367/-001664). Doküman: [docs/workflows/hr-approval-forms.md](docs/workflows/hr-approval-forms.md). | SQL (`_2_schema` → `_2b` → `_3`, yalnız ekleme) dev+prod → deploy → `is_active`. |
| 2026-11-10 | **Uzaktan Çalışma Formu (`REMOTE_WORK`):** bireysel süreç; izin altyapısını kullanır (`leave_requests`, `/api/leave-requests`, izin PDF şablonu) ama ayrı süreçtir — tür süreç koduna sabit, izin↔uzaktan çalışma geçişi yok, talep nedeni zorunlu, izin bakiyesine dokunmaz. Zincir Kısa Süreli İzin'in kopyası (Talep Eden → İlgili Bölüm Müdürü → İnsan Kaynakları → Genel Koordinatör). Arşiv klasörü "Uzaktan Çalışma". İK cevabı beklenmeden varsayımlar: "ASİSTAN – Bildirim" yalnız formda yazı; "hafta sonu/resmi tatille birleştirilemez" kuralı yazılı, sistem engellemez. Tarih/saat yardımcıları `lib/leave/business-time.ts`'e taşındı. SQL: `sql/feature_remote_work_form.sql`. | SQL dev+prod → deploy → `is_active`. |
| 2026-11-11 | **Liste zaman aşımı + RLS performansı:** Finans Onay Kapağı departman listesi 8 sn `statement_timeout`'a takılıyordu ("Failed to fetch requests"): liste tüm kapakları tüm kalemleriyle çekiyor, her alt satır RLS'te üst talebin görünürlüğünü pahalı fonksiyonlarla yeniden kontrol ediyordu (612 kapak + 1.572 kalem = 7,96 sn, veriyle büyüyordu). (1) Yedi departman listesi iki aşamalı ortak sorguya geçti (`lib/department-processes/list-requests.ts`, canlıda). (2) RLS: küme tabanlı görünürlük yardımcıları + detay tabloları üst kayda bağlandı + 123 politikada kimlik çağrıları sorgu başına bire indi (`sql/perf_rls_1/2`); davranış prod verisinde 77 kullanıcı + anon için birebir eşdeğer (~1,23 M satır, 0 fark); simülasyonda ağır sorgu 7.958 → 34 ms. | Hepsi dev + prod'da (prod ölçümü: finans 7.958 → 36 ms, Bekleyen Onaylar 1.278 → 56 ms). |
| 2026-11-11 | **Girişsiz (anon) veri erişimi kapatıldı:** publishable anahtarla giriş yapmadan PostgREST'e istek atan biri 1.521 talep başlığı, 6.489 onay satırı (yorumlar dahil) ve 688 ek kaydını okuyabiliyor, `create_notification` ile herkese bildirim yazabiliyordu (Supabase varsayılan anon yetkileri + "kısıtsız süreç herkese açık" RLS dalı). Uygulama hiç girişsiz sorgu atmadığı için (24 saatlik log: 0) anon'un public tablo/sequence/fonksiyon yetkileri kaldırıldı; authenticated/service_role yetkileri birebir korundu. Trigger fonksiyonlarının doğrudan çağrı yetkisi kaldırıldı, 4 fonksiyonda search_path sabitlendi. SQL: `sql/security_revoke_anon_public.sql`, `sql/security_hardening_functions.sql`. | dev + prod. |
| 2026-11-12 | **Sertleştirme — iş akışı durumunu yalnız sunucu yazar:** Giriş yapmış bir çalışan uygulamayı atlayıp API'ye doğrudan istek atarak kendi talebini "onaylandı" yapabiliyor, kendi talebine başkası adına onay satırı (PDF'te imza) ekleyebiliyor, başkası adına bildirim yazabiliyor, kendi adını/e-postasını değiştirebiliyordu (12 senaryo, dev'de saldırı testiyle doğrulandı). Onay/red/iptal/geri çekme/revize/zincir kurma/PDF durum yazımları route'ta yetki doğrulandıktan sonra service role ile yapılıyor; DB'de authenticated'ın `requests`/`request_approvals`/`notifications` yazma yetkisi kaldırıldı (yalnız PENDING talep oluşturma, sahibin DRAFT/REVISION düzenlemesi, okundu işareti, imza alanları kaldı). Yetki yardımcıları API dışı `private` şemasına taşındı; tüm politikalar `TO authenticated`; 29 FK indeksi. Ayrıca prod Auth'ta e-posta kaydının açık olduğu ve dışarıdan açılan hesabın otomatik ORG_VIEWER aldığı görüldü → yeni hesap yalnız çalışanla eşleşirse / şirket alan adındaysa üye olur, üye olmayan hiçbir şey görmez (kök çözüm: dashboard'da e-posta sağlayıcısını kapatmak). SQL: `sql/hardening_1_private_schema_policies_indexes.sql`, `sql/hardening_2_server_side_state_writes.sql`. Kural: CLAUDE.md "İş akışı durumunu yalnız sunucu yazar". | dev + prod (prod: görünürlük 77 kullanıcı × 46 tablo birebir, saldırı yoklaması 10/10 engellendi). Auth'ta e-posta sağlayıcısı kapatıldı. |
| 2026-11-20 | **İşe Giriş / İşten Çıkış Onay — içerik kısıtı (şirket talebi, acil):** form içeriğini (alanlar, ekler, PDF) yalnız İK ekibi ve Genel Müdür (Bekir Bey) görür; onay zincirindeki diğerleri (Asistan, Hukuk Müşaviri) ve adminler talebi ve kendi adımını görüp onaylar, içerik yerine "içerik gizli" notu görür. Genel mekanizma: `workflow_definitions.content_restricted` + `workflow_content_viewers`; RLS (detay, ekler, Storage PDF) + `lib/workflow/content-access.ts` (onay detayı, PDF, ek uçları); e-postada içerik yok. SQL: `sql/feature_content_restricted_workflows.sql`. Ayrıntı: docs/workflows/hr-approval-forms.md §1. | dev (e2e 38/38) → prod. BT: SharePoint klasörleri yalnız İK + GM. |
| 2026-11-20 | **Rol yapısı: Admin / Yönetici / Müdür / Kullanıcı (şirket talebi):** Admin tek pakette "sistem yönetimi + tüm talepleri görme + müdahale" veriyordu; Bekir Bey'in isteği üzerine sistemi yöneten ama talep içeriklerini görmeyen **Yönetici** rolü eklendi. Yetki artık rol adına değil izne bağlı (`app_roles` / `permissions` / `role_permissions`, RLS `private.has_permission`, kod `can()`), 80 politika + ~50 rota dönüştürüldü — mevcut kullanıcıların görünürlüğü değişmedi. **Müdür** elle atanmaz: aktif birim amiri pozisyonundan türetilir; birimi ve alt birimlerindeki çalışanların talep içeriklerini salt okunur görür (`/team-requests` "Birimimin Talepleri"; taslak, maaş avansı, İK süreçleri hariç — süreç bazında `unit_manager_visible`). Rol ataması yalnız Admin, gerekçeli ve kayıtlı (`/users` "Kullanıcılar ve Roller", `set_user_role`). Yönetici kendi pozisyon atamasına dokunamaz. Yan düzeltmeler: Admin 5 süreçte (olur, talep formu, maaş avansı, kaşeli belge, görev) zincirde değilse detayı boş görüyordu → artık görür; Geri Çek/İptal düğmeleri yalnız talep sahibine ve Admin'e gösterilir. SQL: `sql/feature_roles_1_permissions.sql`, `sql/feature_roles_2_unit_manager_scope.sql`. Kural: CLAUDE.md "Rol + izin modeli". | dev (görünürlük birebir; e2e 46/46) → prod. |
| 2026-11-20 | **Gizli Süper Admin:** geliştiricinin inceleme/müdahale hesabı (`deneme.admin`, eski "Admin Test") şirketin rol ve organizasyon görünümünden çıkarıldı: yeni gizli rol `SUPER_ADMIN` (tüm izinler; Kullanıcılar ve Roller'de, rol geçmişinde, rol seçeneklerinde görünmez; arayüzden atanamaz), çalışan kaydı `is_system` ("Sistem Yöneticisi"; kişi listeleri, seçiciler, organizasyon şeması ve @bahsetme adaylarından süzülür). Hesabın "Yönetim Kurulu Başkanı" ataması sonlandırıldı: Genel Müdür'ün kendi taleplerindeki "Bölüm Müdürü" adımı artık bu hesaba tırmanmıyor (GM ileride onaycı olduğu için adım oluşmuyor). SQL: `sql/feature_super_admin_1_schema.sql`, `sql/feature_super_admin_2_prod_account.sql` (yalnız prod). | dev (e2e 18/18, rol regresyonu 46/46) → prod. |
| 2026-11-25 | **Rol matrisi v2 (Genel Müdür'ün tablosu):** **Yönetici** genişledi: birim taleplerini görme (yalnız kendi birimi, alt birimler hariç — yeni izin `requests.view_unit`), taleplere müdahale (yalnız görebildiklerine), her süreci başlatma, süreç tanımlarını değiştirme, rol atama; "tüm talepleri görme" yine yalnız Admin'de. Rol atamada yükseltme koruması: kişi kendi izinlerini aşan rolü veremez/değiştiremez (Yönetici Admin atayamaz). Yeni rol **Bilgi İşlem Uzmanı** (`ORG_IT`: SharePoint araçları + süreç tanımlarını görme). Kendi pozisyonunu değiştirme koruması artık "tüm izinler"e bakıyor (rol atama alan Yönetici kendini amir/GM pozisyonuna atayamasın). Kullanıcı satırındaki "kendi talebini düzenleyip geri çekebilsin" zaten vardı (onay öncesi geri çek → taslak → düzenle → gönder). SQL: `sql/feature_roles_3_role_matrix_v2.sql`, `sql/feature_roles_3b_prod_role_assignment.sql` (yalnız prod). | dev (görünürlük 9 kullanıcı birebir; SQL testleri + uç e2e 22/22) → prod (79 kullanıcı: 75 birebir, farklar yalnız beklenen 4 hesapta). |
| 2026-11-25 | **Talep görünürlüğü daraltıldı (güvenlik):** kısıtsız süreçlerin (izin, kısa izin, uzaktan çalışma, görev, talep formu, olur, kaşeli belge, mukayese, harcama, maaş avansı) TÜM talepleri her üyeye açıktı — ekranlarda görünmüyordu ama API'ye doğrudan istekle sıradan bir çalışan 59 kişinin 1.671 talebini, 596 onaycı notunu ve 801 ek dosya adını okuyabiliyordu (form içeriği, dosyalar ve PDF zaten korunuyordu). Artık talebi yalnız sahibi, onay zinciri, Admin, Müdür/birim kapsamı, kısıtlı süreçte başlatıcı ve **@bahsedilen kişi** görür. Anma = paylaşım (yalnız kısıtsız süreçte): anılan kişi başlık + onay zinciri + notları görür, form içeriği/ek/PDF görmez; kısıtsız süreçte herkes anılabilir, kısıtlıda yalnız görebilenler. SQL: `sql/security_request_visibility_scope.sql`. | dev (8 kullanıcıda yalnız ilgisiz talepler kayboldu, ilişkili kayıp 0; yalnız 4 tablo daraldı; e2e 10/10) → prod (79 kullanıcı: ilişkili kayıp 0, kazanılan 0; sıradan kullanıcı 1.672 → 2 talep). |
| 2026-12-03 | **İK Onay formları — yalnız ücret gizli (şirket talebi, acil):** 2026-11-20'deki kısıt formun tamamını onay zincirinden gizliyordu; artık zincir (Asistan, Hukuk Müşaviri) ve admin formun ücret dışı alanlarını görür, ücret alanları "Gizli" yazar. Ücret alanları, ekler (CV/ücret skalası, hesap tablosu) ve PDF yalnız İK + Genel Müdür'e açık. Görünür alanlar izin listesi (`lib/hr-approval/salary-visibility.ts`); detay tablosu RLS'te kapalı kalır, onay/talep detayı uçları service role ile okuyup süzer (ücret tarayıcıya hiç gitmez). Aday/çalışan adı onay listelerinde zincire de görünür. SQL yok. Ayrıntı: docs/workflows/hr-approval-forms.md §1. | dev (e2e 17/17) → deploy. |
| 2026-12-04 | **Yıllık İzin — İzin Günü Karşılığı Ücret (REBV-48, Jira):** İK, Personel Müdürlüğü adımında kalan izin gününün yanında ücreti de girer (opsiyonel). Ücret satırını ve formdaki "ücret iznin başlamasından bir iş günü önce yatırılır" cümlesini yalnız talep sahibi, İK Departmanı ve Genel Müdür görür; Bölüm Müdürü, Muhasebe ve admin görmez (ekranda da PDF'te de satır hiç yok). Ücret `leave_requests`'te değil, RLS korumalı `leave_request_compensations` tablosunda; görüntüleyenler `workflow_content_viewers` satırları (içerik kısıtlı olmayan süreçte "hassas alan görüntüleyicisi"), karar `public.can_view_sensitive_fields()`, kod `lib/leave/compensation.ts`. Saklanan PDF + SharePoint kopyası ücretli; `/pdf` ve `/pdf/preview` yetkisize ücretsiz hali anlık üretir (`lib/pdf/redacted-request-pdf.ts`), Storage'dan doğrudan okumada onaycı dalı aynı kurala bağlandı. SQL: `sql/feature_leave_compensation_sensitive.sql`. | CANLI 2026-12-04 (f79ec15; prod SQL + kullanıcı bazlı Storage doğrulaması). |
| 2026-12-05 | **Belge türü bazlı vekâlet (REBV-51, Saadet/Genel Müdür):** Genel Müdür (ve admin) vekâlet verirken belge türlerini (çoklu), vekili ve başlangıç–bitişi seçer; seçilen türler tek vekâlettir (`approval_delegations.group_id`) — tek kayıt, tek e-posta (vekâlet veren, türler, tarihler), tek tıkla iptal. Kapsam finans kapağından tüm süreçlere açıldı, İK onay formları hariç (ücret gizliliği). Tanımlama yalnız `delegations.manage_all`; diğer kullanıcılar profilde yalnız aldıkları vekâletleri görür. Yan düzeltmeler: vekil form detaylarını/ekleri göremiyordu (13 select politikası `rls_approver_request_ids()`'e bağlandı), PDF/ek/kaşe-orijinal rotaları vekile 403 veriyordu (`hasApproverAccessToRequest`), "Vekaleten" etiketi tüm PDF şablonlarına + kaşeli belgeye eklendi. SQL: `sql/feature_rebv51_delegation_multi_type.sql`, `sql/feature_rebv51_delegate_detail_rls.sql`. | CANLI 2026-12-05 (dev e2e: yetki/RLS, 4 tür vekaleten onay + revize + kaşe imzası, PDF etiketleri, iptal/süre bitimi; prod SQL doğrulandı). |
| 2026-12-05 | **Onay hızlandırma (REBV-47, Genel Müdür'ün talebi):** bir onay prod'da ~5 sn sürüyordu (son 30 gün, GM onayından bildirime p50 4,2 sn / p90 7,3 sn). Sebep: Vercel fonksiyonları Washington'da (`iad1`), Supabase prod Frankfurt'ta; her DB çağrısı ~100 ms okyanus ötesi gidip geliyordu ve bir onay ~32 ardışık çağrı yapıyor. (1) `vercel.json` → `regions: ["fra1"]` (tüm uygulama hızlanır). (2) Karar ucu yalnız kararı ve talep durumunu yazıp yanıt döner; PDF/kaşe → bildirim + e-posta → @anma yanıttan sonra `after()` içinde (`lib/workflow/post-decision-effects.ts`), sıra korunur (talep sahibi bildirimi aldığında PDF hazır). PDF onaydan birkaç saniye sonra oluşur; o arada `/pdf` 404 dönebilir. | CANLI 2026-12-05 (dev'de 6 senaryo: ara/son adım, red, tamamlama fazına geçiş + ileri oto-onay, kaşeli belge, imzalı tarama). |
| 2026-12-16 | **Sözleşme Kapağı + İletişim Formu (REBV-46, Saadet/Hukuk):** yeni süreç `CONTRACT_COVER`, yalnız Hukuk Müşavirliği açar. Kapak + İletişim Formu (adres/telefon/web sabit) + belgeler (sözleşme zorunlu, ekler, Mukayese, Olur — yalnız PDF, `workflow_step_attachments.attachment_key`). "Sözleşme No / Adı"nı hazırlayan girer (arşiv dosya adına girer). Zincir: Hazırlayan → Muhasebe Müdürü (damga vergisi; kolonları yalnız sunucu yazar) → Hazırlayan → Hukuk Müşaviri (FILL_AND_SIGN: Güliz Hanım kendisi açsa da sırası gelince onaylar) → Genel Müdür (kanvas imza; İletişim Formu + sözleşme + eklerin her sayfasına `stamps.company_id` kaşesi + imza, karar kaydından ÖNCE — okunamayan PDF'te onay verilmez) → Yönetici Asistanı (YKB ıslak imzalı kapak taraması). Bitişte tek birleşik arşiv (tarama + kaşeli belgeler + Mukayese + Olur) → `Hukuk Müşavirliği/Birim Süreçleri/Sözleşme Kapağı`. Kod `lib/contract-cover/*`, ayrıntı `docs/workflows/contract-cover.md`; SQL `sql/feature_rebv46_contract_cover_1..6`. | CANLI 2026-12-16 (5242e68; dev e2e: kaşe/imza, paket, arşiv, revize, kısıt, numara; prod'da gerçek ilk talep Hukuk'tan bekleniyor). |
| 2026-12-16 | **Saadet'in Aralık biletleri:** REBV-52 Yıllık İzin uyarısı "en az 3 Hafta öncesinde" (form + PDF bilgi kutusu, `lib/leave/notices.ts`); REBV-53 "Kısa Süreli İzin Talep Formu" adı; REBV-54 "Uzaktan Çalışma Talep Formu" adı + İK adımına zorunlu "Uzaktan Çalışma Yönergesi" eki; REBV-55 madde 3: görev dönüşü bildirildiğinde Genel Koordinatör'e BYS bildirimi (`TASK_RETURN_REPORTED`, `/requests/[id]`'e açılır; e-posta/hatırlatma ve formların ayrılması + Para Talep Formu Saadet'in cevabını bekliyor). SQL: `sql/feature_rebv53_54_*`, `sql/feature_rebv55_task_return_notification_type.sql`. | CANLI 2026-12-15/16 (86469dd, 4b49a15, c27ecb2). |
| 2026-12-17 | **İşe Giriş / İşten Çıkış takip formları REV7/REV9 (REBV-44, Saadet):** madde adları kâğıt formla birebir ve tek kaynaktan (`onboardingSectionConfig` / `separationSectionConfig`; PDF şablonu yalnız sırayı + imzalayan bölümü tutar). Formun kırmızı "Açıklama" kuralları maddenin `hint`'i (onay ekranında amber, PDF'te madde adının altında kırmızı); masa/telefon maddelerinde numara ipucu; formun başındaki Genel Koordinatör talimatı (`*_FORM_META`) onay ekranında ve PDF'te; PDF başlığı/revizyonu/alt bant unvanları (Asistan · Tarih ve İmza, Genel Koordinatör) forma göre. Ortak `components/approvals/checklist-section-form.tsx`. Açık: formda Bilgisayar Temini / PC Kontrolü'nün sorumlusu Bilgi İşlem — sistemde İdari İşler (Eylül kararı), Jira'da soruldu. SQL yok. | CANLI 2026-12-17 (render testi: normal + uç durumda tek sayfa; prod verisi: formda en çok 17 açıklama). |
| 2026-12-17 | **Atlanan Birim Amiri kolonu PDF'te boş (REBV-49):** Birim Amiri adımı (onaycısı zincirde zaten ileride olduğu için) oluşmayan taleplerde PDF'te kolon artık kaybolmuyor, boş kutu olarak çiziliyor (ad/imza/"İmza" yok). `generateRequestPDF` aktif turda satırı olmayan `UNIT_HEAD` adımı için `SKIPPED` yer tutucu ekler (`lib/pdf/skipped-steps.ts`); izin/uzaktan çalışma, Talep Formu, Görev Formu, Olur ve Mukayese şablonları. Arşivdeki eski PDF'ler değişmez; yeni üretilenlere yansır. SQL yok. | CANLI 2026-12-17. |
| 2026-12-17 | **SharePoint kuyruğu sahiplenme (yarış düzeltmesi):** aynı kuyruk kaydı iki işlemce eşzamanlı yüklenebiliyordu (kuyruğa girişteki fire-and-forget yükleme sunucusuz ortamda dondurulup cron ile aynı anda devam ediyordu); kaybeden PUT 409 alıp başarılı yüklemeyi `failed`'e eziyordu (4 talep, dosyalar SharePoint'teydi). `uploadPdfToSharePoint` artık kaydı koşullu UPDATE ile sahiplenir (`claimQueueEntry`; sahiplenemeyen `skipped`, 10 dk'lık `processing` öksüz sayılır), hata yazımı korumalı (daha yeni başarıyı/başka denemeyi ezmez). 4 talep yeniden kuyruğa alındı: `sql/fix_sharepoint_sync_race_requeue.sql`. | CANLI 2026-12-17 (dev testi: 5 eşzamanlı çağrıdan 1'i işler; bayat kayıt yeniden alınır; eski hata yeni başarıyı ezmez). |
| 2026-12-17 | **Bilgisayar Temini / PC Kontrolü → Bilgi İşlem (REBV-44, Saadet):** İşe Giriş ve İşten Çıkış'ta İdari İşler adımı (`section_5` / `section_6`) emekliye ayrıldı; maddesi Bilgi İşlem adımına (`section_5b` / `section_6b`) geçti. Yeni kavram `workflow_steps.is_active` (false = yeni zincire girmez, Süreç Tanımları'nda görünmez; adım silinmez — onay geçmişi FK ile bağlı). Ayrılmış bölüm kuralı iki yönlü (`resolveChecklistSections` / `resolveSignerSectionKey`): üst bölümün adımı zincirde yoksa maddeleri alt bölüme geçer. Devam eden talepler eski düzende kapanır. SQL: `sql/feature_workflow_steps_is_active.sql`, `sql/feature_rebv44_it_items_to_bilgi_islem.sql`. | CANLI 2026-12-17. |
| Faz 2 | **`reports_to_position_id` routing'de kullanılmıyor:** motor birim amirini `is_unit_head` + üst-birim tırmanmasıyla bulur; `reports_to` alanı dolu ama onay zincirine etkisi yok. Lokasyon-bazlı `MANAGER` onaycı tipi Faz 2 tasarımında. | Tasarım aşaması — davranışı değiştirme. |

---

## 12. AI agent ile çalışma kuralları

Repo kökündeki **`CLAUDE.md`** agent'ın otomatik okuduğu kural setidir. Özü:

1. **DB değişikliklerini agent uygular, her zaman önce dev sonra prod** (Furkan'ın oturumunda; 2026-11-07 kararı). Her SQL `sql/` klasörüne arşivlenir. `workflow_steps` pozisyon seçimi insan onayıyla.
2. **Prod gerçek veri içerir** — prod'a yalnız dev'de denenmiş değişiklik gider.
3. Süreç implementasyonu **faz faz** ilerler, her fazda durup onay alınır ([docs/workflows/README.md](docs/workflows/README.md) tam kural seti + yeni süreç ekleme rehberi).
4. Timezone, revision-cycle ve RLS/service-role konvansiyonlarına uy (§8).

---

## 13. Doküman haritası

| Ne arıyorsun? | Doküman |
|---|---|
| Sistemin bütünsel anlatımı (ikinci durak) | [docs/genel-bakis.md](docs/genel-bakis.md) |
| Tüm süreçler + onay zincirleri (prod) | [docs/surec-bilgileri-prod.md](docs/surec-bilgileri-prod.md) |
| Süreç adımları / onaycılar — canlı görünüm (admin) | Panel → **Süreç Yönetimi → Süreç Tanımları** (`/workflow-definitions`) |
| Yeni süreç ekleme rehberi + AI kuralları | [docs/workflows/README.md](docs/workflows/README.md) |
| Workflow motoru: koşullu adımlar / yaşam döngüsü | [docs/v4-workflow-engine-conditional.md](docs/v4-workflow-engine-conditional.md) · [docs/v5-workflow-engine-lifecycle.md](docs/v5-workflow-engine-lifecycle.md) |
| Organizasyon veri modeli | [docs/organizasyon-veri-modeli.md](docs/organizasyon-veri-modeli.md) |
| DB & Auth teknik tasarım | [docs/teknik-tasarim-veritabani-ve-auth.md](docs/teknik-tasarim-veritabani-ve-auth.md) |
| SharePoint entegrasyonu / kurulumu | [docs/sharepoint-integration-plan.md](docs/sharepoint-integration-plan.md) · [docs/sharepoint-kurulum-talimatlari.md](docs/sharepoint-kurulum-talimatlari.md) |
| SharePoint arşiv yapısı / dosya isimlendirme | [docs/dosya-isimlendirme-standardi.md](docs/dosya-isimlendirme-standardi.md) |
| SharePoint klasör izinleri (BT rehberi) | [docs/sharepoint-arsiv-izin-rehberi.md](docs/sharepoint-arsiv-izin-rehberi.md) |
| Ek dosya sistemi | [docs/workflow-attachments.md](docs/workflow-attachments.md) |
| Auth kurulum / callback sorunları | [docs/auth-setup.md](docs/auth-setup.md) |
| Faz 2 planı | [docs/faz2-yonetici-ozeti.md](docs/faz2-yonetici-ozeti.md) · [docs/faz2-roadmap.md](docs/faz2-roadmap.md) |
| Süreç-bazlı detay dokümanları | [docs/workflows/](docs/workflows/) (comparison-form, overtime, salary-advance, separation, onboarding, hr-approval-forms) |

> Not: `docs/workflows/onboarding.md` **İşe Giriş Takip sürecinin** dokümanıdır; bu proje-onboarding dokümanıyla karıştırma.

---

## 14. Takıldığında

- Önce bu doküman + [docs/genel-bakis.md](docs/genel-bakis.md) + ilgili konu dokümanı.
- Koda sorularda başlangıç noktaları: motor → `lib/workflow/workflow-service.ts`, karar akışı → `app/api/approvals/[id]/route.ts`, yaşam döngüsü → `lib/workflow/lifecycle.ts`, PDF → `lib/pdf/generate-request-pdf.ts`.
- Cevap bulamazsan **Furkan'a sor** — özellikle DB'ye yazma gerektiren her şey, prod'la ilgili her şey ve `workflow_steps`/onay zinciri tanım değişiklikleri zaten onun onayından geçmek zorunda.

İyi çalışmalar! 🚀
