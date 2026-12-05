import React from 'react';
import { Text, View } from '@react-pdf/renderer';
import type { SignatureInfo } from './types';

// Vekalet (Faz B, REBV-51): onay vekaleten verildiyse imza VEKİLİNDİR ve altına
// "Vekaleten: <vekil>" notu düşer (generate-request-pdf.ts → SignatureInfo.onBehalfNote).
// Kolonun ad/ünvanı onaycınındır; not kimin imzaladığını gösterir.
// Roboto her şablonda kayıtlı (Türkçe karakter).
const NOTE_STYLE = { fontSize: 6, color: '#6B7280', marginTop: 1, fontFamily: 'Roboto' } as const;

/** Not yoksa imza elemanı aynen döner — şablon düzeni değişmez. */
export function withOnBehalfNote(
  signature: React.ReactElement,
  sig: SignatureInfo | undefined
): React.ReactElement {
  if (!sig?.onBehalfNote) return signature;
  return (
    <View style={{ alignItems: 'center' }}>
      {signature}
      <Text style={NOTE_STYLE}>{sig.onBehalfNote}</Text>
    </View>
  );
}
