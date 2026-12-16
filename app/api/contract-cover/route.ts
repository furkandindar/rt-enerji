import { createListHandler, createCreateHandler } from "@/lib/hr-approval/api";
import { CONTRACT_COVER_API } from "@/lib/contract-cover/api-config";

// GET  /api/contract-cover — Sözleşme Kapağı listesi (mine | department: RLS'in gösterdiği tümü)
// POST /api/contract-cover — yeni Sözleşme Kapağı (ekler talep açıldıktan sonra yüklenir)
export const GET = createListHandler(CONTRACT_COVER_API);
export const POST = createCreateHandler(CONTRACT_COVER_API);
