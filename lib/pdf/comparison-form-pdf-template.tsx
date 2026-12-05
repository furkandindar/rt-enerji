import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, Image } from '@react-pdf/renderer';
import { format } from 'date-fns';
import { formatTrDate } from '@/lib/timezone';
import { SignatureFont } from '@/lib/signature/types';
import type { PdfApproval, PdfRequester, SignatureInfo } from './types';
import { withOnBehalfNote } from './on-behalf-note';
import {
  bagEntries,
  deriveMatrixTotals,
  formatKdvRate,
  kdvLabels,
  type MatrixTotals,
  type MoneyBag,
} from '@/lib/comparison-form/matrix-totals';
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

const signatureFontMap: Record<SignatureFont, string> = {
  'Ballet': 'Ballet',
  'Great Vibes': 'Great Vibes',
  'Sacramento': 'Sacramento',
};

const colors = {
  black: '#000000',
  white: '#FFFFFF',
  grey: '#666666',
  greyLight: '#E5E5E5',
  greyMid: '#CCCCCC',
  amberSub: '#F4D9B7',  // krem - alt başlıklar / form bantı
  amberDark: '#E5B98E', // koyu krem - ana başlık bantı
  emerald: '#D1FAE5',   // min — yeşil
  rose: '#FFE4E6',      // max — pembe
  navy: '#1a365d',
};

// PDF fontunda ₺ glifi yok → TL
const CURRENCY_LABEL: Record<string, string> = { TRY: 'TL', USD: 'USD', EUR: 'EUR' };

const moneyFmt = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMoney = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '-';
  return moneyFmt.format(Number(v));
};
const fmtQty = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '';
  const n = Number(v);
  return Number.isInteger(n) ? String(n) : moneyFmt.format(n);
};

const styles = StyleSheet.create({
  page: { padding: 18, fontSize: 8, fontFamily: 'Roboto', backgroundColor: colors.white },

  // Tek dış tablo
  table: { borderWidth: 0.5, borderColor: colors.black },

  // Satır + hücre temelleri
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderColor: colors.black },
  rowLast: { flexDirection: 'row' },
  cell: { padding: 3, borderRightWidth: 0.5, borderColor: colors.black, justifyContent: 'center' },
  cellLast: { padding: 3, justifyContent: 'center' },

  // Metin
  text: { fontSize: 8 },
  textBold: { fontSize: 8, fontWeight: 700 },
  textCenter: { fontSize: 8, textAlign: 'center' },
  textRight: { fontSize: 8, textAlign: 'right' },
  textBoldCenter: { fontSize: 8, fontWeight: 700, textAlign: 'center' },
  textBoldRight: { fontSize: 8, fontWeight: 700, textAlign: 'right' },
  textTitleLg: { fontSize: 13, fontWeight: 700, textAlign: 'center' },
  textMeta: { fontSize: 7 },
  textMetaBold: { fontSize: 7, fontWeight: 700 },

  // Arka planlar
  bgHeader: { backgroundColor: colors.amberDark },
  bgSub: { backgroundColor: colors.amberSub },
  bgGrey: { backgroundColor: colors.greyLight },
  bgGreyMid: { backgroundColor: colors.greyMid },

  // Vurgular
  cellMin: { backgroundColor: colors.emerald },
  cellMax: { backgroundColor: colors.rose },

  // Logo
  logoCell: { padding: 3, borderRightWidth: 0.5, borderColor: colors.black, alignItems: 'flex-start', justifyContent: 'center' },
  logoImage: { width: 70, height: 26, objectFit: 'contain' },

  // FX kutusu (EUR/USD)
  fxCol: { flexDirection: 'column', borderRightWidth: 0.5, borderColor: colors.black },
  fxRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderColor: colors.black, flex: 1 },
  fxRowLast: { flexDirection: 'row', flex: 1 },
  fxLabel: { width: 28, padding: 2, borderRightWidth: 0.5, borderColor: colors.black, fontSize: 8, fontWeight: 700, textAlign: 'center', alignSelf: 'stretch' },
  fxValue: { flex: 1, padding: 2, fontSize: 8, textAlign: 'right', alignSelf: 'stretch' },

  // Form info (sağ üst)
  formInfoCell: { padding: 3, justifyContent: 'center' },
  formInfoLine: { fontSize: 7, fontWeight: 700, marginBottom: 1 },

  // Talep info küçük etiket sütunu
  reqLabel: { padding: 3, borderRightWidth: 0.5, borderColor: colors.black, fontSize: 8, fontWeight: 700, justifyContent: 'center' },
  reqValue: { padding: 3, fontSize: 8, justifyContent: 'center' },

  // İmza
  signatureCell: { padding: 4, borderRightWidth: 0.5, borderColor: colors.black, alignItems: 'center', justifyContent: 'flex-start' },
  signatureCellLast: { padding: 4, alignItems: 'center', justifyContent: 'flex-start' },
  signatureRoleText: { fontSize: 8, fontWeight: 700, textAlign: 'center', marginBottom: 2 },
  signatureNameText: { fontSize: 7, color: colors.grey, marginBottom: 4, textAlign: 'center' },
  signatureBox: { minHeight: 36, width: '100%', alignItems: 'center', justifyContent: 'center', borderTopWidth: 0.5, borderColor: colors.black, paddingTop: 4 },
  signatureText: { fontSize: 14, color: colors.navy },
  signaturePending: { fontSize: 7, color: colors.grey },
  signatureMeta: { fontSize: 6, color: colors.grey, marginTop: 2 },
  signatureComment: { fontSize: 6, color: colors.grey, marginTop: 2, textAlign: 'center', paddingHorizontal: 2 },

  // Sayfa altı
  pageFooter: { position: 'absolute', bottom: 8, left: 18, right: 18, borderTopWidth: 0.5, borderColor: colors.black, paddingTop: 3, alignItems: 'center' },
  pageFooterText: { fontSize: 6, color: colors.grey },
});

