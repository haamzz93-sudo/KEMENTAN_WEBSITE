import { VarietyApplication } from '@/types';

function escapePdfText(text: string): string {
  return String(text || '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxLen = 62): string[] {
  const words = String(text || '-').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxLen) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['-'];
}

export function downloadBlob(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}

function buildSimplePdfBlob(
  headerSubtitle: string,
  documentTitle: string,
  rows: Array<[string, string]>,
  footerNote: string
): Blob {
  const streamCommands: string[] = [
    'BT',
    '/F2 13 Tf',
    '50 790 Td',
    `(${escapePdfText('KEMENTERIAN PERTANIAN REPUBLIK INDONESIA')}) Tj`,
    '0 -18 Td',
    '/F2 11 Tf',
    `(${escapePdfText(headerSubtitle)}) Tj`,
    '0 -16 Td',
    '/F1 9 Tf',
    `(${escapePdfText(documentTitle)}) Tj`,
    '0 -12 Td',
    `(${escapePdfText('=============================================================================')}) Tj`,
    '0 -20 Td',
  ];

  for (const [label, value] of rows) {
    const wrapped = wrapLines(value, 62);
    streamCommands.push('/F2 9.5 Tf');
    streamCommands.push(`(${escapePdfText(label + ':')}) Tj`);
    streamCommands.push('/F1 9.5 Tf');
    streamCommands.push(`170 0 Td (${escapePdfText(wrapped[0])}) Tj`);
    streamCommands.push('-170 -16 Td');
    for (let i = 1; i < wrapped.length; i++) {
      streamCommands.push(`170 0 Td (${escapePdfText(wrapped[i])}) Tj`);
      streamCommands.push('-170 -14 Td');
    }
  }

  streamCommands.push('0 -16 Td');
  streamCommands.push('/F1 8.5 Tf');
  streamCommands.push(`(${escapePdfText(footerNote)}) Tj`);
  streamCommands.push('ET');

  const streamContent = streamCommands.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return new Blob([pdf], { type: 'application/pdf' });
}

/**
 * Generates a valid downloadable PDF 1.4 dossier for a variety registration application.
 */
export function generateVarietyDossierPdfBlob(item: VarietyApplication): Blob {
  const stageLabels: Record<string, string> = {
    layanan_1_rencana_uji: 'Layanan 1 - Pemberitahuan Rencana Pengujian (Lampiran 1)',
    layanan_2_permohonan_sidang: 'Layanan 2 - Sidang Penilaian TP2VH (Lampiran 2.a)',
    layanan_3_masa_sanggah: 'Layanan 3 - Publikasi Masa Sanggah Publik (30 Hari)',
    layanan_4_selesai_terdaftar: 'Layanan 4 - Selesai - Surat Rekomendasi Terbit (100% Masa Sanggah)',
  };

  return buildSimplePdfBlob(
    'DIREKTORAT PERBENIHAN HORTIKULTURA - SIM-BENIH HORTI',
    'Berkas Resmi Permohonan Pendaftaran Varietas (Permentan No. 24 Tahun 2025)',
    [
      ['Kode Tiket / Registrasi', item.trackingCode],
      ['Nama Calon Varietas', item.proposedVarietyName],
      ['Komoditas / Kategori', `${item.commodityName} (${item.cropType})`],
      ['Pemohon / Lembaga', item.applicantName],
      ['Tipe Instansi', item.institutionType],
      ['Tanggal Pengajuan', item.submissionDate],
      ['Nomor Surat Rencana Uji', item.testNoticeLetterNo || '-'],
      ['Nomor Surat Respon Uji', item.testResponseLetterNo || '-'],
      ['Silsilah / Asal Pemuliaan', item.lineage || '-'],
      ['Tahapan Layanan Saat Ini', stageLabels[item.currentStage] || item.currentStage],
      ['Status Terkini', item.statusText || '-'],
      ['Tanggal / Status TP2VH', `${item.tp2vhSessionDate || '-'} (${item.tp2vhSessionStatus || 'belum_sidang'})`],
      ['Catatan Sidang TP2VH', item.tp2vhNotes || '-'],
      ['Nomor Rekomendasi / SK', item.recommendationLetterNo || '-'],
      ['Nomor Tanda Daftar Resmi', item.registrationNumber || '-'],
    ],
    'Dokumen ini digenerate otomatis oleh Portal SIM-BENIH HORTI Kementan RI.'
  );
}

