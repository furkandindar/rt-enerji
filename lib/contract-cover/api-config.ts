// Sözleşme Kapağı API yapılandırması — İK onay formlarının ortak işleyicilerini
// (lib/hr-approval/api.ts) kullanır: zincir talepten önce çözülür, detay RLS'li
// oturumla yazılır, revizede PATCH + /api/requests/[id]/resubmit.
import type { HrApprovalApiConfig } from "@/lib/hr-approval/api";
import { CONTRACT_COVER_CODE } from "./constants";
import { parseContractCoverInput, type ContractCoverInput } from "./forms";

export const CONTRACT_COVER_API: HrApprovalApiConfig<ContractCoverInput> = {
  workflowCode: CONTRACT_COVER_CODE,
  detailTable: "contract_cover_requests",
  relation: "contract_cover_request",
  listColumns: "project_name, counterparty_name, contract_no, company:companies(name)",
  context: "contract-cover",
  parse: parseContractCoverInput,
  // Şirket aktif olmalı ve kaşesi tanımlı olmalı: Genel Müdür adımında sözleşme
  // bu kaşeyle basılır (stamps.company_id). Kaşesiz şirketle talep açılmaz.
  validate: async (supabase, data) => {
    const [{ data: company }, { data: stamp }] = await Promise.all([
      supabase.from("companies").select("id, is_active").eq("id", data.company_id).maybeSingle(),
      supabase.from("stamps").select("id").eq("company_id", data.company_id).eq("is_active", true).maybeSingle(),
    ]);
    if (!company || !company.is_active) return "Seçilen şirket bulunamadı veya pasif";
    if (!stamp) return "Seçilen şirketin kaşesi tanımlı değil; Bilgi İşlem ile iletişime geçin";
    return null;
  },
};