interface MukayeseRequest {
  items?: ItemRow[] | null;
  suppliers?: SupplierCol[] | null;
  prices?: PriceCell[] | null;
  kdv_rate?: number | string | null;
  form_currency?: string | null;
  notes?: string | null;
  form_date?: string | null;
  fx_eur_try?: number | string | null;
  fx_usd_try?: number | string | null;
  fx_eur_usd?: number | string | null;
  project_title?: string | null;
  preparer_full_name?: string | null;
  company?: string | null;
  subject?: string | null;
  request_content?: string | null;
  request_amount_text?: string | null;
  request_reason?: string | null;
}

interface ComparisonFormRequest {
  request_no?: string | null;
}

interface ComparisonFormPDFTemplateProps {
  request: ComparisonFormRequest;
  requester: PdfRequester;
  mukayeseRequest: MukayeseRequest;
  approvals: PdfApproval[];
  signatures?: Record<string, SignatureInfo>;
}

export const ComparisonFormPDFTemplate: React.FC<ComparisonFormPDFTemplateProps> = (props) => {
  return <ComparisonFormDocument {...props} />;
};

export default ComparisonFormPDFTemplate;

// ============================================================================
// Helpers
// ============================================================================

const UNIT_LABEL: Record<string, string> = { ADET: 'Adet', SET: 'Set', GUN: 'Gün' };

interface ItemRow {
  id: string;
  row_order: number;
  row_type: 'ITEM' | 'SUBTOTAL';
  description: string | null;
  quantity: number | null;
  unit: string | null;
  currency?: string | null;
  kdv_rate?: number | string | null;
}

interface SupplierCol {
  id: string;
  column_order: number;
  company_name: string;
  payment_terms: string | null;
  technical_description: string | null;
  delivery_time: string | null;
  contact_name: string | null;
  contact_phone: string | null;
}

interface PriceCell {
  mukayese_item_id: string;
  mukayese_supplier_id: string;
  unit_price: number;
}

/** Para birimine göre ayrılmış tutar → "1.000,00 TL" satırları; boşsa ["-"] */
const bagLines = (bag: MoneyBag | undefined): string[] => {
  const entries = bagEntries(bag);
  if (entries.length === 0) return ['-'];
  return entries.map((e) => `${fmtMoney(e.amount)} ${CURRENCY_LABEL[e.currency] || e.currency}`);
};

const renderSig = (
  signatures: Record<string, SignatureInfo> | undefined,
  employeeId: string | null | undefined,
) => {
  if (!employeeId) return <Text style={styles.signaturePending}>İmza</Text>;
  const sig = signatures?.[employeeId];
  if (sig) {
    return withOnBehalfNote(
      <Text style={[styles.signatureText, { fontFamily: signatureFontMap[sig.font] }]}>{sig.text}</Text>,
      sig
    );
  }
  return <Text style={styles.signaturePending}>İmza</Text>;
};

