"use client";

// Sözleşme Kapağı formunun sayfa kurulumu: talep sahibinin imzası, kaşesi tanımlı
// şirketler ve 1. adımın ek dosya slotları (attachment_key ile).

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { SignatureFont } from "@/lib/signature/types";
import type { AttachmentRules } from "@/lib/attachments/pending-files";
import {
  CONTRACT_ATTACHMENT_SLOTS,
  CONTRACT_COVER_CODE,
  type ContractAttachmentKey,
} from "@/lib/contract-cover/constants";

export interface ContractCoverCompanyOption {
  id: string;
  name: string;
}

export interface ContractAttachmentSlot {
  key: ContractAttachmentKey;
  configId: string;
  label: string;
  hint: string;
  isRequired: boolean;
  rules: AttachmentRules;
}

export function useContractCoverSetup() {
  const [loading, setLoading] = useState(true);
  const [signatureInfo, setSignatureInfo] = useState<{
    signatureText: string | null;
    signatureFont: SignatureFont | null;
  }>({ signatureText: null, signatureFont: null });
  const [companies, setCompanies] = useState<ContractCoverCompanyOption[]>([]);
  const [slots, setSlots] = useState<ContractAttachmentSlot[]>([]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const loadSignature = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: appUser } = await supabase
        .from("app_users")
        .select("employee:employees(signature_text, signature_font)")
        .eq("id", user.id)
        .single();
      const employee = (appUser as { employee?: { signature_text: string | null; signature_font: string | null } | null } | null)
        ?.employee;
      if (employee && !cancelled) {
        setSignatureInfo({
          signatureText: employee.signature_text,
          signatureFont: employee.signature_font as SignatureFont | null,
        });
      }
    };

    // Yalnız kaşesi tanımlı aktif şirketler: Genel Müdür adımında bu kaşe basılır
    const loadCompanies = async () => {
      const [{ data: companyRows }, { data: stampRows }] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name")
          .eq("is_active", true)
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase.from("stamps").select("company_id").eq("is_active", true).not("company_id", "is", null),
      ]);
      const stamped = new Set((stampRows ?? []).map((s) => s.company_id));
      if (!cancelled) setCompanies((companyRows ?? []).filter((c) => stamped.has(c.id)));
    };

    const loadSlots = async () => {
      const { data: wfDef } = await supabase
        .from("workflow_definitions")
        .select("id")
        .eq("code", CONTRACT_COVER_CODE)
        .maybeSingle();
      if (!wfDef) return;
      const { data: step } = await supabase
        .from("workflow_steps")
        .select("id")
        .eq("workflow_definition_id", wfDef.id)
        .eq("step_order", 1)
        .maybeSingle();
      if (!step) return;
      const { data: configs } = await supabase
        .from("workflow_step_attachments")
        .select("id, attachment_key, label, is_required, allowed_mime_types, max_file_size_bytes, max_files")
        .eq("workflow_step_id", step.id);
      if (!configs || cancelled) return;
      const byKey = new Map(configs.filter((c) => c.attachment_key).map((c) => [c.attachment_key as string, c]));
      setSlots(
        CONTRACT_ATTACHMENT_SLOTS.flatMap(({ key, hint }) => {
          const c = byKey.get(key);
          if (!c) return [];
          return [
            {
              key,
              configId: c.id,
              label: c.label,
              hint,
              isRequired: c.is_required,
              rules: {
                allowedMimeTypes: c.allowed_mime_types,
                maxFileSizeBytes: c.max_file_size_bytes ?? 20 * 1024 * 1024,
                maxFiles: c.max_files ?? 1,
              },
            },
          ];
        })
      );
    };

    Promise.all([loadSignature(), loadCompanies(), loadSlots()])
      .catch((err) => console.error("[contract-cover-form] setup load failed:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { loading, signatureInfo, companies, slots };
}
