import { DepartmentProcessListPage } from "@/components/department-processes/department-process-list";

// Sözleşme Kapağı listesi (yalnız Hukuk Birimi açar — REBV-46 comment 10833):
// başlatıcı birim tüm kapakları görür; kapsamı RLS belirler (contract_cover_requests_select).
export default function ContractCoverListPage() {
  return (
    <DepartmentProcessListPage
      config={{
        workflowCode: "CONTRACT_COVER",
        pageTitle: "Sözleşme Kapakları",
        pageDescription: "Hukuk biriminin hazırladığı sözleşme kapaklarını görüntüleyin",
        newButtonLabel: "Yeni Sözleşme Kapağı",
        newRoute: "/contract-cover/new",
        apiPath: "/api/contract-cover",
        columns: {
          requesterHeader: "Sözleşme İlgilisi",
          documentNo: { header: "Sözleşme No / Adı", path: "contract_cover_request.contract_no" },
        },
      }}
    />
  );
}