// ============================================================================
// Document
// ============================================================================

const ComparisonFormDocument: React.FC<ComparisonFormPDFTemplateProps> = ({
  request,
  requester,
  mukayeseRequest,
  approvals,
  signatures = {},
}) => {
  const items: ItemRow[] = [...(mukayeseRequest.items || [])].sort(
    (a: ItemRow, b: ItemRow) => (a.row_order ?? 0) - (b.row_order ?? 0),
  );
  const suppliers: SupplierCol[] = [...(mukayeseRequest.suppliers || [])].sort(
    (a: SupplierCol, b: SupplierCol) => (a.column_order ?? 0) - (b.column_order ?? 0),
  );
  const priceRows: PriceCell[] = mukayeseRequest.prices || [];
  const priceMap: Record<string, number> = {};
  for (const p of priceRows) {
    priceMap[`${p.mukayese_item_id}:${p.mukayese_supplier_id}`] = Number(p.unit_price);
  }

  const totals = deriveMatrixTotals(
    items,
    suppliers.map((s) => s.id),
    priceMap,
    { currency: mukayeseRequest.form_currency, kdvRate: mukayeseRequest.kdv_rate },
    { usdTry: mukayeseRequest.fx_usd_try, eurTry: mukayeseRequest.fx_eur_try },
  );
  // Tek para biriminde birim fiyat başlığı birimi gösterir (önceki görünüm)
  const priceHeaderLabel =
    totals.currencies.length === 1 ? CURRENCY_LABEL[totals.currencies[0]] : null;

  // Sütun genişlikleri (A3 landscape iç alan ~1140pt)
  const PAGE_INNER = 1140;
  const wNr = 28;
  const wDesc = 200;
  const wQty = 50;
  const wUnit = 50;
  const wCur = 32;
  const wKdv = 32;
  const wComment = 130;
  const fixedLeft = wNr + wDesc + wQty + wUnit + wCur + wKdv;
  const N = Math.max(suppliers.length, 1);
  const supplierTotalW = Math.max(80, Math.floor((PAGE_INNER - fixedLeft - wComment) / N));
  const supplierUnitW = Math.floor(supplierTotalW / 2);
  const supplierFinalW = supplierTotalW - supplierUnitW;
  const widths = { wNr, wDesc, wQty, wUnit, wCur, wKdv, supplierUnitW, supplierFinalW, wComment };
  const supplierAreaW = supplierTotalW * suppliers.length;
  const totalRowW = fixedLeft + supplierAreaW + wComment;

  let itemSeq = 0;

  return (
    <Document>
      <Page size="A3" orientation="landscape" style={styles.page} wrap>
        <View style={styles.table}>
          <TopHeaderBlock
            wLogo={wNr + wDesc}
            wFx={wQty + wUnit + wCur + wKdv}
            suppliers={suppliers}
            supplierTotalW={supplierTotalW}
            supplierAreaW={supplierAreaW}
            wComment={wComment}
            mukayeseRequest={mukayeseRequest}
            request={request}
          />
          <View style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderColor: colors.black }}>
            <View style={{ flexDirection: 'column', width: fixedLeft + supplierAreaW }}>
              <ColumnHeaderRow widths={widths} suppliers={suppliers} priceLabel={priceHeaderLabel} />
              <DataRows
                items={items}
                suppliers={suppliers}
                priceMap={priceMap}
                totals={totals}
                widths={widths}
                incrementSeq={() => ++itemSeq}
              />
              <TotalRows
                suppliers={suppliers}
                totals={totals}
                fixedLeft={fixedLeft}
                supplierTotalW={supplierTotalW}
              />
              <SupplierFooterRows
                suppliers={suppliers}
                fixedLeft={fixedLeft}
                supplierTotalW={supplierTotalW}
              />
            </View>
            <View style={{ width: wComment, padding: 4 }}>
              <Text style={styles.text}>{mukayeseRequest.notes || ''}</Text>
            </View>
          </View>
          <RequestInfoSection
            mukayeseRequest={mukayeseRequest}
            requester={requester}
            request={request}
            totalRowW={totalRowW}
          />
          <SignatureSection
            approvals={approvals}
            signatures={signatures}
            totalRowW={totalRowW}
          />
        </View>

        <View style={styles.pageFooter} fixed>
          <Text style={styles.pageFooterText}>RT Enerji · Mukayese Formu</Text>
        </View>
      </Page>
    </Document>
  );
};

