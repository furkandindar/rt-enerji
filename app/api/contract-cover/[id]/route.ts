import { createUpdateHandler } from "@/lib/hr-approval/api";
import { CONTRACT_COVER_API } from "@/lib/contract-cover/api-config";

// PATCH /api/contract-cover/[id] — talep sahibi Taslak/Revize'de kapak + İletişim Formu'nu günceller
export const PATCH = createUpdateHandler(CONTRACT_COVER_API);
