import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';
import { format } from 'date-fns';
import { SignatureFont } from '@/lib/signature/types';
import type { PdfApproval, SignatureInfo } from './types';
import { CoverHeader, CoverFooter, FOOTER_RESERVED_BOTTOM, breakLongTokens } from './approval-cover-shared';
import { formatMoney } from '@/lib/currency';
import {
  ASSISTANT_NOTICE_ITEMS,
  ASSISTANT_NOTICE_TEXT,
  CONTRACT_FINAL_APPROVER,
  STAMP_DUTY_PRINCIPLE,
} from '@/lib/contract-cover/constants';
import {
  formatContractAmount,
  formatContractType,
  formatParties,
  formatPaymentMethod,
  formatPricingType,
  formatStampDutyShare,
  readPaymentSchedule,
  splitStampDuty,
  type ContractCoverRecord,
} from '@/lib/contract-cover/display';

// Sözleşme Kapağı (REBV-46) — "SÖZLEŞME ÖZET BİLGİ / İMZA FORMU" (kağıt: xlsx).
// Kapak Yönetim Kurulu Başkanı'na ıslak imzaya gider; imzalı taramasını yönetici
// asistanı son adımda yükler (ykb_signed_pdf). İnceleyen satırları aktif turun
// onay zincirinden (1. adım = gönderim ve YKB tarama adımı hariç) gelir.

Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-light-webfont.ttf', fontWeight: 300 },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-regular-webfont.ttf', fontWeight: 400 },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-medium-webfont.ttf', fontWeight: 500 },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-bold-webfont.ttf', fontWeight: 700 },
  ],
});
Font.register({ family: 'Ballet', src: 'https://fonts.gstatic.com/s/ballet/v27/QGYyz_MYZA-HM4NjuGOVnUEXme1I4Xi3C4G-EiAou6Y.ttf' });
Font.register({ family: 'Great Vibes', src: 'https://fonts.gstatic.com/s/greatvibes/v18/RWmMoKWR9v4ksMfaWd_JN-XCg6UKDXlq.ttf' });
Font.register({ family: 'Sacramento', src: 'https://fonts.gstatic.com/s/sacramento/v15/buEzpo6gcdjy0EiZMBUG0CoV_NxLeiw.ttf' });

const signatureFontMap: Record<SignatureFont, string> = {
  'Ballet': 'Ballet',
  'Great Vibes': 'Great Vibes',
  'Sacramento': 'Sacramento',
};

const c = {
  black: '#000000',
  grey: '#666666',
  head: '#D9E2F3',
  light: '#F2F2F2',
};

const styles = StyleSheet.create({
  page: { paddingTop: 28, paddingHorizontal: 30, paddingBottom: FOOTER_RESERVED_BOTTOM, fontSize: 8.5, fontFamily: 'Roboto' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  metaText: { fontSize: 8.5 },
  metaLabel: { fontWeight: 700 },

  table: { borderWidth: 1, borderColor: c.black },
  row: { flexDirection: 'row', borderTopWidth: 1, borderColor: c.black, minHeight: 17 },
  rowFirst: { borderTopWidth: 0 },
  cell: { paddingVertical: 3, paddingHorizontal: 4, justifyContent: 'center' },
  cellBorder: { borderRightWidth: 1, borderColor: c.black },
  label: { fontWeight: 700, fontSize: 8 },
  value: { fontSize: 8.5 },
  small: { fontSize: 7, color: c.grey, marginTop: 1 },
  idx: { width: 18, alignItems: 'center' },
  headCell: { backgroundColor: c.head },
  sectionTitle: { fontSize: 10, fontWeight: 700, textAlign: 'center', paddingVertical: 3, backgroundColor: c.head },

  // İnceleyen tablosu
  revName: { width: '28%' },
  revNote: { width: '44%' },
  revSign: { width: '28%', alignItems: 'center' },
  sigText: { fontSize: 15, marginBottom: 1 },
  sigPending: { fontSize: 7, color: c.grey },
  sigDate: { fontSize: 6.5, color: c.grey },
  onBehalf: { fontSize: 6, color: '#6B7280' },

  // Onay + bildirim
  approvalBox: { flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: c.black, minHeight: 64 },
  noticeBox: { flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: c.black },
  checkItem: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, marginBottom: 3 },
});

