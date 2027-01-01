// Browser version of the solar report: the same report, opened in a new tab with the
// browser's print box (where "Save as PDF" is one of the choices). Nothing is uploaded.
import { reportHtml } from '../lib/report.js';

export async function shareReport(details) {
  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const html = reportHtml({ ...details, date });
  // Opened straight from the tap, so pop-up blockers allow it.
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.open();
    tab.document.write(html);
    tab.document.close();
    tab.document.title = 'Your solar report – Drecoszns';
    setTimeout(() => { try { tab.focus(); tab.print(); } catch { /* the rider closed it */ } }, 400);
    return;
  }
  // Pop-ups blocked: print from a hidden frame on this page instead.
  const frame = Object.assign(document.createElement('iframe'), { title: 'Solar report' });
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  frame.contentDocument.open(); frame.contentDocument.write(html); frame.contentDocument.close();
  setTimeout(() => { frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); }, 300);
}