// ============================================================================
// TopHeaderBlock — logo + EUR/USD + FİRMA/KONU/ÜRÜN başlığı + Form info
// ============================================================================

interface TopHeaderProps {
  wLogo: number;
  wFx: number;
  suppliers: SupplierCol[];
  supplierTotalW: number;
  supplierAreaW: number;
  wComment: number;
  mukayeseRequest: MukayeseRequest;
  request: ComparisonFormRequest;
}

const TopHeaderBlock: React.FC<TopHeaderProps> = ({
  wLogo, wFx, suppliers, supplierTotalW, supplierAreaW, wComment, mukayeseRequest, request,
}) => {
  const formDate = mukayeseRequest.form_date
    ? format(new Date(mukayeseRequest.form_date), 'dd.MM.yyyy')
    : '-';
  return (
    <>
      <View style={styles.row}>
        <View style={[styles.logoCell, { width: wLogo }]}>
          <Image src={getLogoPath()} style={styles.logoImage} />
        </View>
        <View style={[styles.fxCol, { width: wFx }]}>
          <View style={styles.fxRow}>
            <Text style={styles.fxLabel}>EUR</Text>
            <Text style={styles.fxValue}>
              {mukayeseRequest.fx_eur_try ? fmtMoney(Number(mukayeseRequest.fx_eur_try)) : ''}
            </Text>
          </View>
          <View style={styles.fxRow}>
            <Text style={styles.fxLabel}>USD</Text>
            <Text style={styles.fxValue}>
              {mukayeseRequest.fx_usd_try ? fmtMoney(Number(mukayeseRequest.fx_usd_try)) : ''}
            </Text>
          </View>
          <View style={styles.fxRowLast}>
            <Text style={styles.fxLabel}>€/$</Text>
            <Text style={styles.fxValue}>
              {mukayeseRequest.fx_eur_usd ? fmtMoney(Number(mukayeseRequest.fx_eur_usd)) : ''}
            </Text>
          </View>
        </View>
        <View style={[styles.cell, { width: supplierAreaW, alignItems: 'center' }]}>
          <Text style={styles.textTitleLg}>{mukayeseRequest.project_title || '-'}</Text>
        </View>
        <View style={[styles.formInfoCell, { width: wComment }]}>
          <Text style={styles.formInfoLine}>FORM DÜZENLENME TARİHİ: {formDate}</Text>
          <Text style={styles.formInfoLine}>DÜZENLEYEN: {mukayeseRequest.preparer_full_name || '-'}</Text>
          <Text style={styles.formInfoLine}>REF: {request?.request_no || '-'}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <View style={[styles.cell, styles.bgSub, { width: wLogo }]}>
          <Text style={styles.text}> </Text>
        </View>
        <View style={[styles.cell, styles.bgSub, { width: wFx, alignItems: 'center' }]}>
          <Text style={styles.textBoldCenter}>TCMB DÖVİZ SATIŞ KURU</Text>
        </View>
        {suppliers.map((s, i) => (
          <View
            key={s.id}
            style={[styles.cell, styles.bgHeader, { width: supplierTotalW, alignItems: 'center' }]}
          >
            <Text style={styles.textBoldCenter}>{s.company_name || `FİRMA ${i + 1}`}</Text>
          </View>
        ))}
        <View style={[styles.cellLast, styles.bgSub, { width: wComment, alignItems: 'flex-start' }]}>
          <Text style={styles.textBoldCenter}>AÇIKLAMA VE YORUMLAR:</Text>
        </View>
      </View>
    </>
  );
};

// ============================================================================
// ColumnHeaderRow — Nr | Mal/Hizmet | Miktar | Birim | (BF, TF)*N | empty
// ============================================================================

interface Widths {
  wNr: number; wDesc: number; wQty: number; wUnit: number; wCur: number; wKdv: number;
  supplierUnitW: number; supplierFinalW: number; wComment: number;
}

