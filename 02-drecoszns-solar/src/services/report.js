// Makes the solar report as a PDF on the phone, then opens the share sheet (save to Files, email,
// WhatsApp, print). Nothing is uploaded: the PDF is made and kept on the device.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { reportHtml } from '../lib/report.js';

export async function shareReport(details) {
  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const html = reportHtml({ ...details, date });
  // iOS ignores the page margins in the HTML and takes them here (72 = 1 inch).
  const { uri } = await Print.printToFileAsync({ html, margins: { top: 45, bottom: 45, left: 45, right: 45 } });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf', dialogTitle: 'Your solar report' });
  } else {
    await Print.printAsync({ uri });
  }
}
