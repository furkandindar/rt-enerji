import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, Image } from '@react-pdf/renderer';
import { formatTrDate, formatTrDateTime } from '@/lib/timezone';
import { SignatureFont } from '@/lib/signature/types';
import type { PdfApproval, PdfRequest, PdfRequester, SignatureInfo } from './types';
import { withOnBehalfNote } from './on-behalf-note';
import { SKIPPED_STEP_STATUS } from './skipped-steps';
import { LEAVE_WAGE_INFO_TEXT, LEAVE_WAGE_LABEL, formatLeaveWage, type LeaveCompensationView } from '@/lib/leave/compensation-shared';
import path from 'path';
import { ANNUAL_LEAVE_NOTICE_TEXT } from '@/lib/leave/notices';

// Logo path - Server-side render için mutlak yol gerekli
const getLogoPath = () => {
  // Server-side'da process.cwd() kullanarak mutlak yol oluştur
  return path.join(process.cwd(), 'public', 'logo.png');
};

// Türkçe karakterleri destekleyen font kaydet
Font.register({
  family: 'Roboto',
  fonts: [
    {
      src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-light-webfont.ttf',
      fontWeight: 300,
    },
    {
      src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-regular-webfont.ttf',
      fontWeight: 400,
    },
    {
      src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-medium-webfont.ttf',
      fontWeight: 500,
    },
    {
      src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-bold-webfont.ttf',
      fontWeight: 700,
    },
  ],
});

// İmza fontlarını kaydet
Font.register({
  family: 'Ballet',
  src: 'https://fonts.gstatic.com/s/ballet/v27/QGYyz_MYZA-HM4NjuGOVnUEXme1I4Xi3C4G-EiAou6Y.ttf',
});

Font.register({
  family: 'Great Vibes',
  src: 'https://fonts.gstatic.com/s/greatvibes/v18/RWmMoKWR9v4ksMfaWd_JN-XCg6UKDXlq.ttf',
});

Font.register({
  family: 'Sacramento',
  src: 'https://fonts.gstatic.com/s/sacramento/v15/buEzpo6gcdjy0EiZMBUG0CoV_NxLeiw.ttf',
});

// Font mapping for PDF
const signatureFontMap: Record<SignatureFont, string> = {
  'Ballet': 'Ballet',
  'Great Vibes': 'Great Vibes',
  'Sacramento': 'Sacramento',
};

// Renkler - Screenshot'a uygun
const colors = {
  orange: '#F97316',
  orangeLight: '#FFECD2',
  black: '#000000',
  white: '#FFFFFF',
};

