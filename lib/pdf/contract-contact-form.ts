import React from 'react';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ContractContactFormPDFTemplate } from './contract-contact-form-pdf-template';
import type { ContractCoverRecord } from '@/lib/contract-cover/display';

/**
 * Sözleşme Kapağı'nın İletişim Formu PDF'i (REBV-46). Kapak PDF'inden ayrı belgedir:
 * Genel Müdür adımında kaşe + imza basılır ve birleşik arşive girer (Faz 2).
 * Yetki kontrolü çağırandadır (ör. authorizePdfAccess); client RLS'li veya service role olabilir.
 */
export async function generateContractContactFormPDF(opts: {
  requestId: string;
  supabase: SupabaseClient;
}): Promise<Buffer> {
  const { data, error } = await opts.supabase
    .from('contract_cover_requests')
    .select('*, company:companies(id, name)')
    .eq('request_id', opts.requestId)
    .single();
  if (error || !data) {
    throw new Error(`Sözleşme kapağı bulunamadı: ${opts.requestId} ${error?.message ?? ''}`.trim());
  }
  const doc = React.createElement(ContractContactFormPDFTemplate, {
    contractRequest: data as ContractCoverRecord,
  }) as React.ReactElement<DocumentProps>;
  return Buffer.from(await renderToBuffer(doc));
}
