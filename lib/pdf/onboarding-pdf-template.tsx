import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, Image, Svg, Path, Line } from '@react-pdf/renderer';
import { format } from 'date-fns';
import { SignatureFont } from '@/lib/signature/types';
import type { PdfApproval, PdfRequest, PdfRequester, SignatureInfo } from './types';
import { withOnBehalfNote } from './on-behalf-note';
import {
  ONBOARDING_FORM_META,
  ONBOARDING_SPLIT_SECTIONS,
  checklistItemsByKey,
  getChainSectionKeys,
  onboardingSectionConfig,
  resolveSignerSectionKey,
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

const colors = { green: '#008000', greenLight: '#E8F5E9', black: '#000000', white: '#FFFFFF', red: '#CC0000' };

/**
 * Yerleşim yoğunluğu. Form tek sayfa (kâğıda basılıp ıslak imzalanıyor); normal
 * düzende sığmazsa generate-request-pdf.ts aynı veriyi 'compact' ile yeniden
 * render eder. İşten Çıkış şablonuyla aynı düzen (separation-pdf-template.tsx).
 */
export type OnboardingPdfDensity = 'normal' | 'compact';

function makeStyles(density: OnboardingPdfDensity) {
  const c = density === 'compact';
  return StyleSheet.create({
    page: { padding: c ? 16 : 20, fontSize: 8, fontFamily: 'Roboto', backgroundColor: colors.white },
    // Header — küçültüldü (logo 40→30, yükseklik ~52→~38pt)
    headerContainer: { flexDirection: 'row', borderWidth: 1, borderColor: colors.black },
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
    // Info table
    infoContent: { flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: colors.black },
    infoLeftColumn: { width: '50%', borderRightWidth: 1, borderColor: colors.black },
    infoRightColumn: { width: '50%' },
    infoRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.black, minHeight: c ? 15 : 18 },
    infoRowLast: { flexDirection: 'row', minHeight: c ? 15 : 18 },
    infoLabelCell: { width: '45%', backgroundColor: colors.greenLight, padding: c ? 2.5 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    infoValueCell: { width: '55%', padding: c ? 2.5 : 4, justifyContent: 'center' },
    labelText: { fontSize: 7, fontWeight: 500 },
    valueText: { fontSize: 7 },
    // Checklist table
    tableContainer: { borderWidth: 1, borderTopWidth: 0, borderColor: colors.black },
    tableHeader: { flexDirection: 'row', backgroundColor: colors.green, borderBottomWidth: 1, borderColor: colors.black },
    tableHeaderCell: { padding: c ? 3 : 4, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    tableHeaderCellLast: { padding: c ? 3 : 4, justifyContent: 'center' },
    tableHeaderText: { fontSize: 7, fontWeight: 700, textAlign: 'center', color: colors.white },
    tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.black, minHeight: c ? 14 : 18 },
    tableRowLast: { flexDirection: 'row', minHeight: c ? 14 : 18 },
    tableCell: { padding: c ? 2 : 3, borderRightWidth: 1, borderColor: colors.black, justifyContent: 'center' },
    tableCellLast: { padding: c ? 2 : 3, justifyContent: 'center' },
    tableCellText: { fontSize: c ? 6.5 : 7 },
    tableCellCenter: { fontSize: c ? 6.5 : 7, textAlign: 'center' },
    // Formun "Açıklama" sütunundaki sabit kural (kâğıt formda kırmızı); yer için madde adının altında
    hintText: { fontSize: c ? 5.5 : 6, color: colors.red },
    // Approval footer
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

const STYLES: Record<OnboardingPdfDensity, ReturnType<typeof makeStyles>> = {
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

const statusIconMap: Record<string, React.FC> = {
  DONE: CheckIcon,
  NOT_DONE: CrossIcon,
  NA: DashIcon,
};

const getStatusIcon = (status: string | null) => {
  if (!status) return null;
  const Icon = statusIconMap[status];
  return Icon ? <Icon /> : null;
};

interface PdfChecklistRow {
  key: string;        // onboardingSectionConfig madde anahtarı (`${key}_status` / `${key}_notes`)
  sectionKey: string; // maddeyi dolduran adımın form_section_key'i
}

// Kâğıt formdaki sıra (İşe Giriş İşlemleri Takip Formu REV7). Madde adı ve
// "Açıklama" kuralı onay ekranıyla aynı kaynaktan (onboardingSectionConfig) gelir.
// section_1/3: İK (talep eden), section_2: Genel Müdür, section_4: Hukuk,
// section_5: Bilgisayar Temini — eski zincirde İdari İşler; adım 2026-12-17'de emekli
// (REBV-44), yeni zincirde Bilgi İşlem (section_5b) imzalar; section_5b: QNAP (adımı
// zincirde yoksa section_5 imzalar); section_6: Asistan. Kural: resolveSignerSectionKey.
const checklistRows: PdfChecklistRow[] = [
  { key: 'smoking_info', sectionKey: 'section_6' },
  { key: 'exit_reason_check', sectionKey: 'section_3' },
  { key: 'sgk_verification', sectionKey: 'section_3' },
  { key: 'pdks_card', sectionKey: 'section_3' },
  { key: 'mail_setup', sectionKey: 'section_2' },
  { key: 'mail_groups', sectionKey: 'section_2' },
  { key: 'computer_setup', sectionKey: 'section_5' },
  { key: 'qnap_o365_ip', sectionKey: 'section_5b' },
  { key: 'contract_signature', sectionKey: 'section_4' },
  { key: 's4_guidelines_delivery', sectionKey: 'section_4' },
  { key: 'stationery_request', sectionKey: 'section_3' },
  { key: 'desk_cabinet', sectionKey: 'section_3' },
  { key: 'phone_setup', sectionKey: 'section_3' },
  { key: 'hiring_announcement', sectionKey: 'section_3' },
  { key: 'hospital_notification', sectionKey: 'section_3' },
  { key: 'hospital_rights_notification', sectionKey: 'section_3' },
  { key: 'contact_info', sectionKey: 'section_3' },
  { key: 'org_chart', sectionKey: 'section_3' },
  { key: 'sgk_iskur_notification', sectionKey: 'section_3' },
  { key: 'safety_instructions', sectionKey: 'section_3' },
  { key: 'evaluation_calendar', sectionKey: 'section_6' },
  { key: 'entry_registration', sectionKey: 'section_3' },
  { key: 'documents_upload', sectionKey: 'section_3' },
];

const ITEMS_BY_KEY = checklistItemsByKey(onboardingSectionConfig);

interface OnboardingRequest {
  employee_name?: string | null;
  employee_title?: string | null;
  department?: string | null;
  location?: string | null;
  reporting_manager?: string | null;
  start_date?: string | null;
  employment_period?: string | null;
  job_description?: string | null;
  [key: string]: string | null | undefined;
}

interface OnboardingPDFTemplateProps {
  request: PdfRequest;
  requester: PdfRequester;
  onboardingRequest: OnboardingRequest;
  approvals: PdfApproval[];
  signatures?: Record<string, SignatureInfo>;
  density?: OnboardingPdfDensity;
}

export const OnboardingPDFTemplate: React.FC<OnboardingPDFTemplateProps> = ({
  requester, onboardingRequest, approvals, signatures = {}, density = 'normal',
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

  // Build a map: sectionKey -> employeeId of the person who filled that section
  const sectionToEmployeeId: Record<string, string> = {};
  const sectionToStatus: Record<string, string> = {};
  // section_1 and section_3 are filled by the requester (IK)
  sectionToEmployeeId['section_1'] = requester.id;
  sectionToEmployeeId['section_3'] = requester.id;
  // Other sections are filled by the corresponding approver
  approvals.forEach((a) => {
    if (a.workflow_step.form_section_key) {
      sectionToEmployeeId[a.workflow_step.form_section_key] = a.approver.id;
      sectionToStatus[a.workflow_step.form_section_key] = a.status;
    }
  });
  const chainSectionKeys = getChainSectionKeys(approvals);

  // Sort approvals by step_order for footer
  const sortedApprovals = approvals
    .filter((a) => a.workflow_step.step_order > 1)
    .sort((a, b) => a.workflow_step.step_order - b.workflow_step.step_order);

  // Second-to-last and last approver for footer
  const lastApproval = sortedApprovals.length > 0 ? sortedApprovals[sortedApprovals.length - 1] : null;
  const secondToLastApproval = sortedApprovals.length > 1 ? sortedApprovals[sortedApprovals.length - 2] : null;



  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.logoCell}><Image src={getLogoPath()} style={styles.logoImage} /></View>
          <View style={styles.titleCell}><Text style={styles.titleText}>{ONBOARDING_FORM_META.title}</Text></View>
          <View style={styles.revisionCell}><Text style={styles.revisionText}>{ONBOARDING_FORM_META.revision}</Text></View>
        </View>

        {/* Formun başındaki talimat */}
        <View style={styles.introContainer}>
          <Text style={styles.introText}>
            {ONBOARDING_FORM_META.intro.join(' ')} <Text style={styles.introSignature}>— {ONBOARDING_FORM_META.introSignedBy}</Text>
          </Text>
        </View>

        {/* Temel Bilgiler */}
        <View style={styles.infoContent}>
          <View style={styles.infoLeftColumn}>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İşe Başlayacak Kişi</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.employee_name || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Unvanı</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.employee_title || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Departmanı</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.department || '-'}</Text></View></View>
            <View style={styles.infoRowLast}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Lokasyonu</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.location || '-'}</Text></View></View>
          </View>
          <View style={styles.infoRightColumn}>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>Bağlı Olduğu Yönetici</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.reporting_manager || '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İşe Giriş Tarihi</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.start_date ? format(new Date(onboardingRequest.start_date), 'dd/MM/yyyy') : '-'}</Text></View></View>
            <View style={styles.infoRow}><View style={styles.infoLabelCell}><Text style={styles.labelText}>{'Şirketimizde Bulunacağı\nZaman Aralığı'}</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.employment_period || '-'}</Text></View></View>
            <View style={styles.infoRowLast}><View style={styles.infoLabelCell}><Text style={styles.labelText}>İş Tanımı / Kapsamı / Kodu</Text></View><View style={styles.infoValueCell}><Text style={styles.valueText}>{onboardingRequest.job_description || '-'}</Text></View></View>
          </View>
        </View>

        {/* Checklist Table */}
        <View style={styles.tableContainer}>
          {/* Table Header */}
          <View style={styles.tableHeader}>
            <View style={{ ...styles.tableHeaderCell, width: 22 }}><Text style={styles.tableHeaderText}>No:</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 230 }}><Text style={styles.tableHeaderText}>İş</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 45 }}><Text style={styles.tableHeaderText}>DURUM</Text></View>
            <View style={{ ...styles.tableHeaderCell, width: 80 }}><Text style={styles.tableHeaderText}>İMZA</Text></View>
            <View style={{ ...styles.tableHeaderCellLast, flex: 1 }}><Text style={styles.tableHeaderText}>AÇIKLAMA</Text></View>
          </View>
          {/* Table Rows */}
          {checklistRows.map((row, index) => {
            const item = ITEMS_BY_KEY[row.key];
            const isLast = index === checklistRows.length - 1;
            const rowStyle = isLast ? styles.tableRowLast : styles.tableRow;
            const signerSectionKey = resolveSignerSectionKey(row.sectionKey, ONBOARDING_SPLIT_SECTIONS, chainSectionKeys);
            const sectionEmployeeId = sectionToEmployeeId[signerSectionKey];
            return (
              <View key={row.key} style={rowStyle}>
                <View style={{ ...styles.tableCell, width: 22 }}><Text style={styles.tableCellCenter}>{index + 1}</Text></View>
                <View style={{ ...styles.tableCell, width: 230 }}><Text style={styles.tableCellText}>{item.label}</Text>
                  {item.hint ? <Text style={styles.hintText}>{item.hint}</Text> : null}</View>
                <View style={{ ...styles.tableCell, width: 45, alignItems: 'center' }}>{getStatusIcon(onboardingRequest[`${row.key}_status`] ?? null)}</View>
                <View style={{ ...styles.tableCell, width: 80, alignItems: 'center' }}>{sectionEmployeeId ? renderSignature(sectionEmployeeId, true, sectionToStatus[signerSectionKey]) : null}</View>
                <View style={{ ...styles.tableCellLast, flex: 1 }}><Text style={styles.tableCellText}>{onboardingRequest[`${row.key}_notes`] || ''}</Text></View>
              </View>
            );
          })}
        </View>

        {/* Approval Footer - 3 columns. wrap={false}: bant sayfa sonunda bölünmez (imza tek başına 2. sayfaya düşmesin) */}
        <View style={styles.approvalContainer} wrap={false}>
          {/* EK: ZİMMET TUTANAĞI */}
          <View style={styles.approvalColumn}>
            <Text style={styles.approvalTitle}>EK: ZİMMET TUTANAĞI</Text>
          </View>
          {/* FORM İÇERİĞİ KONTROLÜ - second-to-last approver */}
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
          {/* ONAY - last approver */}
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

