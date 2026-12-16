import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';
import { CoverHeader } from './approval-cover-shared';
import { CONTACT_FORM_FIXED, CONTACT_FORM_ROWS } from '@/lib/contract-cover/constants';
import type { ContractCoverRecord } from '@/lib/contract-cover/display';

// Sözleşme Kapağı (REBV-46) — "SÖZLEŞME İLETİŞİM FORMU" (kağıt: iletisim_formu.docx).
// Sarı alanlar (adres / telefon / web) sabittir (CONTACT_FORM_FIXED). Sağ alttaki
// "Kaşe / İmza" kutusu sayfaya MUTLAK konumludur; Genel Müdür adımında şirket kaşesi +
// imza CONTACT_FORM_STAMP_RATIO konumuna basılır (lib/contract-cover/documents.ts).

// A4 (pt) ve kutu yerleşimi — oranlar bu değerlerden türetilir, birlikte değiştir
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const BOX_W = 220;
const BOX_H = 110;
const BOX_RIGHT = 40;
const BOX_BOTTOM = 50;
/** Kaşe görselinin (190×75) kutu içindeki sol-üst köşesi, sayfa oranı (UI üst-sol orijin) */
export const CONTACT_FORM_STAMP_RATIO = {
  x: (PAGE_W - BOX_RIGHT - BOX_W + (BOX_W - 190) / 2) / PAGE_W,
  y: (PAGE_H - BOX_BOTTOM - BOX_H + (BOX_H - 75) / 2 + 6) / PAGE_H,
} as const;

Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-regular-webfont.ttf', fontWeight: 400 },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-bold-webfont.ttf', fontWeight: 700 },
  ],
});

const styles = StyleSheet.create({
  // paddingBottom kutuyu (bottom 50 + 110) tablo taşmasından korur
  page: { paddingTop: 30, paddingHorizontal: 40, paddingBottom: 170, fontSize: 9.5, fontFamily: 'Roboto' },
  table: { borderWidth: 1, borderColor: '#000000', marginTop: 10 },
  row: { flexDirection: 'row', borderTopWidth: 1, borderColor: '#000000', minHeight: 26 },
  rowFirst: { borderTopWidth: 0 },
  labelCell: {
    width: '36%',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRightWidth: 1,
    borderColor: '#000000',
    backgroundColor: '#F2F2F2',
    justifyContent: 'center',
  },
  valueCell: { flex: 1, paddingVertical: 5, paddingHorizontal: 6, justifyContent: 'center' },
  label: { fontWeight: 700, fontSize: 9 },
  value: { fontSize: 9.5 },
  signBox: {
    position: 'absolute',
    right: BOX_RIGHT,
    bottom: BOX_BOTTOM,
    width: BOX_W,
    height: BOX_H,
    borderWidth: 1,
    borderColor: '#BBBBBB',
    borderStyle: 'dashed',
    alignItems: 'center',
    padding: 4,
  },
  signLabel: { fontSize: 8, color: '#666666' },
});

type ContactRowKey = (typeof CONTACT_FORM_ROWS)[number]['key'];

function rowValue(r: ContractCoverRecord, key: ContactRowKey): string {
  switch (key) {
    case 'fixed_address':
      return CONTACT_FORM_FIXED.address;
    case 'fixed_phone':
      return CONTACT_FORM_FIXED.phone;
    case 'fixed_web':
      return CONTACT_FORM_FIXED.web;
    default:
      return (r[key] as string | null) ?? '';
  }
}

export const ContractContactFormPDFTemplate: React.FC<{ contractRequest: ContractCoverRecord }> = ({ contractRequest }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <CoverHeader title="SÖZLEŞME İLETİŞİM FORMU" />
      <View style={styles.table}>
        {CONTACT_FORM_ROWS.map((row, i) => (
          <View key={row.key} style={[styles.row, i === 0 ? styles.rowFirst : {}]} wrap={false}>
            <View style={styles.labelCell}>
              <Text style={styles.label}>{row.label}</Text>
            </View>
            <View style={styles.valueCell}>
              {/* breakLongTokens kullanılmaz: e-posta/web adreslerine boşluk sokar */}
              <Text style={styles.value}>{rowValue(contractRequest, row.key)}</Text>
            </View>
          </View>
        ))}
      </View>
      {/* Kaşe + Genel Müdür imzası buraya basılır (CONTACT_FORM_STAMP_RATIO) */}
      <View style={styles.signBox} fixed>
        <Text style={styles.signLabel}>Kaşe / İmza</Text>
      </View>
    </Page>
  </Document>
);
