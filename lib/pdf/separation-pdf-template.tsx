import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, Image, Svg, Path, Line } from '@react-pdf/renderer';
import { format } from 'date-fns';
import { SignatureFont } from '@/lib/signature/types';
import type { PdfApproval, PdfRequest, PdfRequester, SignatureInfo } from './types';
import { withOnBehalfNote } from './on-behalf-note';
import {
  SEPARATION_FORM_META,
  SEPARATION_SPLIT_SECTIONS,
  checklistItemsByKey,
  getChainSectionKeys,
  resolveSignerSectionKey,
  separationSectionConfig,
} from '@/lib/approvals/constants';
import { formatTrDate } from '@/lib/timezone';
import path from 'path';

const getLogoPath = () => path.join(process.cwd(), 'public', 'logo.png');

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

const signatureFontMap: Record<SignatureFont, string> = { 'Ballet': 'Ballet', 'Great Vibes': 'Great Vibes', 'Sacramento': 'Sacramento' };

const colors = { red: '#CC0000', redLight: '#FFF0F0', black: '#000000', white: '#FFFFFF' };

/**
 * Yerleşim yoğunluğu. Form tek sayfa (kâğıda basılıp ıslak imzalanıyor); normal
 * düzende sığmazsa generate-request-pdf.ts aynı veriyi 'compact' ile yeniden
 * render eder (uzun açıklamalarda imza bandı 2. sayfaya düşüyordu — 2026-001706).
 */
export type SeparationPdfDensity = 'normal' | 'compact';