const ColumnHeaderRow: React.FC<{ widths: Widths; suppliers: SupplierCol[]; priceLabel: string | null }> = ({
  widths, suppliers, priceLabel,
}) => (
  <View style={styles.row}>
    <View style={[styles.cell, { width: widths.wNr }]}><Text style={styles.textBoldCenter}>Nr</Text></View>
    <View style={[styles.cell, { width: widths.wDesc }]}><Text style={styles.textBoldCenter}>Mal ve Hizmet Bilgileri</Text></View>
    <View style={[styles.cell, styles.bgHeader, { width: widths.wQty }]}><Text style={styles.textBoldCenter}>Miktar</Text></View>
    <View style={[styles.cell, styles.bgHeader, { width: widths.wUnit }]}><Text style={styles.textBoldCenter}>Birim</Text></View>
    <View style={[styles.cell, styles.bgHeader, { width: widths.wCur }]}><Text style={styles.textBoldCenter}>PB</Text></View>
    <View style={[styles.cell, styles.bgHeader, { width: widths.wKdv }]}><Text style={styles.textBoldCenter}>KDV</Text></View>
    {suppliers.map((s) => (
      <React.Fragment key={s.id}>
        <View style={[styles.cell, { width: widths.supplierUnitW }]}>
          <Text style={styles.textBoldCenter}>
            {priceLabel ? `BİRİM FİYAT (${priceLabel})` : 'BİRİM FİYAT'}
          </Text>
        </View>
        <View style={[styles.cell, { width: widths.supplierFinalW }]}>
          <Text style={styles.textBoldCenter}>TOPLAM FİYAT</Text>
        </View>
      </React.Fragment>
    ))}
  </View>
);

// ============================================================================
// DataRows — ITEM ve SUBTOTAL satırları (her firma için BF + TF)
// ============================================================================

interface DataRowsProps {
  items: ItemRow[];
  suppliers: SupplierCol[];
  priceMap: Record<string, number>;
  totals: MatrixTotals;
  widths: Widths;
  incrementSeq: () => number;
}

const DataRows: React.FC<DataRowsProps> = ({
  items, suppliers, priceMap, totals, widths, incrementSeq,
}) => (
  <>
    {items.map((it) => {
      const isSub = it.row_type === 'SUBTOTAL';
      const seq = !isSub ? incrementSeq() : null;
      const minMax = totals.minMaxByItem[it.id];
      const pricing = totals.rowPricing[it.id];
      const qty = typeof it.quantity === 'number' ? it.quantity : Number(it.quantity) || 0;
      return (
        <View key={it.id} style={[styles.row, ...(isSub ? [styles.bgSub] : [])]} wrap={false}>
          <View style={[styles.cell, { width: widths.wNr }]}>
            <Text style={styles.textBoldCenter}>{isSub ? 'Σ' : seq}</Text>
          </View>
          <View style={[styles.cell, { width: widths.wDesc }]}>
            <Text style={isSub ? styles.textBold : styles.text}>
              {it.description || (isSub ? 'Ara Toplam' : '-')}
            </Text>
          </View>
          <View style={[styles.cell, { width: widths.wQty }]}>
            <Text style={styles.textRight}>{isSub ? '' : fmtQty(it.quantity)}</Text>
          </View>
          <View style={[styles.cell, { width: widths.wUnit }]}>
            <Text style={styles.textCenter}>
              {isSub ? '' : (UNIT_LABEL[it.unit || ''] || it.unit || '')}
            </Text>
          </View>
          <View style={[styles.cell, { width: widths.wCur }]}>
            <Text style={styles.textCenter}>
              {pricing ? CURRENCY_LABEL[pricing.currency] || pricing.currency : ''}
            </Text>
          </View>
          <View style={[styles.cell, { width: widths.wKdv }]}>
            <Text style={styles.textCenter}>
              {pricing ? `%${formatKdvRate(pricing.kdvRate)}` : ''}
            </Text>
          </View>
          {suppliers.map((s) => {
            if (isSub) {
              // Blok karışık para birimi içerebilir → birim fiyat + toplam alanı birleşik
              return (
                <View
                  key={s.id}
                  style={[styles.cell, { width: widths.supplierUnitW + widths.supplierFinalW }]}
                >
                  {bagLines(totals.subtotalValues[it.id]?.[s.id]).map((line) => (
                    <Text key={line} style={styles.textBoldRight}>{line}</Text>
                  ))}
                </View>
              );
            }
            const up = priceMap[`${it.id}:${s.id}`];
            const lineTotal = typeof up === 'number' ? qty * up : null;
            let highlight: typeof styles.cellMin | null = null;
            if (minMax && typeof up === 'number' && minMax.min !== minMax.max) {
              if (up === minMax.min) highlight = styles.cellMin;
              else if (up === minMax.max) highlight = styles.cellMax;
            }
            const hl = highlight ? [highlight] : [];
            return (
              <React.Fragment key={s.id}>
                <View style={[styles.cell, { width: widths.supplierUnitW }, ...hl]}>
                  <Text style={styles.textRight}>
                    {typeof up === 'number' ? fmtMoney(up) : '-'}
                  </Text>
                </View>
                <View style={[styles.cell, { width: widths.supplierFinalW }, ...hl]}>
                  <Text style={styles.textRight}>
                    {lineTotal !== null ? fmtMoney(lineTotal) : '-'}
                  </Text>
                </View>
              </React.Fragment>
            );
          })}
        </View>
      );
    })}
  </>
);