// PDF için stil tanımlamaları - Landscape format (Screenshot'a uygun)
const styles = StyleSheet.create({
  page: {
    padding: 20,
    fontSize: 8,
    fontFamily: 'Roboto',
    backgroundColor: colors.white,
  },
  // Header - Logo | Title | Logo
  headerContainer: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.black,
  },
  logoCell: {
    width: 70,
    padding: 8,
    borderRightWidth: 1,
    borderColor: colors.black,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoImage: {
    width: 45,
    height: 45,
  },
  titleCell: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  titleText: {
    fontSize: 14,
    fontWeight: 700,
  },
  logoRightCell: {
    width: 70,
    padding: 8,
    borderLeftWidth: 1,
    borderColor: colors.black,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Section Header (PERSONEL BİLGİLERİ, ONAY)
  sectionHeader: {
    backgroundColor: colors.orange,
    padding: 4,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.black,
  },
  sectionHeaderText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: 700,
    textAlign: 'center',
  },
  // Main content area - two columns
  mainContent: {
    flexDirection: 'row',
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.black,
  },
  leftColumn: {
    width: '55%',
    borderRightWidth: 1,
    borderColor: colors.black,
  },
  rightColumn: {
    width: '45%',
  },
  // Table row for left column
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: colors.black,
    minHeight: 20,
  },
  tableRowLast: {
    flexDirection: 'row',
    minHeight: 20,
  },
  labelCell: {
    width: '40%',
    backgroundColor: colors.orangeLight,
    padding: 4,
    borderRightWidth: 1,
    borderColor: colors.black,
    justifyContent: 'center',
  },
  valueCell: {
    width: '60%',
    padding: 4,
    justifyContent: 'center',
  },
  labelText: {
    fontSize: 8,
    fontWeight: 500,
  },
  valueText: {
    fontSize: 8,
  },
  // Right column - top rows
  rightTopRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: colors.black,
    minHeight: 20,
  },
  rightLabelCell: {
    width: '50%',
    backgroundColor: colors.orangeLight,
    padding: 4,
    borderRightWidth: 1,
    borderColor: colors.black,
    justifyContent: 'center',
  },
  rightValueCell: {
    width: '50%',
    padding: 4,
    justifyContent: 'center',
  },
  // Info box (sağ taraftaki sarı kutu)
  infoBox: {
    backgroundColor: colors.orangeLight,
    padding: 6,
    flex: 1,
  },
  infoText: {
    fontSize: 6,
    lineHeight: 1.4,
  },
  infoBold: {
    fontSize: 6,
    fontWeight: 700,
    marginTop: 4,
  },
  // ONAY Section
  onayHeader: {
    backgroundColor: colors.orange,
    padding: 4,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.black,
  },
  onayHeaderText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: 700,
    textAlign: 'center',
  },
  onayContent: {
    flexDirection: 'row',
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.black,
  },
  onayColumn: {
    flex: 1,
    borderRightWidth: 1,
    borderColor: colors.black,
  },
  onayColumnLast: {
    flex: 1,
  },
  onayTitleRow: {
    backgroundColor: colors.orangeLight,
    padding: 4,
    borderBottomWidth: 1,
    borderColor: colors.black,
    minHeight: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  onayTitleText: {
    fontSize: 7,
    fontWeight: 700,
    textAlign: 'center',
  },
  onaySignatureRow: {
    padding: 4,
    borderBottomWidth: 1,
    borderColor: colors.white,
    minHeight: 35,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  onayNameText: {
    fontSize: 7,
    textAlign: 'center',
    marginBottom: 2,
  },
  onayNoteRow: {
    padding: 4,
    minHeight: 45,
  },
  onayNoteText: {
    fontSize: 5.5,
    color: '#666',
    lineHeight: 1.3,
  },
  // Footer
  footer: {
    marginTop: 10,
    fontSize: 6,
    color: '#666',
  },
  footerText: {
    marginBottom: 2,
  },
  signatureText: {
    fontSize: 14,
    color: '#1a365d',
  },
  signatureStatus: {
    fontSize: 7,
    color: '#666',
  },
});

const leaveTypeLabels: Record<string, string> = {
  ANNUAL_LEAVE: 'Yıllık İzin',
  SHORT_LEAVE: 'Kısa Süreli İzin',
  REMOTE_WORK: 'Uzaktan Çalışma',
};

const leaveTypeTitles: Record<string, string> = {
  ANNUAL_LEAVE: 'YILLIK İZİN TALEP FORMU',
  SHORT_LEAVE: 'KISA SÜRELİ İZİN TALEP FORMU',
  REMOTE_WORK: 'UZAKTAN ÇALIŞMA TALEP FORMU',
};

interface LeaveRequest {
  leave_type: string | null;
  start_datetime: string;
  end_datetime: string;
  total_days: number | null;
  remaining_days: number | null;
  reason: string | null;
  address_during_leave: string | null;
  hr_note: string | null;
}

interface RequestPDFTemplateProps {
  request: PdfRequest;
  requester: PdfRequester;
  leaveRequest: LeaveRequest;
  approvals: PdfApproval[];
  workflowName?: string;
  signatures?: Record<string, SignatureInfo>; // employeeId -> signature info
  /**
   * Yıllık İzin ücreti (REBV-48). Verildiyse "İzin Günü Karşılığı Ücret" satırı ve ücret
   * bilgi cümlesi basılır; null/undefined → ikisi de hiç basılmaz (yetkisiz görünüm).
   */
  leaveCompensation?: LeaveCompensationView | null;
}