function makeStyles(density: SeparationPdfDensity) {
  const c = density === 'compact';
  return StyleSheet.create({
    page: { padding: c ? 16 : 20, fontSize: 8, fontFamily: 'Roboto', backgroundColor: colors.white },
    headerContainer: { flexDirection: 'row', borderWidth: 1, borderColor: colors.black },
    // Başlık bandı küçültüldü (logo 40→30, yükseklik ~52→~38pt) — liste + imza bandına yer
    logoCell: { width: 50, padding: c ? 3 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center', alignItems: 'center' },
    logoImage: { width: c ? 26 : 30, height: c ? 26 : 30 },
    titleCell: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: c ? 3 : 4 },
    titleText: { fontSize: 12, fontWeight: 700 },
    revisionCell: { width: 80, padding: c ? 3 : 4, borderLeftWidth: 1, borderColor: colors.black, justifyContent: 'center', alignItems: 'center' },
    revisionText: { fontSize: 6.5 },
    // Formun başındaki Genel Koordinatör talimatı
    introContainer: { borderWidth: 1, borderTopWidth: 0, borderColor: colors.black, paddingVertical: c ? 2 : 3, paddingHorizontal: c ? 4 : 5 },
    introText: { fontSize: c ? 6.5 : 7 },
    introSignature: { fontWeight: 700 },
    infoContent: { flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: colors.black },
    infoLeftColumn: { width: '50%', borderRightWidth: 1, borderColor: colors.black },
    infoRightColumn: { width: '50%' },
    infoRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.black, minHeight: c ? 15 : 18 },
    infoRowLast: { flexDirection: 'row', minHeight: c ? 15 : 18 },
    infoLabelCell: { width: '45%', backgroundColor: colors.redLight, padding: c ? 2.5 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    infoValueCell: { width: '55%', padding: c ? 2.5 : 4, justifyContent: 'center' },
    labelText: { fontSize: 7, fontWeight: 500 },
    valueText: { fontSize: 7 },
    financialContainer: { borderWidth: 1, borderTopWidth: 0, borderColor: colors.black },
    financialHeader: { flexDirection: 'row', backgroundColor: colors.red, borderBottomWidth: 1, borderColor: colors.black },
    financialHeaderCell: { padding: c ? 3 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    financialHeaderCellLast: { padding: c ? 3 : 4, justifyContent: 'center' },
    financialHeaderText: { fontSize: 7, fontWeight: 700, textAlign: 'center', color: colors.white },
    financialRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.black, minHeight: c ? 14 : 18 },
    financialRowLast: { flexDirection: 'row', minHeight: c ? 14 : 18 },
    financialCell: { padding: c ? 2 : 3, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    financialCellLast: { padding: c ? 2 : 3, justifyContent: 'center' },
    financialCellText: { fontSize: 7 },
    financialCellCenter: { fontSize: 7, textAlign: 'center' },
    tableContainer: { borderWidth: 1, borderTopWidth: 0, borderColor: colors.black },
    tableHeader: { flexDirection: 'row', backgroundColor: colors.red, borderBottomWidth: 1, borderColor: colors.black },
    tableHeaderCell: { padding: c ? 3 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    tableHeaderCellLast: { padding: c ? 3 : 4, justifyContent: 'center' },
    tableHeaderText: { fontSize: 7, fontWeight: 700, textAlign: 'center', color: colors.white },
    // Normal 18: 20'de 24 satırlık listeyle imza bandı 2. sayfaya taşıyordu (2026-001706)
    tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.black, minHeight: c ? 14 : 18 },
    tableRowLast: { flexDirection: 'row', minHeight: c ? 14 : 18 },
    tableCell: { padding: c ? 2 : 3, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    tableCellLast: { padding: c ? 2 : 3, justifyContent: 'center' },
    tableCellText: { fontSize: c ? 6.5 : 7 },
    tableCellCenter: { fontSize: c ? 6.5 : 7, textAlign: 'center' },
    // Formun "Açıklama" sütunundaki sabit kural (kâğıt formda kırmızı); yer için madde adının altında
    hintText: { fontSize: c ? 5.5 : 6, color: colors.red },
    approvalContainer: { flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: colors.black, minHeight: c ? 44 : 50 },
    approvalColumn: { flex: 1, borderRightWidth: 1, borderColor: colors.black, padding: c ? 4 : 6 },
    approvalColumnLast: { flex: 1, padding: c ? 4 : 6 },
    approvalTitle: { fontSize: 7, fontWeight: 700, textAlign: 'center', marginBottom: 2 },
    approvalSubtitle: { fontSize: 6, textAlign: 'center' },
    approvalName: { fontSize: 7, textAlign: 'center', marginTop: c ? 2 : 4 },
    signatureText: { fontSize: c ? 12 : 14, color: '#1a365d', textAlign: 'center' },
    signatureTextSmall: { fontSize: c ? 7 : 8, color: '#1a365d', textAlign: 'center' as const },
  });
}

const STYLES: Record<SeparationPdfDensity, ReturnType<typeof makeStyles>> = {
  normal: makeStyles('normal'),
  compact: makeStyles('compact'),
};



const CheckIcon = () => (
  <Svg width="10" height="10" viewBox="0 0 24 24">
    <Path d="M5 13l4 4L19 7" stroke="#008000" strokeWidth="3" fill="none" />
  </Svg>
);

const CrossIcon = () => (
  <Svg width="10" height="10" viewBox="0 0 24 24">
    <Line x1="6" y1="6" x2="18" y2="18" stroke="#CC0000" strokeWidth="3" />
    <Line x1="18" y1="6" x2="6" y2="18" stroke="#CC0000" strokeWidth="3" />
  </Svg>
);

const DashIcon = () => (
  <Svg width="10" height="10" viewBox="0 0 24 24">
    <Line x1="5" y1="12" x2="19" y2="12" stroke="#666666" strokeWidth="3" />
  </Svg>
);

const statusIconMap: Record<string, React.FC> = { DONE: CheckIcon, NOT_DONE: CrossIcon, NA: DashIcon };
const getStatusIcon = (status: string | number | null | undefined) => { if (!status || typeof status !== 'string') return null; const Icon = statusIconMap[status]; return Icon ? <Icon /> : null; };

interface PdfChecklistRow {
  key: string;        // separationSectionConfig madde anahtarı (`${key}_status` / `${key}_notes`)
  sectionKey: string; // maddeyi dolduran adımın form_section_key'i
  suffix?: string;    // formda tek satır olup sistemde sorumlu başına ayrılan maddeler
}

// Kâğıt formdaki sıra (İşten Çıkış İşlemleri Takip Formu REV9). Madde adı ve
// "Açıklama" kuralı onay ekranıyla aynı kaynaktan (separationSectionConfig) gelir.
const checklistRows: PdfChecklistRow[] = [
  { key: 'exit_documents', sectionKey: 'section_3' },
  { key: 'personnel_list_removal', sectionKey: 'section_3' },
  { key: 'payroll_processing', sectionKey: 'section_3' },
  { key: 'email_closure', sectionKey: 'section_2' },
  { key: 'it_access_revocation', sectionKey: 'section_2' },
  // section_6b: section_6'dan ayrıldı; adımı zincirde yoksa section_6 imzalar. section_6 (PC Kontrolü,
  // İdari İşler) 2026-12-17'de emekli (REBV-44): adımı olmayan zincirde section_6b imzalar.
  { key: 'qnap_o365_ip_removal', sectionKey: 'section_6b' },
  { key: 'pc_check', sectionKey: 'section_6' },
  { key: 'expense_form_submission', sectionKey: 'section_5' },
  { key: 'expense_form_review', sectionKey: 'section_5' },
  { key: 'accounting_advance_check', sectionKey: 'section_5', suffix: ' (Muhasebe)' },
  { key: 'advance_check', sectionKey: 'section_3', suffix: ' (İK)' },
  { key: 'poa_uyap_revocation', sectionKey: 'section_4' },
  { key: 'mersis_revocation', sectionKey: 'section_4' },
  { key: 'legal_equipment_return', sectionKey: 'section_4', suffix: ' (Hukuk)' },
  { key: 'equipment_return', sectionKey: 'section_3', suffix: ' (İK)' },
  { key: 'uniform_return', sectionKey: 'section_3' },
  { key: 'hospital_removal', sectionKey: 'section_3' },
  { key: 'bank_institution_access_revocation', sectionKey: 'section_5' },
  { key: 'access_card_return', sectionKey: 'section_3' },
  { key: 'security_notification', sectionKey: 'section_3' },
  { key: 'org_chart_removal', sectionKey: 'section_3' },
  { key: 'sgk_notification', sectionKey: 'section_3' },
  { key: 'evaluation_calendar_removal', sectionKey: 'section_8' },
  { key: 'documents_scan', sectionKey: 'section_7' },
];

const ITEMS_BY_KEY = checklistItemsByKey(separationSectionConfig);

interface SeparationRequest {
  employee_name?: string | null;
  employee_title?: string | null;
  department?: string | null;
  location?: string | null;
  job_description?: string | null;
  reporting_manager?: string | null;
  separation_date?: string | null;
  separation_reason?: string | null;
  employment_period?: string | null;
  annual_leave_days?: number | null;
  annual_leave_amount?: number | null;
  severance_days?: number | null;
  severance_amount?: number | null;
  notice_weeks?: number | null;
  notice_amount?: number | null;
  [key: string]: string | number | null | undefined;
}

interface SeparationPDFTemplateProps {
  request: PdfRequest;
  requester: PdfRequester;
  separationRequest: SeparationRequest;
  approvals: PdfApproval[];
  signatures?: Record<string, SignatureInfo>;
  density?: SeparationPdfDensity;
}

export const SeparationPDFTemplate: React.FC<SeparationPDFTemplateProps> = ({
  requester, separationRequest: sr, approvals, signatures = {}, density = 'normal',
}) => {
  const styles = STYLES[density];
  const renderSignature = (employeeId: string, small = false, status?: string) => {
    if (status === 'REJECTED') {
      return <Text style={{ fontSize: small ? 8 : 9, fontWeight: 700, color: '#DC2626' }}>Reddedildi</Text>;
    }
    const sig = signatures[employeeId];
    if (sig) return withOnBehalfNote(<Text style={[small ? styles.signatureTextSmall : styles.signatureText, { fontFamily: signatureFontMap[sig.font] }]}>{sig.text}</Text>, sig);
    return null;
  };

  const sectionToEmployeeId: Record<string, string> = {};
  const sectionToStatus: Record<string, string> = {};
  sectionToEmployeeId['section_1'] = requester.id;
  sectionToEmployeeId['section_3'] = requester.id;
  approvals.forEach((a) => {
    if (a.workflow_step?.form_section_key) {
      sectionToEmployeeId[a.workflow_step.form_section_key] = a.approver.id;
      sectionToStatus[a.workflow_step.form_section_key] = a.status;
    }
  });
  const chainSectionKeys = getChainSectionKeys(approvals);

  const sortedApprovals = approvals
    .filter((a) => a.workflow_step?.step_order > 1)
    .sort((a, b) => a.workflow_step.step_order - b.workflow_step.step_order);

  const lastApproval = sortedApprovals.length > 0 ? sortedApprovals[sortedApprovals.length - 1] : null;
  const secondToLastApproval = sortedApprovals.length > 1 ? sortedApprovals[sortedApprovals.length - 2] : null;

  const formatCurrency = (val: number | null | undefined) => val != null ? `${Number(val).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL` : '-';

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.logoCell}><Image src={getLogoPath()} style={styles.logoImage} /></View>
          <View style={styles.titleCell}><Text style={styles.titleText}>{SEPARATION_FORM_META.title}</Text></View>
          <View style={styles.revisionCell}><Text style={styles.revisionText}>{SEPARATION_FORM_META.revision}</Text></View>
        </View>

        {/* Formun başındaki talimat */}
        <View style={styles.introContainer}>
          <Text style={styles.introText}>
            {SEPARATION_FORM_META.intro.join(' ')} <Text style={styles.introSignature}>— {SEPARATION_FORM_META.introSignedBy}</Text>
          </Text>
        </View>

        {/* Temel Bilgiler */}
        <View style={styles.infoContent}>
          <View style={styles.infoLeftColumn}>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İşten Çıkan Kişi</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.employee_name || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Unvanı</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.employee_title || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Departmanı/Lokasyonu</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{[sr.department, sr.location].filter(Boolean).join(' / ') || '-'}</Text></View></View>
            <View style={styles.infoRowLast}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İş Tanımı / Kapsamı / Kodu</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.job_description || '-'}</Text></View></View>
          </View>
          <View style={styles.infoRightColumn}>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Bağlı Olduğu Yönetici</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.reporting_manager || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İşten Çıkış Tarihi</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.separation_date ? format(new Date(sr.separation_date), 'dd/MM/yyyy') : '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İşten Çıkış Sebebi / Şekli</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.separation_reason || '-'}</Text></View></View>
            <View style={styles.infoRowLast}><View style={styles.infoLabelCell}><Text style={styles.labelText}>{'Şirketimizde Bulunduğu\nZaman Aralığı'}</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{sr.employment_period || '-'}</Text></View></View>
          </View>
        </View>


        {/* Mali Tablo */}
        <View style={styles.financialContainer}>
          <View style={styles.financialHeader}>
            <View style={{ ...styles.financialHeaderCell, flex: 2 }}><Text style={styles.financialHeaderText}>MALİ TABLO</Text></View>
            <View style={{ ...styles.financialHeaderCell, width: 60 }}><Text style={styles.financialHeaderText}>GÜN / HAFTA</Text></View>
            <View style={{ ...styles.financialHeaderCellLast, width: 100 }}><Text style={styles.financialHeaderText}>TUTAR (TL)</Text></View>
          </View>
          <View style={styles.financialRow}>
            <View style={{ ...styles.financialCell, flex: 2 }}><Text style={styles.financialCellText}>Yıllık İzin Alacağı</Text></View>
            <View style={{ ...styles.financialCell, width: 60 }}><Text style={styles.financialCellCenter}>{sr.annual_leave_days ?? 0} gün</Text></View>
            <View style={{ ...styles.financialCellLast, width: 100 }}><Text style={styles.financialCellCenter}>{formatCurrency(sr.annual_leave_amount)}</Text></View>
          </View>
          <View style={styles.financialRow}>
            <View style={{ ...styles.financialCell, flex: 2 }}><Text style={styles.financialCellText}>Kıdem Tazminatı</Text></View>
            <View style={{ ...styles.financialCell, width: 60 }}><Text style={styles.financialCellCenter}>{sr.severance_days ?? 0} gün</Text></View>
            <View style={{ ...styles.financialCellLast, width: 100 }}><Text style={styles.financialCellCenter}>{formatCurrency(sr.severance_amount)}</Text></View>
          </View>
          <View style={styles.financialRowLast}>
            <View style={{ ...styles.financialCell, flex: 2 }}><Text style={styles.financialCellText}>İhbar Tazminatı</Text></View>
            <View style={{ ...styles.financialCell, width: 60 }}><Text style={styles.financialCellCenter}>{sr.notice_weeks ?? 0} hafta</Text></View>
            <View style={{ ...styles.financialCellLast, width: 100 }}><Text style={styles.financialCellCenter}>{formatCurrency(sr.notice_amount)}</Text></View>
          </View>
        </View>

        {/* Checklist Tablosu */}
        <View style={styles.tableContainer}>
          <View style={styles.tableHeader}>
            <View style={{ ...styles.tableHeaderCell, width: 22 }}><Text style={styles.tableHeaderText}>No:</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 230 }}><Text style={styles.tableHeaderText}>İş</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 45 }}><Text style={styles.tableHeaderText}>DURUM</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 80 }}><Text style={styles.tableHeaderText}>İMZA</Text></View>
            <View style={{ ...styles.tableHeaderCellLast, flex: 1 }}><Text style={styles.tableHeaderText}>AÇIKLAMA</Text></View>
          </View>
          {checklistRows.map((row, index) => {
            const item = ITEMS_BY_KEY[row.key];
            const isLast = index === checklistRows.length - 1;
            const rowStyle = isLast ? styles.tableRowLast : styles.tableRow;
            const signerSectionKey = resolveSignerSectionKey(row.sectionKey, SEPARATION_SPLIT_SECTIONS, chainSectionKeys);
            const sectionEmployeeId = sectionToEmployeeId[signerSectionKey];
            return (
              <View key={row.key} style={rowStyle}>
                <View style={{ ...styles.tableCell, width: 22 }}><Text style={styles.tableCellCenter}>{index + 1}</Text></View>
                <View style={{ ...styles.tableCell, width: 230 }}><Text style={styles.tableCellText}>{item.label}{row.suffix ?? ''}</Text>
                  {item.hint ? <Text style={styles.hintText}>{item.hint}</Text> : null}</View>
                <View style={{ ...styles.tableCell, width: 45, alignItems: 'center' }}>{getStatusIcon(sr[`${row.key}_status`])}</View>
                <View style={{ ...styles.tableCell, width: 80, alignItems: 'center' }}>{sectionEmployeeId ? renderSignature(sectionEmployeeId, true, sectionToStatus[signerSectionKey]) : null}</View>
                <View style={{ ...styles.tableCellLast, flex: 1 }}><Text style={styles.tableCellText}>{sr[`${row.key}_notes`] || ''}</Text></View>
              </View>
            );
          })}
        </View>

        {/* Onay Footer — wrap={false}: bant sayfa sonunda bölünmez (imza tek başına 2. sayfaya düşmesin) */}
        <View style={styles.approvalContainer} wrap={false}>
          <View style={styles.approvalColumn}>
            <Text style={styles.approvalTitle}>EK: ZİMMET TUTANAĞI</Text>
          </View>
          <View style={styles.approvalColumn}>
            <Text style={styles.approvalTitle}>FORM İÇERİĞİ KONTROLÜ</Text>
            <Text style={styles.approvalSubtitle}>ASİSTAN · TARİH VE İMZA</Text>
            {secondToLastApproval ? (
              <>
                <Text style={styles.approvalName}>
                  {secondToLastApproval.approver.first_name} {secondToLastApproval.approver.last_name}
                  {secondToLastApproval.status === 'APPROVED' && secondToLastApproval.decided_at ? ` · ${formatTrDate(secondToLastApproval.decided_at)}` : ''}
                </Text>
                {renderSignature(secondToLastApproval.approver.id, false, secondToLastApproval.status)}
              </>
            ) : null}
          </View>
          <View style={styles.approvalColumnLast}>
            <Text style={styles.approvalTitle}>ONAY</Text>
            <Text style={styles.approvalSubtitle}>GENEL KOORDİNATÖR</Text>
            {lastApproval ? (
              <>
                <Text style={styles.approvalName}>{lastApproval.approver.first_name} {lastApproval.approver.last_name}</Text>
                {renderSignature(lastApproval.approver.id, false, lastApproval.status)}
              </>
            ) : null}
          </View>
        </View>
      </Page>
    </Document>
  );
};