/**
 * Generates an official producer/distributor legitimacy PDF certificate.
 */
export function generateProducerLegitimacyPdfBlob(item: {
  businessName: string;
  ownerName?: string;
  regNumber?: string;
  role?: string;
  province?: string;
  regency?: string;
  certNumber?: string;
  certExpiry?: string;
  commodity?: string;
  variety?: string;
  landAreaHa?: number | string;
  capacity?: string;
  status?: string;
}): Blob {
  return buildSimplePdfBlob(
    'BALAI PENGAWASAN DAN SERTIFIKASI BENIH (BPSB) - MODUL A',
    'Lembar Legitimasi & Sertifikat Kompetensi Produsen / Pengedar Benih Hortikultura',
    [
      ['Nama Badan Usaha / Poktan', item.businessName],
      ['Nama Pimpinan / Pemilik', item.ownerName || '-'],
      ['Nomor Registrasi BPSB', item.regNumber || '-'],
      ['Peran Usaha', (item.role || 'produsen').toUpperCase()],
      ['Wilayah Provinsi / Kab.', `${item.province || '-'} - ${item.regency || '-'}`],
      ['No. Sertifikat Kompetensi', item.certNumber || '-'],
      ['Masa Berlaku Sertifikat', item.certExpiry || '-'],
      ['Komoditas & Varietas', `${item.commodity || '-'} (Var: ${item.variety || '-'})`],
      ['Luas Lahan & Kapasitas', `${item.landAreaHa || '-'} Ha | ${item.capacity || '-'}`],
      ['Status Legalitas', (item.status || 'aktif').toUpperCase()],
    ],
    'Lembar legitimasi resmi terverifikasi oleh Sistem SIM-BENIH HORTI Kementan RI.'
  );
}

/**
 * Generates an official monthly seed production balance report PDF.
 */
export function generateSeedReportPdfBlob(report: {
  title: string;
  institution?: string;
  period?: string;
  file?: string;
}): Blob {
  return buildSimplePdfBlob(
    'DIREKTORAT PERBENIHAN HORTIKULTURA - MODUL B',
    'Dokumen Rekapitulasi Neraca Produksi & Penyaluran Benih Bulanan',
    [
      ['Judul Laporan / Komoditas', report.title],
      ['Instansi / Lembaga Pelapor', report.institution || '-'],
      ['Periode Pelaporan', report.period || '-'],
      ['Referensi File Lampiran', report.file || '-'],
      ['Status Verifikasi', 'Terverifikasi & Tersinkronisasi ke Basis Data Nasional'],
    ],
    'Dokumen rekapitulasi neraca benih resmi Portal SIM-BENIH HORTI Kementan RI.'
  );
}

/**
 * Generates an official login credential PDF card for a producer/applicant account.
 */
export function generateProducerAccountPdfBlob(acc: {
  businessName: string;
  username: string;
  email: string;
  password?: string;
  province?: string;
  certNumber?: string;
  hasLssm?: boolean;
}): Blob {
  return buildSimplePdfBlob(
    'DIREKTORAT PERBENIHAN HORTIKULTURA - KARTU AKUN RESMI',
    'Kredensial Akses Portal SIM-BENIH HORTI (https://kementan.unsmadiun.id/login)',
    [
      ['Nama Badan Usaha / Produsen', acc.businessName],
      ['Username Login', acc.username],
      ['Email Terdaftar', acc.email],
      ['Password Default', acc.password || '123456'],
      ['Hak Akses Role', 'Produsen / Pemohon (applicant)'],
      ['Status Akreditasi LSSM', acc.hasLssm ? 'TERAKREDITASI LSSM (Input Produksi Mandiri)' : 'NON-LSSM (Pelaporan Produksi via BPSB)'],
      ['Wilayah Provinsi', acc.province || '-'],
      ['Nomor Registrasi / Sertifikat', acc.certNumber || '-'],
      ['URL Portal Login', 'https://kementan.unsmadiun.id/login'],
    ],
    'Harap segera mengganti password default setelah login pertama melalui menu Profil & Akun Saya.'
  );
}