export const RequestPDFTemplate: React.FC<RequestPDFTemplateProps> = ({
  request,
  requester,
  leaveRequest,
  approvals,
  signatures = {},
  leaveCompensation = null,
}) => {
  // İmza render helper
  const renderSignature = (employeeId: string, status?: string) => {
    // REBV-49: atlanan adımın kutusu boş kalır ("İmza" yer tutucusu basılmaz)
    if (status === SKIPPED_STEP_STATUS) return null;
    if (status === 'REJECTED') {
      return <Text style={{ fontSize: 9, fontWeight: 700, color: '#DC2626' }}>Reddedildi</Text>;
    }
    const sig = signatures[employeeId];
    if (sig) {
      return withOnBehalfNote(
        <Text style={[styles.signatureText, { fontFamily: signatureFontMap[sig.font] }]}>
          {sig.text}
        </Text>,
        sig
      );
    }
    return <Text style={styles.signatureStatus}>İmza</Text>;
  };

  const getRequesterPosition = () => {
    if (!requester?.employee_positions) return '-';
    const primaryPosition = requester.employee_positions.find(
      (ep) => ep.is_primary && !ep.end_date
    );
    return primaryPosition?.position?.title || '-';
  };

  // Kalan izin günü (Personel Müdürlüğü tarafından giriliyor)
  const kalanIzinGunu = leaveRequest?.remaining_days !== null && leaveRequest?.remaining_days !== undefined
    ? `${leaveRequest.remaining_days} gün`
    : '-';

  // HR notu (Personel Müdürlüğü tarafından giriliyor - opsiyonel)
  const hrNote = leaveRequest?.hr_note || null;

  // Yıllık İzin ücreti: yalnız yetkili görünümde (leaveCompensation verildiyse) basılır
  const showLeaveWage = leaveRequest?.leave_type === 'ANNUAL_LEAVE' && !!leaveCompensation;

  // Uzaktan Çalışma Formu (REMOTE_WORK) izin şablonunu kullanır ama kağıdı farklı:
  // adres / kalan izin / İK notu yok, sağ üstte oluşturma tarihi + saat, kendi bilgi kutusu.
  const isRemoteWork = leaveRequest?.leave_type === 'REMOTE_WORK';

  // Onay sütunları - Screenshot'taki gibi 5 sütun
  const getApprovalColumns = () => {
    const columns: { title: string; name: string; employeeId: string; note: string; status?: string }[] = [
      { title: 'Talep Eden', name: `${requester.first_name} ${requester.last_name}`, employeeId: requester.id, note: '' },
    ];

    // Onaylayanları sıraya göre ekle
    const sortedApprovals = approvals
      .filter((a) => a.workflow_step.step_order > 1)
      .sort((a, b) => a.workflow_step.step_order - b.workflow_step.step_order);

    sortedApprovals.forEach((approval) => {
      const positionTitle =
        approval.workflow_step.name ||
        approval.workflow_step.static_position?.title ||
        'Talep Eden Amiri';
      columns.push({
        title: positionTitle,
        name: `${approval.approver.first_name} ${approval.approver.last_name}`,
        employeeId: approval.approver.id,
        note: approval.comment || '',
        status: approval.status,
      });
    });

    // İnsan Kaynakları için özel not (gerçek onayci yorumu yoksa placeholder göster)
    const hrIndex = columns.findIndex(c => c.title.toLowerCase().includes('insan kaynakları') || c.title.toLowerCase().includes('personel'));
    if (!isRemoteWork && hrIndex > -1 && !columns[hrIndex].note) {
      columns[hrIndex].note = 'Fazla Mesai oluşup oluşmadığı yazılmalıdır.\nOluşuyorsa izin boyunca oluşacak toplam tutar yazılmalıdır.';
    }

    return columns;
  };

  const approvalColumns = getApprovalColumns();

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Header - Logo | Title | Logo */}
        <View style={styles.headerContainer}>
          <View style={styles.logoCell}>
            <Image src={getLogoPath()} style={styles.logoImage} />
          </View>
          <View style={styles.titleCell}>
            <Text style={styles.titleText}>{(leaveRequest?.leave_type && leaveTypeTitles[leaveRequest.leave_type]) || 'YILLIK İZİN TALEP FORMU'}</Text>
          </View>
          <View style={styles.logoRightCell}>
            <Image src={getLogoPath()} style={styles.logoImage} />
          </View>
        </View>

        {/* PERSONEL BİLGİLERİ Header */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeaderText}>PERSONEL BİLGİLERİ</Text>
        </View>

        {/* Main Content - Two Columns */}
        <View style={styles.mainContent}>
          {/* Left Column - Form Fields */}
          <View style={styles.leftColumn}>
            {/* Adı / Soyadı */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>Adı / Soyadı</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{requester.first_name} {requester.last_name}</Text></View>
            </View>
            {/* Şirket */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>Şirket</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>RT ENERJİ TURİZM SAN. TİC. A.Ş.</Text></View>
            </View>
            {/* Görev Unvanı */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>Görev Unvanı</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{getRequesterPosition()}</Text></View>
            </View>
            {isRemoteWork ? (
              <>
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}><Text style={styles.labelText}>Başlangıç Tarihi/Saati</Text></View>
                  <View style={styles.valueCell}><Text style={styles.valueText}>{formatTrDateTime(leaveRequest.start_datetime) || '-'}</Text></View>
                </View>
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}><Text style={styles.labelText}>Bitiş Tarihi/Saati</Text></View>
                  <View style={styles.valueCell}><Text style={styles.valueText}>{formatTrDateTime(leaveRequest.end_datetime) || '-'}</Text></View>
                </View>
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}><Text style={styles.labelText}>Toplam İş Günü</Text></View>
                  <View style={styles.valueCell}><Text style={styles.valueText}>{leaveRequest.total_days || '-'} gün</Text></View>
                </View>
                <View style={styles.tableRowLast}>
                  <View style={styles.labelCell}><Text style={styles.labelText}>Talep Nedeni</Text></View>
                  <View style={styles.valueCell}><Text style={styles.valueText}>{leaveRequest.reason || '-'}</Text></View>
                </View>
              </>
            ) : (
            <>
            {/* İzinde Bulunacağı Adres */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>İzinde Bulunacağı Adres</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{leaveRequest?.address_during_leave || '-'}</Text></View>
            </View>
            {/* İzne Çıkış Tarihi/Saati */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>İzne Çıkış Tarihi/Saati</Text></View>
              <View style={styles.valueCell}>
                <Text style={styles.valueText}>
                  {leaveRequest ? formatTrDateTime(leaveRequest.start_datetime) : '-'}
                </Text>
              </View>
            </View>
            {/* İzinden Dönüş Tarihi/Saati */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>İzinden Dönüş Tarihi/Saati</Text></View>
              <View style={styles.valueCell}>
                <Text style={styles.valueText}>
                  {leaveRequest ? formatTrDateTime(leaveRequest.end_datetime) : '-'}
                </Text>
              </View>
            </View>
            {/* İzin Gün Sayısı */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>İzin Gün Sayısı</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{leaveRequest?.total_days || '-'} gün</Text></View>
            </View>
            {/* Kalan İzin Günü */}
            <View style={styles.tableRow}>
              <View style={styles.labelCell}><Text style={styles.labelText}>Kalan İzin Günü</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{kalanIzinGunu}</Text></View>
            </View>
            {/* İzin Günü Karşılığı Ücret — yalnız yetkili görünüm (REBV-48) */}
            {showLeaveWage && (
              <View style={styles.tableRow}>
                <View style={styles.labelCell}><Text style={styles.labelText}>{LEAVE_WAGE_LABEL}</Text></View>
                <View style={styles.valueCell}><Text style={styles.valueText}>{formatLeaveWage(leaveCompensation?.wage_amount)}</Text></View>
              </View>
            )}
            {/* İzin Talep Nedeni */}
            <View style={hrNote ? styles.tableRow : styles.tableRowLast}>
              <View style={styles.labelCell}><Text style={styles.labelText}>İzin Talep Nedeni</Text></View>
              <View style={styles.valueCell}><Text style={styles.valueText}>{leaveRequest?.reason || '-'}</Text></View>
            </View>
            {/* İK Notu - Sadece varsa göster */}
            {hrNote && (
              <View style={styles.tableRowLast}>
                <View style={styles.labelCell}><Text style={styles.labelText}>İK Notu</Text></View>
                <View style={styles.valueCell}><Text style={styles.valueText}>{hrNote}</Text></View>
              </View>
            )}
            </>
            )}
          </View>

          {/* Right Column */}
          <View style={styles.rightColumn}>
            {isRemoteWork ? (
              <>
                <View style={styles.rightTopRow}>
                  <View style={styles.rightLabelCell}><Text style={styles.labelText}>Oluşturma Tarihi:</Text></View>
                  <View style={styles.rightValueCell}><Text style={styles.valueText}>{formatTrDate(request.created_at)}</Text></View>
                </View>
                <View style={styles.rightTopRow}>
                  <View style={styles.rightLabelCell}><Text style={styles.labelText}>Saat:</Text></View>
                  <View style={styles.rightValueCell}><Text style={styles.valueText}>{formatTrDateTime(request.created_at).split(' ')[1] || ''}</Text></View>
                </View>
              </>
            ) : (
            <>
            {/* İzin Türü */}
            <View style={styles.rightTopRow}>
              <View style={styles.rightLabelCell}><Text style={styles.labelText}>İzin Türü:</Text></View>
              <View style={styles.rightValueCell}>
                <Text style={styles.valueText}>{(leaveRequest?.leave_type ? leaveTypeLabels[leaveRequest.leave_type] : '') || leaveRequest?.leave_type || 'Yıllık İzin'}</Text>
              </View>
            </View>
            {/* İzin Talep Tarihi */}
            <View style={styles.rightTopRow}>
              <View style={styles.rightLabelCell}><Text style={styles.labelText}>İzin Talep Tarihi:</Text></View>
              <View style={styles.rightValueCell}>
                <Text style={styles.valueText}>
                  {formatTrDate(request.created_at)}
                </Text>
              </View>
            </View>
            </>
            )}
            {/* Info Box */}
            {isRemoteWork ? (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                Uzaktan Çalışma Talepleri hafta sonu ve resmi tatillerle birleştirilemez.
              </Text>
              <Text style={[styles.infoBold, { marginTop: 8 }]}>ASİSTAN – Bildirim</Text>
              <Text style={styles.infoText}>1-Talep Eden</Text>
              <Text style={styles.infoText}>2-İlgili Bölüm Müdürü</Text>
              <Text style={styles.infoText}>3-Personel Müdürlüğü</Text>
              <Text style={[styles.infoText, { marginTop: 8 }]}>
                Tamamlanan form İnsan Kaynakları Birimine teslim edilir ve ilgili birim tarafından İK Onaylı Formlar adresine yüklenir.
              </Text>
            </View>
            ) : (
            <View style={styles.infoBox}>
              {leaveRequest?.leave_type === 'ANNUAL_LEAVE' && (
                <>
                  {/* Başvuru süresi uyarısı en başta (REBV-52) */}
                  <Text style={[styles.infoText, { fontWeight: 700, marginBottom: 2 }]}>{ANNUAL_LEAVE_NOTICE_TEXT}</Text>
                  <Text style={styles.infoText}>
                    Yıllık izinler en fazla dört parçaya bölünebilir. Önemli olmayan konularda bölünmüş yıllık izin kullanımı uygun değildir.
                  </Text>
                  <Text style={styles.infoText}>
                    Bölünmüş yıllık izinler haftasonu, resmi tatil ve haftasonları ile birleştirilemez.
                  </Text>
                  {showLeaveWage && (
                    <Text style={[styles.infoText, { marginTop: 8 }]}>{LEAVE_WAGE_INFO_TEXT}</Text>
                  )}
                </>
              )}
              <Text style={[styles.infoBold, leaveRequest?.leave_type === 'ANNUAL_LEAVE' ? { marginTop: 8 } : {}]}>ASİSTAN – Bildirim</Text>
              <Text style={styles.infoText}>1-Talep Eden</Text>
              <Text style={styles.infoText}>2-İlgili Bölüm Müdürü</Text>
              <Text style={styles.infoText}>3-Personel Müdürlüğü</Text>
              <Text style={styles.infoText}>4-Muhasebe Müdürlüğü</Text>
              <Text style={[styles.infoText, { marginTop: 8 }]}>
                Tamamlanan form asistan tarafından taranarak İK - İK Onaylı Formlar adresine yüklenir.
              </Text>
            </View>
            )}
          </View>
        </View>

        {/* ONAY Section Header */}
        <View style={styles.onayHeader}>
          <Text style={styles.onayHeaderText}>ONAY</Text>
        </View>

        {/* ONAY Content - Workflow adımlarına göre dinamik sütunlar */}
        <View style={styles.onayContent}>
          {approvalColumns.map((col, index) => (
            <View key={index} style={index === approvalColumns.length - 1 ? styles.onayColumnLast : styles.onayColumn}>
              {/* Title Row */}
              <View style={styles.onayTitleRow}>
                <Text style={styles.onayTitleText}>{col.title}</Text>
              </View>
              {/* Signature Row - Ad Soyad + İmza */}
              <View style={styles.onaySignatureRow}>
                <Text style={styles.onayNameText}>{col.name}</Text>
                {renderSignature(col.employeeId, col.status)}
              </View>
              {/* Note Row - Yorum varsa göster */}
              {col.note ? (
                <View style={styles.onayNoteRow}>
                  <Text style={styles.onayNoteText}>{col.note}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
};