// ============================================================================
// TotalRows — TOPLAM (KDV Hariç) ve TOPLAM (KDV Dahil)
// ============================================================================

interface TotalRowsProps {
  suppliers: SupplierCol[];
  totals: MatrixTotals;
  fixedLeft: number;
  supplierTotalW: number;
}

const TotalRows: React.FC<TotalRowsProps> = ({
  suppliers, totals, fixedLeft, supplierTotalW,
}) => {
  if (suppliers.length === 0) return null;
  const labels = kdvLabels(totals.kdvRates);
  // Değer hücresi firmanın birim fiyat + toplam alanını kaplar (çok satırlı tutar sığsın)
  const renderRow = (
    label: string,
    getLines: (sid: string) => string[],
    dark: boolean,
  ) => (
    <View style={[styles.row, dark ? styles.bgHeader : styles.bgSub]} wrap={false}>
      <View style={[styles.cell, { width: fixedLeft }]}>
        <Text style={styles.textBoldRight}>{label}</Text>
      </View>
      {suppliers.map((s) => (
        <View key={s.id} style={[styles.cell, { width: supplierTotalW }]}>
          {getLines(s.id).map((line) => (
            <Text key={line} style={styles.textBoldRight}>{line}</Text>
          ))}
        </View>
      ))}
    </View>
  );
  const tryLine = (v: number | null | undefined) => [v === null || v === undefined ? '-' : `${fmtMoney(v)} TL`];
  return (
    <>
      {renderRow('TOPLAM (KDV HARİÇ)', (sid) => bagLines(totals.columnTotalsExKdv[sid]), false)}
      {renderRow(labels.kdv.toLocaleUpperCase('tr-TR'), (sid) => bagLines(totals.columnKdv[sid]), false)}
      {renderRow(`TOPLAM (${labels.incKdv.toLocaleUpperCase('tr-TR')})`, (sid) => bagLines(totals.columnTotalsIncKdv[sid]), true)}
      {totals.tryEquivalent && (
        <>
          {renderRow('TL KARŞILIĞI (KDV HARİÇ · TCMB)', (sid) => tryLine(totals.tryEquivalent?.exKdv[sid]), false)}
          {renderRow('TL KARŞILIĞI (KDV DAHİL · TCMB)', (sid) => tryLine(totals.tryEquivalent?.incKdv[sid]), true)}
        </>
      )}
    </>
  );
};

// ============================================================================
// SupplierFooterRows — Ödeme Şekli / Teslim / Teknik / Yetkili / Telefon
// ============================================================================

interface SupplierFooterRowsProps {
  suppliers: SupplierCol[];
  fixedLeft: number;
  supplierTotalW: number;
}

const SupplierFooterRows: React.FC<SupplierFooterRowsProps> = ({
  suppliers, fixedLeft, supplierTotalW,
}) => {
  if (suppliers.length === 0) return null;
  const rows: { label: string; key: keyof SupplierCol }[] = [
    { label: 'ÖDEME ŞEKLİ', key: 'payment_terms' },
    { label: 'TESLİM SÜRESİ', key: 'delivery_time' },
    { label: 'TEKNİK AÇIKLAMA', key: 'technical_description' },
    { label: 'FİRMA YETKİLİSİ', key: 'contact_name' },
    { label: 'TELEFON', key: 'contact_phone' },
  ];
  return (
    <>
      {rows.map((r) => (
        <View key={r.key} style={styles.row} wrap={false}>
          <View style={[styles.cell, styles.bgSub, { width: fixedLeft }]}>
            <Text style={styles.textBold}>{r.label}</Text>
          </View>
          {suppliers.map((s) => (
            <View key={s.id} style={[styles.cell, { width: supplierTotalW }]}>
              <Text style={styles.text}>{(s[r.key] as string | null | undefined) || '-'}</Text>
            </View>
          ))}
        </View>
      ))}
    </>
  );
};