/**
 * Opens the browser's native print dialog directly with an official formatted producer legitimacy sheet.
 */
export function printProducerLegitimacy(item: {
  businessName: string;
  ownerName?: string;
  regNumber?: string;
  role?: string;
  province?: string;
  regency?: string;
  certNumber?: string;
  certExpiry?: string;
  commodity?: string;
  variety?: string;
  landAreaHa?: number | string;
  capacity?: string;
  status?: string;
}): void {
  if (typeof window === 'undefined') return;
  const esc = (s: unknown) =>
    String(s ?? '-')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Lembar Legitimasi - ${esc(item.businessName)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
    .kop { border-bottom: 3px double #064e3b; padding-bottom: 12px; margin-bottom: 18px; text-align: center; }
    .kop h1 { margin: 0; font-size: 16px; color: #064e3b; text-transform: uppercase; letter-spacing: 0.5px; }
    .kop h2 { margin: 4px 0 2px; font-size: 13px; color: #0f172a; }
    .kop p { margin: 0; font-size: 11px; color: #475569; }
    .doc-title { text-align: center; font-weight: bold; font-size: 14px; margin: 16px 0 4px; text-decoration: underline; }
    .doc-sub { text-align: center; font-size: 11px; color: #475569; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    td { padding: 8px 10px; border: 1px solid #cbd5e1; vertical-align: top; }
    td.label { width: 34%; font-weight: bold; background: #f8fafc; color: #334155; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; background: #d1fae5; color: #065f46; font-weight: bold; font-size: 11px; }
    .footer { margin-top: 28px; display: flex; justify-content: space-between; font-size: 11px; }
    .sign { text-align: center; width: 230px; }
    .sign-space { height: 56px; }
  </style>
</head>
<body>
  <div class="kop">
    <h1>Kementerian Pertanian Republik Indonesia</h1>
    <h2>Direktorat Jenderal Hortikultura — Direktorat Perbenihan Hortikultura</h2>
    <p>Sistem Informasi Manajemen Terpadu Perbenihan Hortikultura (SIM-BENIH HORTI)</p>
  </div>
  <div class="doc-title">LEMBAR LEGITIMASI &amp; SERTIFIKAT KOMPETENSI</div>
  <div class="doc-sub">Produsen / Pengedar Benih Tanaman Hortikultura Terdaftar</div>
  <table>
    <tr><td class="label">Nama Badan Usaha / Poktan</td><td><strong>${esc(item.businessName)}</strong></td></tr>
    <tr><td class="label">Nama Pimpinan / Pemilik</td><td>${esc(item.ownerName)}</td></tr>
    <tr><td class="label">Nomor Registrasi BPSB</td><td><code>${esc(item.regNumber)}</code></td></tr>
    <tr><td class="label">Peran Usaha</td><td>${esc((item.role || 'produsen').toUpperCase())}</td></tr>
    <tr><td class="label">Wilayah Provinsi / Kab.</td><td>${esc(item.province)} — ${esc(item.regency)}</td></tr>
    <tr><td class="label">No. Sertifikat Kompetensi</td><td><code>${esc(item.certNumber)}</code></td></tr>
    <tr><td class="label">Masa Berlaku Sertifikat</td><td>${esc(item.certExpiry)}</td></tr>
    <tr><td class="label">Komoditas &amp; Varietas</td><td>${esc(item.commodity)} (Var: ${esc(item.variety)})</td></tr>
    <tr><td class="label">Luas Lahan &amp; Kapasitas</td><td>${esc(item.landAreaHa)} Ha | ${esc(item.capacity)}</td></tr>
    <tr><td class="label">Status Legalitas</td><td><span class="badge">${esc((item.status || 'aktif').toUpperCase())}</span></td></tr>
  </table>
  <div class="footer">
    <div>
      <p>Dicetak dari Portal SIM-BENIH HORTI<br/>Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}</p>
    </div>
    <div class="sign">
      <div>Mengetahui,<br/><strong>Kepala Balai / Petugas BPSB</strong></div>
      <div class="sign-space"></div>
      <div>( Dokumen Terverifikasi Elektronik )</div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 200);
  }
}