const fmtDate = (v: string | null | undefined) => {
  if (!v) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v;
};

const yesNoTr = (v: boolean | null | undefined, yes = 'EVET', no = 'HAYIR') => (v ? yes : no);

interface ContractCoverPDFTemplateProps {
  request: { request_no?: string | null; created_at: string };
  contractRequest: ContractCoverRecord;
  approvals: PdfApproval[];
  signatures?: Record<string, SignatureInfo>;
}

const isYkbStep = (a: PdfApproval) =>
  a.workflow_step?.phase === 'COMPLETION' && a.workflow_step?.form_section_key === 'ykb_signed_pdf';

export const ContractCoverPDFTemplate: React.FC<ContractCoverPDFTemplateProps> = ({
  request,
  contractRequest: r,
  approvals,
  signatures = {},
}) => {
  const schedule = readPaymentSchedule(r.payment_schedule);
  const split = splitStampDuty(r.stamp_duty_amount, r.stamp_duty_company_share_pct);

  // İnceleyenler: gönderim satırı (1. adım) ve YKB tarama adımı hariç, zincir sırasıyla
  const reviewers = approvals
    .filter((a) => !isYkbStep(a) && (a.workflow_step?.step_order ?? 0) > 1)
    .sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0));

  const renderSignature = (a: PdfApproval) => {
    if (a.status === 'REJECTED') return <Text style={{ fontSize: 8, fontWeight: 700, color: '#DC2626' }}>Reddedildi</Text>;
    const sig = a.status === 'APPROVED' ? signatures[a.approver?.id] : undefined;
    if (!sig) return <Text style={styles.sigPending}>İmza</Text>;
    return (
      <>
        <Text style={[styles.sigText, { fontFamily: signatureFontMap[sig.font] }]}>{sig.text}</Text>
        {sig.onBehalfNote ? <Text style={styles.onBehalf}>{sig.onBehalfNote}</Text> : null}
        {a.decided_at ? <Text style={styles.sigDate}>{format(new Date(a.decided_at), 'dd.MM.yyyy HH:mm')}</Text> : null}
      </>
    );
  };

  const roleLabel = (a: PdfApproval) => {
    if (a.workflow_step?.approver_type === 'REQUESTER') return 'Sözleşme İlgilisi';
    return a.workflow_step?.static_position?.title || a.workflow_step?.name || '';
  };

  const numbered: Array<{ label: string; value: React.ReactNode }> = [
    { label: 'TARAFLAR', value: breakLongTokens(formatParties(r)) },
    { label: 'KONU', value: r.subject },
    {
      label: 'SÖZLEŞME BAŞLANGIÇ VE BİTİŞ TARİHLERİ',
      value: `Başlangıç: ${fmtDate(r.start_date)}     Bitiş: ${fmtDate(r.end_date)}`,
    },
    { label: 'SÖZLEŞME İMZA (YÜRÜRLÜK) TARİHİ', value: fmtDate(r.signing_date) },
    { label: 'SÖZLEŞME SÜRESİ', value: r.duration_text || '-' },
    {
      label: 'SÖZLEŞME BAŞLANGICI ŞARTA BAĞLI MI?',
      value: r.has_precondition ? `EVET — ${r.precondition_detail ?? ''}` : 'HAYIR',
    },
    {
      label: 'GECİKME TAZMİNATI / CEZAİ\nŞART VAR MI? ORANI',
      value: r.has_penalty ? `VAR — ${r.penalty_rate ?? ''}` : 'YOK',
    },
    {
      label: 'AVANS ÖDEME YAPILACAK MI?\nTM ALINACAK MI?',
      value: [
        `Avans: ${r.has_advance_payment ? `EVET (${r.advance_rate ?? '-'})` : 'HAYIR'}`,
        `TM: ${
          r.has_guarantee_letter
            ? `VAR${r.guarantee_rate ? ` (${r.guarantee_rate})` : ''}${r.guarantee_expiry_date ? ` — son gün ${fmtDate(r.guarantee_expiry_date)}` : ''}`
            : 'YOK'
        }`,
      ].join('     '),
    },
    {
      label: 'ÖDEME ŞEKLİ VE DÜZENİ',
      value: (
        <View>
          <Text style={styles.value}>
            {formatPaymentMethod(r.payment_method).toLocaleUpperCase('tr-TR')}
            {r.payment_method === 'INSTALLMENTS' && r.payment_followup_person
              ? ` — Takip ilgilisi: ${r.payment_followup_person}`
              : ''}
          </Text>
          {schedule.length > 0 && (
            <Text style={styles.small}>
              {schedule
                .map(
                  (row) =>
                    `${fmtDate(row.due_date)}${row.amount !== null ? ` · ${formatMoney(row.amount, r.contract_currency)}` : ''}${
                      row.description ? ` · ${row.description}` : ''
                    }`
                )
                .join('   |   ')}
            </Text>
          )}
        </View>
      ),
    },
    {
      label: 'DAMGA VERGİSİ TUTARI VE PAYLAŞIMI',
      value: (
        <View>
          <Text style={styles.value}>
            {r.stamp_duty_amount === null ? '-' : formatMoney(Number(r.stamp_duty_amount), 'TRY')}
            {'     '}Ödeyecek taraf: {formatStampDutyShare(r.stamp_duty_company_share_pct)}
            {split ? ` (${formatMoney(split.ours, 'TRY')} / ${formatMoney(split.theirs, 'TRY')})` : ''}
          </Text>
          {r.stamp_duty_note ? <Text style={styles.small}>{r.stamp_duty_note}</Text> : null}
          <Text style={styles.small}>{STAMP_DUTY_PRINCIPLE}</Text>
        </View>
      ),
    },
  ];
  if (r.notes) numbered.push({ label: 'AÇIKLAMA', value: r.notes });

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap>
        <CoverHeader title="SÖZLEŞME ÖZET BİLGİ / İMZA FORMU" />

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            <Text style={styles.metaLabel}>Şirket: </Text>
            {r.company?.name ?? '-'}
          </Text>
          <Text style={styles.metaText}>
            <Text style={styles.metaLabel}>Talep No: </Text>
            {request.request_no ?? '-'}
            {'    '}
            <Text style={styles.metaLabel}>Tarih: </Text>
            {format(new Date(request.created_at), 'dd.MM.yyyy')}
          </Text>
        </View>

        {/* Üst bilgi (xlsx C1–C3) */}
        <View style={styles.table}>
          <View style={[styles.row, styles.rowFirst]}>
            <View style={[styles.cell, styles.cellBorder, styles.headCell, { width: '30%' }]}>
              <Text style={styles.label}>PROJE ADI</Text>
            </View>
            <View style={[styles.cell, { width: '70%' }]}>
              <Text style={styles.value}>{r.project_name}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.cellBorder, styles.headCell, { width: '30%' }]}>
              <Text style={styles.label}>SÖZLEŞME BEDELİ</Text>
            </View>
            <View style={[styles.cell, styles.cellBorder, { width: '40%' }]}>
              <Text style={styles.value}>{formatContractAmount(r)}</Text>
            </View>
            <View style={[styles.cell, { width: '30%' }]}>
              <Text style={styles.value}>{formatPricingType(r.pricing_type).toLocaleUpperCase('tr-TR')}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.cellBorder, styles.headCell, { width: '30%' }]}>
              <Text style={styles.label}>SÖZLEŞME FORMU NUMARASI</Text>
            </View>
            <View style={[styles.cell, styles.cellBorder, { width: '25%' }]}>
              <Text style={styles.value}>{r.contract_no ?? '—'}</Text>
            </View>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text style={styles.value}>
                TİP SÖZLEŞME: {yesNoTr(r.is_template_contract)}{'    '}SÖZLEŞME TÜRÜ:{' '}
                {formatContractType(r).toLocaleUpperCase('tr-TR')}
              </Text>
            </View>
          </View>
        </View>

        {/* Numaralı özet */}
        <View style={[styles.table, { marginTop: 8 }]}>
          <Text style={styles.sectionTitle}>SÖZLEŞME ÖZET BİLGİLERİ</Text>
          {numbered.map((item, i) => (
            <View key={item.label} style={styles.row} wrap={false}>
              <View style={[styles.cell, styles.cellBorder, styles.idx]}>
                <Text style={styles.label}>{i + 1}</Text>
              </View>
              <View style={[styles.cell, styles.cellBorder, { width: '32%' }]}>
                <Text style={styles.label}>{item.label}</Text>
              </View>
              <View style={[styles.cell, { flex: 1 }]}>
                {typeof item.value === 'string' ? <Text style={styles.value}>{item.value}</Text> : item.value}
              </View>
            </View>
          ))}
        </View>

        {/* İnceleyenler */}
        <View style={[styles.table, { marginTop: 8 }]} wrap={false}>
          <View style={[styles.row, styles.rowFirst]}>
            <View style={[styles.cell, styles.cellBorder, styles.headCell, styles.revName]}>
              <Text style={styles.label}>İNCELEYEN</Text>
            </View>
            <View style={[styles.cell, styles.cellBorder, styles.headCell, styles.revNote]}>
              <Text style={styles.label}>AÇIKLAMALAR</Text>
            </View>
            <View style={[styles.cell, styles.headCell, styles.revSign]}>
              <Text style={styles.label}>YORUM VE İMZA</Text>
            </View>
          </View>
          {reviewers.map((a, i) => (
            <View key={a.id ?? i} style={[styles.row, { minHeight: 34 }]}>
              <View style={[styles.cell, styles.cellBorder, styles.revName]}>
                <Text style={styles.value}>
                  {a.approver?.first_name} {a.approver?.last_name}
                </Text>
                <Text style={styles.small}>{roleLabel(a)}</Text>
              </View>
              <View style={[styles.cell, styles.cellBorder, styles.revNote]}>
                <Text style={styles.value}>{a.comment ?? ''}</Text>
              </View>
              <View style={[styles.cell, styles.revSign]}>{renderSignature(a)}</View>
            </View>
          ))}
        </View>

        {/* ONAY — Yönetim Kurulu Başkanı (sistem dışı, ıslak imza) */}
        <View style={styles.approvalBox} wrap={false}>
          <View style={[styles.cell, styles.cellBorder, styles.headCell, { width: '28%', alignItems: 'center' }]}>
            <Text style={[styles.label, { fontSize: 10 }]}>ONAY</Text>
          </View>
          <View style={[styles.cell, { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 }]}>
            <Text style={[styles.value, { fontWeight: 700 }]}>{CONTRACT_FINAL_APPROVER.name}</Text>
            <Text style={styles.small}>{CONTRACT_FINAL_APPROVER.title}</Text>
          </View>
        </View>

        {/* BİLDİRİM — asistan */}
        <View style={styles.noticeBox} wrap={false}>
          <View style={[styles.cell, styles.cellBorder, styles.headCell, { width: '28%', alignItems: 'center' }]}>
            <Text style={[styles.label, { fontSize: 10 }]}>BİLDİRİM</Text>
          </View>
          <View style={[styles.cell, styles.cellBorder, { width: '44%' }]}>
            <Text style={{ fontSize: 7.5 }}>{ASSISTANT_NOTICE_TEXT}</Text>
          </View>
          <View style={[styles.cell, { width: '28%' }]}>
            {ASSISTANT_NOTICE_ITEMS.map((item) => (
              <View key={item} style={styles.checkItem}>
                <Text>{item}</Text>
                <Text style={{ color: c.grey }}>..../..../........</Text>
              </View>
            ))}
          </View>
        </View>

        <CoverFooter />
      </Page>
    </Document>
  );
};