// ============================================================================
// RequestInfoSection — Proje / Şirket / Konu / İçerik / Miktar / Sebep / Notlar
// ============================================================================

interface RequestInfoProps {
  mukayeseRequest: MukayeseRequest;
  requester: PdfRequester;
  request: ComparisonFormRequest;
  totalRowW: number;
}

const RequestInfoSection: React.FC<RequestInfoProps> = ({
  mukayeseRequest, requester, totalRowW,
}) => {
  const labelW = 150;
  const valueW = totalRowW - labelW;
  const requesterName = requester
    ? `${requester.first_name || ''} ${requester.last_name || ''}`.trim()
    : '-';
  const rows: { label: string; value: string }[] = [
    { label: 'ŞİRKET', value: mukayeseRequest.company || '-' },
    { label: 'KONU', value: mukayeseRequest.subject || '-' },
    { label: 'TALEP İÇERİĞİ', value: mukayeseRequest.request_content || '-' },
    { label: 'TALEP MİKTARI / TUTARI', value: mukayeseRequest.request_amount_text || '-' },
    { label: 'TALEP NEDENİ', value: mukayeseRequest.request_reason || '-' },
    { label: 'HAZIRLAYAN', value: requesterName },
  ];
  return (
    <>
      <View style={[styles.row, styles.bgHeader]} wrap={false}>
        <View style={[styles.cellLast, { width: totalRowW, alignItems: 'center' }]}>
          <Text style={styles.textTitleLg}>TALEP BİLGİLERİ</Text>
        </View>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={styles.row} wrap={false}>
          <View style={[styles.reqLabel, styles.bgSub, { width: labelW }]}>
            <Text style={styles.textBold}>{r.label}</Text>
          </View>
          <View style={[styles.reqValue, { width: valueW }]}>
            <Text style={styles.text}>{r.value}</Text>
          </View>
        </View>
      ))}
    </>
  );
};

// ============================================================================
// SignatureSection — Talep sahibi + onaylayanlar
// ============================================================================

interface SignatureSectionProps {
  approvals: PdfApproval[];
  signatures: Record<string, SignatureInfo>;
  totalRowW: number;
}

const SignatureSection: React.FC<SignatureSectionProps> = ({
  approvals, signatures, totalRowW,
}) => {
  const sortedApprovals = [...(approvals || [])].sort(
    (a, b) => (a.workflow_step?.step_order ?? 0) - (b.workflow_step?.step_order ?? 0),
  );
  const blocks = sortedApprovals.map((a) => ({
    role: (a.workflow_step?.name || a.workflow_step?.static_position?.title || 'ONAY').toUpperCase(),
    name: a.approver
      ? `${a.approver.first_name || ''} ${a.approver.last_name || ''}`.trim()
      : '-',
    sig: a.status === 'APPROVED'
      ? renderSig(signatures, a.approver?.id)
      : a.status === 'REJECTED'
        ? <Text style={{ fontSize: 9, fontWeight: 700, color: '#DC2626' }}>Reddedildi</Text>
        : <Text style={styles.signaturePending}></Text>,
    meta: a.decided_at ? formatTrDate(a.decided_at, '.') : '',
    comment: a.comment || '',
  }));
  const cellW = Math.floor(totalRowW / Math.max(blocks.length, 1));
  return (
    <View style={styles.row} wrap={false}>
      {blocks.map((b, i) => {
        const last = i === blocks.length - 1;
        return (
          <View
            key={i}
            style={[last ? styles.signatureCellLast : styles.signatureCell, { width: cellW }]}
          >
            <Text style={styles.signatureRoleText}>{b.role}</Text>
            <Text style={styles.signatureNameText}>{b.name}</Text>
            <View style={styles.signatureBox}>{b.sig}</View>
            {b.meta ? <Text style={styles.signatureMeta}>{b.meta}</Text> : null}
            {b.comment ? <Text style={styles.signatureComment}>{b.comment}</Text> : null}
          </View>
        );
      })}
    </View>
  );
};



