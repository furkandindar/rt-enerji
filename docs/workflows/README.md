# Workflow Süreç Ekleme Rehberi

Bu doküman, RT Enerji Workflow Engine V3'e yeni bir süreç eklemek isteyen geliştiriciler için adım adım rehber niteliğindedir.

## 📋 İçindekiler

1. [Çalışma Prensibi](#çalışma-prensibi)
2. [Genel Bakış](#genel-bakış)
3. [Mimari Yapı](#mimari-yapı)
4. [Implementasyon Fazları](#implementasyon-fazları)
5. [Faz 1: Veritabanı](#faz-1-veritabanı)
6. [Faz 2: Backend](#faz-2-backend)
7. [Faz 3: Frontend](#faz-3-frontend)
8. [Faz 4: PDF](#faz-4-pdf)
9. [Checklist](#checklist)
10. [Örnek Süreçler](#örnek-süreçler)
11. [Dinamik Onaycılar (DYNAMIC_USER_LIST)](#dinamik-onaycılar-dynamic_user_list)
12. [Ek Onaycı (Yöneticinin Zincire Kişi Eklemesi)](#ek-onaycı-yöneticinin-zincire-kişi-eklemesi)

---

## Çalışma Prensibi

> **⚠️ ÖNEMLİ — AI Asistanı İçin Kurallar**
>
> 2026-11-07'den itibaren **veritabanı değişikliklerini AI asistanı Supabase MCP ile kendisi uygular** (kullanıcı kararı; önceden SQL'i kullanıcı SQL Editor'de çalıştırıyordu). Aşağıdaki kurallara uyulur:
>
> 1. **Önce DEV, sonra PROD.** Her değişiklik önce dev'e uygulanır, sorguyla doğrulanır ve akış denenir; prod'a ancak ondan sonra uygulanır ve tekrar doğrulanır. DDL `apply_migration` ile, çok adımlı değişiklikler tek transaction'da.
>
> 2. **Her SQL arşivlenir.** Uygulanan SQL'ler `sql/` klasörüne de dosya olarak yazılır (başlık yorumu: amaç, sıra, doğrulama sorguları) — migration runner yok, geçmiş buradan okunur.
>
> 3. **`workflow_steps`: pozisyon seçimi insan kararıdır.** AI adım yapısını (`approver_type` / `action_type` / `form_section_key` / `phase`) ve `static_position_id` için pozisyon önerisini (unvan + bugünkü sahibi) sunar; kullanıcı onaylayınca kayıtları kendisi ekler. Dev'de gerçek çalışan yerine test kullanıcıları seçilir (onay e-postası gerçekten gider).
>
> 4. **Prod'da dikkat gerektiren işlemler.** Prod'a uygulamadan önce kullanıcıya ne uygulanacağı tek satırla söylenir; gerçek veriyi silen/toplu değiştiren veya geri dönüşü zor işlemler (DROP, toplu UPDATE/DELETE, kayıt düzeltme) için açık onay alınır.
>
> 5. **Kod tarafındaki değişiklikler (TypeScript, React, API route'ları vb.) AI tarafından yapılır.**
>
> 6. **Her sürece ek dosya desteği zorunludur.** İstisnasız her yeni süreç, `workflow_step_attachments` konfigürasyonuyla birlikte gelir ve talep formunda `<AttachmentUploader>` component'i bulundurur. Ek dosya alanı genellikle ilk adıma (Talep Eden) tanımlanır; is_required varsayılan olarak `false` olsa da bazı süreçlerde zorunlu olabilir. Detaylar için bkz. [Adım 1.5](#adım-15-ek-dosya-konfigürasyonu-zorunlu) ve [Adım 3.2](#adım-32-ek-dosya-yükleme-alanı-ekle-zorunlu).
>
> 7. **Aşamalı (incremental) implementasyon zorunludur.** AI asistan, yeni bir süreci **tek seferde baştan sona implement etmez**. Bunun yerine:
>    - **Önce planlama yapılır.** Süreç gereksinimleri toplandıktan sonra AI, implementasyonu fazlara ayıran (genellikle [Implementasyon Fazları](#implementasyon-fazları) bölümündeki 4 faz) kısa bir plan sunar ve kullanıcının onayını bekler.
>    - **Her faz ayrı ayrı uygulanır.** AI bir fazı tamamladıktan sonra **durur**, yapılan değişikliklerin kısa bir özetini verir ve kullanıcıdan geri bildirim / "devam" onayı bekler.
>    - **Bir sonraki faza ancak kullanıcı onay verince geçilir.** Faz arası duraklamalar, kullanıcının her aşamada inceleme, test ve düzeltme yapabilmesi için kritiktir; özellikle Faz 1'deki SQL'lerin Supabase'de çalıştırılması bu duraklama sırasında yapılır.
>    - **İstisna:** Kullanıcı açıkça "tek seferde tamamla" / "hepsini implement et" gibi bir talimat verirse bu kuralı bırakabilir; aksi halde varsayılan davranış faz-bazlı durmaktır.

---

## Genel Bakış

### Workflow Engine V3 Özellikleri

| Özellik | Açıklama |
|---------|----------|
| **Multi-step Form** | Farklı adımlarda farklı kişiler form doldurabilir |
| **Action Types** | `FILL_AND_SIGN` (form doldur + imzala) veya `SIGN_ONLY` (sadece imzala) |
| **Kısıtlı Başlatma** | Bazı süreçler sadece belirli pozisyonlar tarafından başlatılabilir |
| **Dinamik Onay Zinciri** | `REQUESTER`, `UNIT_HEAD`, `STATIC_POSITION` onaycı tipleri |
| **İmza Sistemi** | Font-based dijital imza |

### Temel Kavramlar

```
workflow_definitions     → Süreç tanımı (SALARY_ADVANCE, ANNUAL_LEAVE, vb.)
       ↓
workflow_steps          → Süreç adımları (1. Talep Eden, 2. Personel, vb.)
       ↓
requests                → Oluşturulan talepler
       ↓
request_approvals       → Her adım için onay kayıtları
       ↓
[process]_requests      → Süreç-spesifik veriler (salary_advance_requests, leave_requests)
```

---

## Mimari Yapı

### Dosya Yapısı

```
rt-enerji-frontend/
├── app/
│   ├── api/
│   │   ├── [process-name]/          # API endpoint
│   │   │   └── route.ts
│   │   ├── approvals/               # Onay API (güncellenmeli)
│   │   │   └── route.ts
│   │   └── my-requests/             # Taleplerim API (güncellenmeli)
│   │       └── route.ts
│   ├── [process-name]/              # Frontend sayfaları
│   │   └── new/
│   │       └── page.tsx
│   ├── approvals/                   # Onay sayfası (güncellenmeli)
│   │   └── page.tsx
│   └── my-requests/                 # Taleplerim sayfası (güncellenmeli)
│       └── page.tsx
├── components/
│   └── nav-workflow.tsx             # Sidebar menü (güncellenmeli)
├── lib/
│   ├── pdf/
│   │   ├── [process]-pdf-template.tsx  # PDF template
│   │   └── generate-request-pdf.ts     # PDF generator (güncellenmeli)
│   └── workflow/
│       └── types.ts                 # TypeScript tipleri (güncellenmeli)
└── docs/
    └── workflows/
        ├── README.md                # Bu dosya
        └── [process-name].md        # Süreç dokümantasyonu
```

---

## Implementasyon Fazları

Her yeni süreç 4 fazda implement edilir:

| Faz | Açıklama | Zorunlu |
|-----|----------|---------|
| **Faz 1** | Veritabanı (workflow + tablo + RLS) | ✅ Evet |
| **Faz 2** | Backend (types + API endpoint) | ✅ Evet |
| **Faz 3** | Frontend (form + menü + detay gösterimi) | ✅ Evet |
| **Faz 4** | PDF template | ✅ Evet |

> **🛑 Faz-bazlı durma kuralı:** AI asistan tüm fazları tek bir cevapta implement etmez. Her fazın sonunda durur, yapılan değişikliklerin kısa özetini sunar ve kullanıcının onayını bekledikten sonra bir sonraki faza geçer. Detay için bkz. [Çalışma Prensibi madde 7](#çalışma-prensibi).

---

## Faz 1: Veritabanı

> **🔔 Hatırlatma:** Bu fazdaki SQL'leri AI asistan önce dev'e, doğruladıktan sonra prod'a uygular ve `sql/` klasörüne arşivler. Ayrıntı için [Çalışma Prensibi](#çalışma-prensibi) bölümüne bakın.

### Adım 1.1: Workflow Definition Oluştur

```sql
INSERT INTO public.workflow_definitions (code, name, description, is_active, is_restricted)
VALUES (
  'PROCESS_CODE',           -- Benzersiz kod (UPPER_SNAKE_CASE)
  'Süreç Adı',              -- Görünen ad
  'Süreç açıklaması',       -- Açıklama
  true,                     -- Aktif mi?
  false                     -- Kısıtlı mı? (true = sadece belirli pozisyonlar başlatabilir)
);
```

### Adım 1.2: Workflow Steps Oluştur

> **🛑 Pozisyon seçimi kullanıcı onayıyla.**
>
> `workflow_steps` kayıtları `static_position_id` seçimi gerektirir. AI asistan adımların **yapısını** (kaç adım, her adımın `approver_type` / `action_type` / `form_section_key` değerleri) ve her sabit pozisyonlu adım için pozisyon önerisini (unvan + bugünkü sahibi) sunar; kullanıcı onaylayınca kayıtları ekler. Aşağıdaki blok şablondur.

```sql
-- 📌 REFERANS ŞABLON (kullanıcı tarafından doldurulur)
DO $$
DECLARE
  v_workflow_id UUID;
BEGIN
  SELECT id INTO v_workflow_id FROM public.workflow_definitions WHERE code = 'PROCESS_CODE';

  -- Adım 1: Talep Eden (her zaman FILL_AND_SIGN)
  INSERT INTO public.workflow_steps
    (workflow_definition_id, step_order, name, approver_type, action_type, form_section_key, is_required)
  VALUES
    (v_workflow_id, 1, 'Talep Eden', 'REQUESTER', 'FILL_AND_SIGN', 'request_info', true);

  -- Adım 2+: Onaycılar (genellikle SIGN_ONLY)
  INSERT INTO public.workflow_steps
    (workflow_definition_id, step_order, name, approver_type, static_position_id, action_type, is_required)
  VALUES
    (v_workflow_id, 2, 'Personel', 'STATIC_POSITION', '<position_uuid>', 'SIGN_ONLY', true);

  -- Diğer adımlar...
END $$;
```

**Approver Types:**
- `REQUESTER`: Talep eden kişi
- `UNIT_HEAD`: Talep edenin birim amiri (escalation mantığı ile)
- `STATIC_POSITION`: Sabit pozisyon (static_position_id gerekli)
- `DYNAMIC_USER_LIST`: Talep oluştururken kullanıcı tarafından seçilen ilgili kişiler listesi. Tek bir `workflow_step` kaydı, `request_approvals` tablosunda N sıralı satıra açılır. Detaylar için bkz. [Dinamik Onaycılar](#dinamik-onaycılar-dynamic_user_list).

> **⚠️ Önemli: Talep Eden = Onaycı Durumu**
>
> Eğer `STATIC_POSITION` veya `UNIT_HEAD` tipinde belirlenen onaycı, talebi oluşturan kişi ile aynı ise:
> 1. Önce **aynı birimde** alternatif bir kişi aranır (level_band sıralı, en yüksek rütbeli önce)
> 2. Bulunamazsa **üst birime** escalate edilir
> 3. Hiç alternatif bulunamazsa **self-approval** uygulanır (talep eden kendini onaylar)
>
> **Örnek:** Finans Müdürü talep oluşturdu, onay adımında da Finans Müdürü var → Finans Şefi'ne atanır

> **Birim Amiri adımı atlanabilir (2026-07-23):** `UNIT_HEAD` adımının çözülen onaycısı zincirin ileriki bir APPROVAL adımında zaten onaycıysa (çoğunlukla Genel Müdür) adım talep oluşturulurken **hiç oluşmaz** (satır yok, sequence 1..N yeniden numaralanır; `createApprovalChain`). PDF'te bu adımın kolonu yine çizilir ama **boş** kalır — ad, imza ve "İmza" yer tutucusu basılmaz (REBV-49, 2026-12-17): `generateRequestPDF` aktif turda satırı olmayan `UNIT_HEAD` adımı için `status: 'SKIPPED'` yer tutucu satır ekler (`lib/pdf/skipped-steps.ts`); şablonlar bu durumda boş kutu çizer. Yer tutucu yalnız şablonlara gider; imza, ilerleme ve yetki hesaplarına girmez.

**Adımı süreçten çıkarma — `is_active` (2026-12-17):** Adım SİLİNMEZ (`request_approvals.workflow_step_id` FK; eski taleplerin onay geçmişi adıma bağlı). `workflow_steps.is_active = false` yapılır: adım yeni zincirlere girmez (`resolveApprovalChain`), Süreç Tanımları ekranında görünmez; zincirinde bu adımı taşıyan devam eden talepler eski düzende kapanır. Adımın doldurduğu bölüm başka bir adıma geçecekse kod tarafında bölüm eşlemesi gerekir (ör. `ONBOARDING_SPLIT_SECTIONS`, iki yönlü kural `resolveChecklistSections`). Uygulama: `sql/feature_rebv44_it_items_to_bilgi_islem.sql`. Koşulu hep tutmayan `condition` yazmak hile sayılır — kullanma.

**Action Types:**
- `FILL_AND_SIGN`: Form doldurur ve imzalar
- `SIGN_ONLY`: Sadece imzalar (mevcut veriyi inceler)

### Adım 1.3: Süreç-Spesifik Tablo Oluştur

```sql
CREATE TABLE public.[process]_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,

  -- Süreç-spesifik alanlar
  field_1 TEXT,
  field_2 DECIMAL(10,2),
  field_3 BOOLEAN DEFAULT false,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index
CREATE INDEX idx_[process]_requests_request_id ON public.[process]_requests(request_id);
```

### Adım 1.4: RLS Politikaları

```sql
ALTER TABLE public.[process]_requests ENABLE ROW LEVEL SECURITY;

-- Select: Talep sahibi veya onaycılar görebilir
CREATE POLICY "[process]_requests_select" ON public.[process]_requests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = request_id
      AND (
        r.requester_employee_id IN (SELECT employee_id FROM app_users WHERE id = auth.uid())
        OR EXISTS (
          SELECT 1 FROM public.request_approvals ra
          WHERE ra.request_id = r.id
          AND ra.approver_employee_id IN (SELECT employee_id FROM app_users WHERE id = auth.uid())
        )
      )
    )
  );

-- Insert: Sadece kendi talebi için
CREATE POLICY "[process]_requests_insert" ON public.[process]_requests
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.requests r
      JOIN public.app_users au ON au.employee_id = r.requester_employee_id
      WHERE r.id = request_id AND au.id = auth.uid()
    )
  );
```

### Adım 1.5: Ek Dosya Konfigürasyonu (ZORUNLU)

> **✅ Bu adım her süreç için zorunludur.** İstisnasız her yeni süreç `workflow_step_attachments` konfigürasyonuyla gelir. Bu adım atlandığında kullanıcı talep formunda ek dosya yükleme alanı göremez.

`workflow_step_attachments` tablosuna konfigürasyon eklenir. Genellikle ilk adım (Talep Eden) için tanımlanır, ancak herhangi bir adımda ek dosya istenebilir. Dosya yükleme zorunluluğu (`is_required`) sürece göre `true` veya `false` olabilir.

```sql
-- Talep Eden adımına ek dosya alanı ekle
INSERT INTO public.workflow_step_attachments
  (workflow_step_id, label, is_required, allowed_mime_types, max_file_size_bytes, max_files)
SELECT
  ws.id,
  'Ek Dosya',                                        -- Görünen etiket
  false,                                              -- Zorunlu mu?
  '{application/pdf,image/jpeg,image/png}',           -- İzin verilen dosya tipleri
  10485760,                                           -- Maks dosya boyutu (10MB)
  3                                                   -- Maks dosya sayısı
FROM public.workflow_steps ws
JOIN public.workflow_definitions wd ON wd.id = ws.workflow_definition_id
WHERE wd.code = 'PROCESS_CODE' AND ws.step_order = 1;
```

**Konfigürasyon Alanları:**
| Alan | Açıklama | Varsayılan |
|------|----------|------------|
| `label` | UI'da gösterilecek etiket | - |
| `is_required` | Dosya yüklemek zorunlu mu? | `false` |
| `allowed_mime_types` | İzin verilen dosya formatları | `{application/pdf}` |
| `max_file_size_bytes` | Maksimum dosya boyutu (bytes) | `10485760` (10MB) |
| `max_files` | Yüklenebilecek maksimum dosya sayısı | `1` |

> **💡 Not:** Yüklenen ek dosyalar süreç tamamlandığında otomatik olarak ana PDF'in sonuna birleştirilir (`mergeAttachments`). Ayrıca bir işlem yapmanıza gerek yoktur.

---

## Faz 2: Backend

### Adım 2.1: TypeScript Tipleri Ekle

**Dosya:** `lib/workflow/types.ts`

```typescript
// Süreç-spesifik tipler
export type FieldType = 'VALUE_1' | 'VALUE_2';

export interface ProcessRequest {
  id: string;
  request_id: string;
  field_1: string;
  field_2: number;
  field_3: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateProcessInput {
  field_1: string;
  field_2: number;
  field_3: boolean;
}
```

### Adım 2.2: API Endpoint Oluştur

**Dosya:** `app/api/[process-name]/route.ts`

```typescript
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { resolveApprovalChain, insertApprovalChain, getWorkflowDefinitionByCode, notifyApprover, canStartWorkflow, type ResolvedApprovalChain } from "@/lib/workflow";
import { approvalChainErrorResponse, rollbackCreatedRequest } from "@/lib/workflow/request-creation";
import type { CreateProcessInput } from "@/lib/workflow";

// GET - Kullanıcının taleplerini listele
export async function GET() {
  const supabase = await createClient();

  // 1. Kullanıcı doğrulama
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 2. Employee ID al
  const { data: appUser } = await supabase
    .from("app_users")
    .select("employee_id")
    .eq("id", user.id)
    .single();

  // 3. Talepleri getir
  const { data: requests } = await supabase
    .from("requests")
    .select(`*, workflow_definition:workflow_definitions(*), [process]_request:[process]_requests(*)`)
    .eq("requester_employee_id", appUser.employee_id)
    .eq("workflow_definition.code", "PROCESS_CODE");

  return NextResponse.json(requests);
}

// POST - Yeni talep oluştur
export async function POST(request: Request) {
  const supabase = await createClient();
  const body: CreateProcessInput = await request.json();

  // 1. Kullanıcı doğrulama
  // 2. Workflow definition al
  // 3. Yetki kontrolü (canStartWorkflow)
  // 4. Validasyon
  // 5. Onay zincirini ÇÖZ — request insert'inden ÖNCE (onaycısı bulunamazsa hiç kayıt oluşmaz):
  //      let chain: ResolvedApprovalChain;
  //      try { chain = await resolveApprovalChain(supabase, workflowDef.id, appUser.employee_id /*, formData, dynamicApprovers */); }
  //      catch (e) { return approvalChainErrorResponse(e, "process-name"); }   // 422 + Türkçe mesaj
  // 6. Request oluştur
  // 7. Process-specific request oluştur — hata: await rollbackCreatedRequest(newRequest.id, "process-name")
  // 8. Zinciri YAZ: await insertApprovalChain(supabase, newRequest.id, chain)
  //      catch → rollbackCreatedRequest(...) + return approvalChainErrorResponse(e, "process-name")
  // 9. Onaycıya bildirim gönder
  // 10. Response döndür
}
```

> **Rollback'i RLS'li client ile yazma.** `requests` ve detay tablolarında DELETE policy yok; `supabase.from("requests").delete()` hata vermeden 0 satır siler ve talep PENDING + onay satırsız kalır (2026-10-31, talep 2026-001990). `rollbackCreatedRequest` service role ile siler; detay/kalem/onay tabloları `requests`'e CASCADE bağlı olduğu için tek çağrı yeter.

### Adım 2.3: Mevcut API'leri Güncelle

**`app/api/my-requests/route.ts`** - Select sorgusuna ekle:
```typescript
.select(`
  *,
  [process]_request:[process]_requests(*),
  ...
`)
```

**`app/api/approvals/route.ts`** - Select sorgusuna ekle:
```typescript
.select(`
  *,
  request:requests(
    *,
    [process]_request:[process]_requests(*),
    ...
  )
`)
```

---

## Faz 3: Frontend

### Adım 3.1: Talep Formu Sayfası Oluştur

**Dosya:** `app/[process-name]/new/page.tsx`

```typescript
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { SignaturePanel } from "@/components/signature-panel";

// 1. Zod schema tanımla
const formSchema = z.object({
  field_1: z.string().min(1, "Zorunlu alan"),
  field_2: z.number().min(0, "Geçerli değer girin"),
  field_3: z.boolean(),
});

export default function NewProcessPage() {
  // 2. Form state ve imza state'leri
  // 3. İmza bilgilerini yükle
  // 4. Form submit handler
  // 5. UI render
}
```

### Adım 3.2: Ek Dosya Yükleme Alanı Ekle (ZORUNLU)

> **✅ Bu adım her süreç için zorunludur.** Faz 1'de eklenen `workflow_step_attachments` konfigürasyonunun kullanıcıya yansıması bu component ile sağlanır.

Talep formuna `<AttachmentUploader>` component'ini ekleyerek kullanıcıların ek dosya yüklemesini sağla. Component, Faz 1'de tanımlanan `workflow_step_attachments` konfigürasyonuna göre otomatik çalışır (dosya tipi, boyut ve sayı kontrolleri).

```typescript
import { AttachmentUploader } from "@/components/attachment-uploader";

// Form içinde, talep oluşturulduktan sonra göster
<AttachmentUploader
  requestId={createdRequestId}
  stepId={currentStepId}
/>
```

> **💡 Not:** `AttachmentUploader` component'i dosya tipi, boyut ve sayı kontrollerini `workflow_step_attachments` konfigürasyonuna göre otomatik yapar. Detaylı bilgi için [workflow-attachments.md](../workflow-attachments.md) dokümanına bakın.

### Adım 3.3: Menüye Ekle

**Dosya:** `components/nav-workflow.tsx`

```typescript
import { IconName } from "lucide-react";

const items = [
  // Mevcut menü öğeleri...
  {
    title: "Süreç Adı",
    url: "/[process-name]/new",
    icon: IconName,
  },
];
```

### Adım 3.4: Detay Gösterimini Güncelle

**`app/approvals/page.tsx`** ve **`app/my-requests/page.tsx`**:

1. Interface'e süreç-spesifik tip ekle
2. `getRequestSummary()` fonksiyonunu güncelle
3. Detay sheet'ine süreç-spesifik alanları ekle

```typescript
// Interface güncelleme
interface Request {
  // ...
  [process]_request?: ProcessRequest;
}

// getRequestSummary güncelleme
const getRequestSummary = (request: Request): string => {
  if (request.[process]_request) {
    return `${request.[process]_request.field_2} TL`;
  }
  return "-";
};

// Detay sheet'e ekleme
{selectedRequest.[process]_request && (
  <>
    <div className="grid grid-cols-2 gap-4">
      <div>
        <p className="text-sm font-medium text-muted-foreground">Alan 1</p>
        <p className="text-sm font-semibold">{selectedRequest.[process]_request.field_1}</p>
      </div>
    </div>
  </>
)}
```

---

## Faz 4: PDF

### Adım 4.1: PDF Template Oluştur

**Dosya:** `lib/pdf/[process]-pdf-template.tsx`

Mevcut template'leri referans al:
- `request-pdf-template.tsx` (İzin talebi)
- `salary-advance-pdf-template.tsx` (Maaş avans)

### Adım 4.2: PDF Generator'ı Güncelle

**Dosya:** `lib/pdf/generate-request-pdf.ts`

```typescript
import { ProcessPDFTemplate } from './[process]-pdf-template';

// Select sorgusuna ekle
salary_advance_request:salary_advance_requests(*),
[process]_request:[process]_requests(*),

// Template seçimi
if (request.[process]_request) {
  pdfDocument = React.createElement(ProcessPDFTemplate, { ... });
} else if (request.salary_advance_request) {
  // ...
}
```

---

## Checklist

### Yeni Süreç Ekleme Checklist

```
□ Faz 1: Veritabanı
  □ workflow_definitions kaydı oluşturuldu
  □ workflow_steps kayıtları oluşturuldu
  □ [process]_requests tablosu oluşturuldu
  □ RLS politikaları eklendi
  □ Pozisyon atamaları yapıldı (static_position_id)
  □ workflow_step_attachments konfigürasyonu eklendi

□ Faz 2: Backend
  □ lib/workflow/types.ts güncellendi
  □ app/api/[process]/route.ts oluşturuldu
  □ app/api/my-requests/route.ts güncellendi
  □ app/api/approvals/route.ts güncellendi

□ Faz 3: Frontend
  □ app/[process]/new/page.tsx oluşturuldu
  □ AttachmentUploader component'i forma eklendi
  □ components/nav-workflow.tsx güncellendi
  □ app/approvals/page.tsx güncellendi
  □ app/my-requests/page.tsx güncellendi

□ Faz 4: PDF
  □ lib/pdf/[process]-pdf-template.tsx oluşturuldu
  □ lib/pdf/generate-request-pdf.ts güncellendi

□ Test
  □ Talep oluşturma test edildi
  □ Ek dosya yükleme test edildi
  □ Onay süreci test edildi
  □ PDF indirme test edildi (ek dosyaların birleştirildiği doğrulandı)
```

---

## Örnek Süreçler

| Süreç | Doküman | Karmaşıklık |
|-------|---------|-------------|
| Maaş Avans Talebi | [salary-advance.md](./salary-advance.md) | Düşük |
| Yıllık İzin Talebi | (mevcut sistem) | Düşük |
| Sözleşme Kapağı (çok slotlu ek, onay adımında doldurulan alan, ayrı ikinci PDF) | [contract-cover.md](./contract-cover.md) | Yüksek |

---

## Dinamik Onaycılar (DYNAMIC_USER_LIST)

Bazı süreçlerde onay zincirinin bir kısmı **talep oluşturulurken** kullanıcı tarafından belirlenir (örn: "ilgili kişiler"). Bu tür adımlar için workflow engine `DYNAMIC_USER_LIST` approver type'ını destekler.

### Ne Zaman Kullanılır?

- Talep eden, onay akışına kendi seçeceği bir veya birden fazla kişi eklemek istediğinde
- Bu kişiler normal onaycı gibi davranır (`FILL_AND_SIGN` veya `SIGN_ONLY`)
- Seçim **opsiyonel** olabilir (hiç seçilmezse adım atlanır)

### Çalışma Mantığı

`workflow_steps` tablosunda **tek bir adım** olarak tanımlanır, ancak talep oluşturulduğunda `request_approvals` tablosunda **N ayrı satıra** genişler. Tüm satırlar aynı `workflow_step_id`'yi paylaşır, `sequence_order` kolonu ile sıralanır.

**Örnek tanım:**
```
step_order=1  | Talep Eden      | REQUESTER          | FILL_AND_SIGN
step_order=2  | İlgili Kişiler  | DYNAMIC_USER_LIST  | FILL_AND_SIGN   ← Dinamik
step_order=3  | Finans Müdürü   | STATIC_POSITION    | SIGN_ONLY
step_order=4  | Genel Müdür     | STATIC_POSITION    | SIGN_ONLY
```

**Talep oluşturulduğunda (3 ilgili kişi seçilmişse) `request_approvals`:**
```
sequence_order=1  | step_1 | requester       | APPROVED (auto)
sequence_order=2  | step_2 | related_person_1| PENDING ← sıradaki
sequence_order=3  | step_2 | related_person_2| PENDING
sequence_order=4  | step_2 | related_person_3| PENDING
sequence_order=5  | step_3 | finance_manager | PENDING
sequence_order=6  | step_4 | general_manager | PENDING
```

### Temel Kurallar

1. **Sıralama:** İlgili kişiler kullanıcının ekleme sırasına göre, tek tek sırayla onay verir.
2. **Bildirim:** İlk ilgili kişi APPROVED olmadan ikinciye bildirim gitmez (mevcut ardışık akışla aynı).
3. **Reddetme:** İlgili kişilerden biri reddederse **tüm süreç reddedilir** (normal davranış).
4. **Opsiyonellik:** Seçilen kişi listesi boşsa bu adıma hiç satır eklenmez, sonraki adıma geçilir.
5. **Duplikasyon:** Aynı kişi birden fazla kez seçilemez (UI tarafında engellenir).
6. **Escalation:** Kullanıcı bilinçli seçim yaptığı için `STATIC_POSITION` / `UNIT_HEAD` için geçerli olan "talep eden = onaycı" alternatif arama mantığı çalıştırılmaz.

### Süreç Eklerken Ek Adımlar

`DYNAMIC_USER_LIST` kullanan bir sürecin standart 4 faz dışında şunları da yapması gerekir:

- **Faz 1:** `workflow_steps` tanımına ilgili adım `DYNAMIC_USER_LIST` tipinde eklenir (kullanıcı tarafından elle).
- **Faz 2:** API POST endpoint'i request body'de `dynamic_approvers` alanını bekler:
  ```ts
  {
    // form alanları...
    dynamic_approvers: {
      [workflowStepId: string]: string[]  // sıralı employee_id listesi
    }
  }
  ```
  Bu değer `createApprovalChain`'e parametre olarak verilir.
- **Faz 3:** Talep formunda `<UserMultiPicker>` component'i kullanılır.
- **Faz 4:** PDF template ilgili adım için dinamik sayıda imza bloğu render etmelidir.

### Frontend Component

Kullanıcı seçimi için reusable `<UserMultiPicker>` component'i kullanılır. Çalışan arama + multi-select + sıra değiştirme özelliği sunar.

```tsx
import { UserMultiPicker } from "@/components/user-multi-picker";

<UserMultiPicker
  value={relatedPersonIds}        // string[] — employee_id listesi (sıralı)
  onChange={setRelatedPersonIds}
  excludeEmployeeIds={[currentUserEmployeeId]}  // kendini seçmeyi engelle
  label="İlgili Kişiler"
/>
```

### Reddetme Davranışı

İlgili kişilerden biri `REJECTED` seçerse:
- Tüm talebin `status = REJECTED` olur (normal akışla aynı)
- Kalan ilgili kişilere ve sonraki adımlara bildirim gönderilmez
- Onay zincirinin geri kalan satırları PENDING kalır (audit için silinmez)

---

## Ek Onaycı (Yöneticinin Zincire Kişi Eklemesi)

> 2026-09. Kapsam: yalnız Olur Yazısı (`APPROVAL_LETTER`). SQL: `sql/feature_olur_extra_approvers.sql`.

Yetkili bir onaycı (Olur'da Genel Koordinatör adımı = Genel Müdür pozisyonu), **sırası
geldiğinde** onay ekranındaki "Onaycı Ekle" ile zincire aktif çalışanlardan **zorunlu** onaycı
ekler ve kendi aralarında sıralar. Eklenenler her zaman o onaycının **hemen önünde** onay verir.

| Parça | Nerede |
|---|---|
| Yetki (adım bazlı) | `workflow_steps.can_add_extra_approvers = true` — isim/kişi değil adım/pozisyon |
| Hedef adım | Bayraklı adımdan önceki en yakın APPROVAL fazı `DYNAMIC_USER_LIST` adımı ("Ek Onaycılar"); yoksa özellik kapalı (Süreç Tanımları ekranı hata gösterir) |
| Kilitli ekler | `request_extra_approvers` — yöneticinin eklediği kişiler; talep sahibi çıkaramaz, sonraki revize turlarında da zincire girer |
| Kod | `lib/workflow/extra-approvers-shared.ts` (saf) + `lib/workflow/extra-approvers.ts` (sunucu) |
| Adaylar | `GET /api/approver-candidates` — yalnız ACTIVE + sistem hesabı (`app_users`) bağlı çalışanlar |

**İki mod** (aynı pencere, "Belgede değişiklik gerekiyor mu?"):

- **DIRECT** — `POST /api/approvals/[id]/add-approvers`. Belge değişmez; eklenenler MEVCUT turda
  yöneticinin satırının önüne girer (`insert_extra_approvers_before` RPC: kaydırma + ekleme tek
  transaction, talep satırı kilitli, yalnız service_role). `current_step` değişmez → ilk eklenen
  kişiyi gösterir. Onlar onaylayınca sıra yöneticiye döner; önceki onaylar geçerli kalır.
- **REVISION** — `POST /api/approvals/[id]/request-revision` + `extraApproverIds`. Kişiler kilitli
  olarak kaydedilir; talep sahibi düzenleyip/yeniden gönderince resubmit yeni turu standart
  onaycılar + talep sahibinin seçtikleri + kilitli ekler (en sonda, yöneticinin önünde) ile kurar.

**Talep sahibi** de Olur oluştururken/düzenlerken aynı dinamik adıma opsiyonel ek onaycı seçebilir
(`dynamic_approvers`, sunucuda doğrulanır). **Kurallar:** aynı kişi iki kez eklenemez; talep sahibi,
yöneticinin kendisi ve zincirde zaten olan kişi eklenemez; talep başına en fazla 10 ek onaycı.
Bayraklı süreçte `createApprovalChain` dinamik listedeki standart onaycıları/talep edeni düşürür
(kişi imzasını asıl adımında atar). PDF (Olur) imza kolonlarını `sequence_order`'a göre dizer; ek
onaycının başlığı kişinin güncel pozisyonudur.

**Yeni sürece açmak:** Table Editor'dan (1) hedef adımdan önce `DYNAMIC_USER_LIST` adımı, (2) yetkili
adımda `can_add_extra_approvers = true`. Kod tarafı genel; o sürecin formuna `ExtraApproversField`
(`components/extra-approvers/`) eklenir ve PDF şablonu dinamik satırları `sequence_order` ile sıralamalıdır.

---

## Vekalet (Approval Delegation)

> Faz B (2026-09), belge türü bazlı genişleme REBV-51 (2026-12-05). Tasarım/kararlar: [../onay-havuzu-ve-vekalet-plan.md](../onay-havuzu-ve-vekalet-plan.md).

Bir onaycı izindeyken belirlediği vekil, onun **PENDING onay satırlarını** vekalet penceresi
içinde görür ve işler (onay / red / revize isteği / YKB taraması yükleme). **Satır taşınmaz**;
yetki işlem anında çözülür, vekalet bitince satır kendiliğinden onaycıya "geri döner".

| Parça | Nerede |
|---|---|
| Vekalet kaydı | `approval_delegations` (delegator, delegate, süreç, `starts_at`/`ends_at`, `status`); belge türü başına bir satır, aynı kayıttaki türler `group_id` paylaşır (liste/iptal/e-posta grup üzerinden, API'de id = group_id); çakışan aktif vekalet tür bazında EXCLUDE ile engelli |
| Fiilen yapan | `request_approvals.acted_by_employee_id` (NULL = onaycının kendisi) |
| **Tek yetki kaynağı** | DB: `public.can_act_on_approval(approval_id)` — RLS update politikası ve `v_user_pending_approvals` bunu kullanır. Kod: `lib/workflow/delegation.ts` → `resolveActingRights()` (RPC ile aynı fonksiyon) |
| Kapsam | Tüm aktif süreçler − `DELEGATION_EXCLUDED_WORKFLOW_CODES` (`lib/workflow/delegation.ts`; İK onay formları — ücret yalnız İK + GM). Yeni PDF şablonu yazarken imzayı `withOnBehalfNote()` (`lib/pdf/on-behalf-note.tsx`) ile sar |
| UI | Tanımlama yalnız `delegations.manage_all` (Genel Müdür = Admin, Yönetici): Profil → "Vekalet" kartı (kendi adına) ve `/delegations` (herkes adına), çoklu belge türü seçimi; diğer kullanıcılar profilde yalnız aldıkları vekâletleri görür. Onay detayında "vekaleten" şeridi, listelerde rozet |
| Bildirim | `notifyApprover` aktif vekile de gönderir; `notifyDelegationAssigned/Cancelled` |
| PDF | Vekilin **kendi** imzası + altında "Vekaleten: <vekil>" etiketi; ad/ünvan kolonu onaycınındır (`generate-request-pdf.ts` + tüm şablonlar). Kaşeli belge: kaşenin altında "X adına vekaleten: Y" (`stamp-pdf.ts`) |
| Erişim | Vekil talebi, form detayını ve ekleri onaycı gibi görür: RLS `private.rls_approver_request_ids()` (requests + 13 detay/ek politikası), rotalar `hasApproverAccessToRequest()` (PDF, ek indir/önizle/liste, kaşe orijinali, ek yükleme) |

**Kurallar (DB fonksiyonunda kodlu):** transitif değil (vekilin vekili yok); vekil talebin sahibi
ise o talepte işlem yapamaz; `approver_employee_id` değiştirilemez; `acted_by` yalnız işlemi
yapan kişi olabilir. **Kod tarafı:** vekaleten verilen onay, vekilin kendi ileriki SIGN_ONLY
adımlarını otomatik onaylamaz (forward auto-approve kapalı).

**Yeni route yazarken:** onaycı kontrolü için `approval.approver_employee_id === me`
KARŞILAŞTIRMASI YAPMA — `resolveActingRights(supabase, approvalId, approverEmployeeId, me)`
kullan ve `request_approvals` güncellemesine `acted_by_employee_id` yaz. Talebe erişim kontrolünde de `.eq("approver_employee_id", me)` yazma — `hasApproverAccessToRequest()`; yeni detay tablosu RLS'inde onaycı dalı `r.id IN (SELECT private.rls_approver_request_ids())`. SQL: `sql/feature_approval_delegation_v1.sql` (+ `_v1b_notification_types.sql`), `sql/feature_rebv51_*.sql`.

---

## Notlar

> **Mevcut tanımları görmek için:** panel → **Süreç Yönetimi → Süreç Tanımları** (`/workflow-definitions`, ORG_ADMIN). Adımlar, onaycı tipleri, sabit pozisyonların güncel sahipleri, ek dosya konfigürasyonu ve birim amirleri tek ekranda; motorun çözümleyemeyeceği durumlar (boş pozisyon, çift atama, pasif çalışan) uyarı olarak işaretlenir. **Sabit pozisyonlu adımın pozisyonu (ve adı) buradan değiştirilebilir** ("Pozisyonu değiştir"; boş/çift atamalı/pasif çalışanlı pozisyon seçilemez, yalnız yeni talepleri etkiler, her değişiklik `workflow_step_changes`'e loglanır). Diğer her şey (adım ekleme/sıralama, onaycı tipi, başlatıcılar, ekler) salt okunur — hâlâ Table Editor / SQL. Veri katmanı: `lib/workflow/config-overview.ts`, yazma: `PATCH /api/workflow-steps/[id]`.

### Önemli Noktalar

1. **Workflow Code**: Her zaman `UPPER_SNAKE_CASE` kullan
2. **İlk Adım**: Her zaman `REQUESTER` + `FILL_AND_SIGN` olmalı
3. **RLS**: Güvenlik için mutlaka RLS politikaları ekle
4. **Rollback**: Zinciri `resolveApprovalChain` ile kayıttan önce çöz; sonraki hatalarda `rollbackCreatedRequest` kullan (bkz. Adım 2.2)
5. **Bildirim**: Talep oluşturulduğunda onaycıya bildirim gönder
6. **Alternatif Onaycı**: Talep eden = onaycı durumunda sistem otomatik olarak aynı birimde veya üst birimde alternatif arar

### Onaycı Belirleme Mantığı

```
STATIC_POSITION adımında:
┌─────────────────────────────────────────────────────────────┐
│ 1. Pozisyondaki kişiyi bul                                  │
│ 2. Onaycı = Talep Eden mi?                                  │
│    ├── Hayır → Normal şekilde ata                           │
│    └── Evet → Alternatif ara:                               │
│        ├── Aynı birimde başka biri var mı? (level_band ↑)   │
│        │   ├── Evet → Ona ata                               │
│        │   └── Hayır → Üst birime git                       │
│        ├── Üst birimde biri var mı?                         │
│        │   ├── Evet → Ona ata                               │
│        │   └── Hayır → Daha üst birime git                  │
│        └── Hiç kimse bulunamadı → Self-approval             │
└─────────────────────────────────────────────────────────────┘
```

### Sık Yapılan Hatalar

- ❌ `static_position_id` atamayı unutmak
- ❌ API select sorgularına yeni tabloyu eklememek
- ❌ Frontend interface'lerini güncellememek
- ❌ RLS politikalarını eklememek
- ❌ Route'ta `approver_employee_id === me` ile yetki kontrolü yazmak (vekalet kırılır — `resolveActingRights` kullan)

---

*Son güncelleme: 2026-12-05 (Vekalet bölümü — REBV-51)*

