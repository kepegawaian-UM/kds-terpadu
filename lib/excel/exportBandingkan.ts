import ExcelJS from "exceljs";

import { BIDANG_PERUBAHAN, type BidangPerubahan, type PerubahanPegawai, ringkasPerBidang } from "@/lib/domain/perubahanData";
import type { HasilPerbandinganBatch } from "@/lib/standarisasi/bandingkan";

const NAMA_SHEET_PERUBAHAN: Record<BidangPerubahan, string> = {
  "Golongan/pangkat": "Perubahan Golongan",
  "Pendidikan terakhir": "Perubahan Pendidikan",
  "Jabatan fungsional dosen": "Perubahan JF Dosen",
  "Jabatan fungsional tendik": "Perubahan JF Tendik",
  "Fungsi umum/pelaksana": "Perubahan Fungsi Umum",
  "Status kepegawaian": "Perubahan Status",
  "Jenis pegawai": "Perubahan Jenis Pegawai",
  "Unit kerja": "Perubahan Unit Kerja",
  "Jabatan tambahan": "Perubahan Jabatan Tambahan",
  Nama: "Perubahan Nama",
  TMT: "Perubahan TMT",
};

function cariAlasan(
  catatan: HasilPerbandinganBatch["catatanTersimpan"],
  kategori: string,
  nipUtama: string
): string {
  return catatan.find((c) => c.kategori === kategori && c.nipUtama === nipUtama)?.alasan ?? "";
}

export async function generateBandingkanExport(hasil: HasilPerbandinganBatch, perubahan: PerubahanPegawai[] = []): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();

  const wsBaru = workbook.addWorksheet("Orang Baru");
  wsBaru.columns = [
    { header: "NIP", key: "nip", width: 22 },
    { header: "Nama", key: "nama", width: 42 },
    { header: "Jenis Pegawai", key: "jenisPegawai", width: 18 },
    { header: "Status", key: "status", width: 28 },
    { header: "Unit Kerja", key: "unitKerja", width: 35 },
    { header: "Alasan", key: "alasan", width: 40 },
  ];
  wsBaru.getRow(1).font = { bold: true };
  for (const p of hasil.orangBaru) {
    wsBaru.addRow({ ...p, alasan: cariAlasan(hasil.catatanTersimpan, "Baru", p.nip) });
  }

  const wsHilang = workbook.addWorksheet("Orang Hilang");
  wsHilang.columns = [
    { header: "NIP", key: "nip", width: 22 },
    { header: "Nama", key: "nama", width: 42 },
    { header: "Jenis Pegawai", key: "jenisPegawai", width: 18 },
    { header: "Status", key: "status", width: 28 },
    { header: "Unit Kerja", key: "unitKerja", width: 35 },
    { header: "Alasan", key: "alasan", width: 40 },
  ];
  wsHilang.getRow(1).font = { bold: true };
  for (const p of hasil.orangHilang) {
    wsHilang.addRow({ ...p, alasan: cariAlasan(hasil.catatanTersimpan, "Hilang", p.nip) });
  }

  const wsAnomali = workbook.addWorksheet("NIP Anomali");
  wsAnomali.columns = [
    { header: "Nama", key: "nama", width: 42 },
    { header: "NIP yang Terlibat", key: "nipTerlibat", width: 45 },
    { header: "Sumber", key: "sumber", width: 28 },
    { header: "Pola Placeholder SIMPEGA", key: "polaPlaceholder", width: 20 },
    { header: "Sudah Tercatat di Kamus", key: "sudahTercatat", width: 20 },
    { header: "Alasan", key: "alasan", width: 40 },
  ];
  wsAnomali.getRow(1).font = { bold: true };
  for (const a of hasil.nipAnomali) {
    const nipUtama = [...a.anggota].map((x) => x.nip).sort()[0];
    wsAnomali.addRow({
      nama: a.nama,
      nipTerlibat: a.anggota.map((x) => x.nip).join(" | "),
      sumber: a.sumber === "DalamBatch" ? "Duplikat dalam 1 batch" : `NIP berubah antar batch (${Math.round((a.skor ?? 0) * 100)}%)`,
      polaPlaceholder: a.polaPlaceholder ? "Ya" : "Tidak",
      sudahTercatat: a.sudahTercatat ? "Ya" : "Tidak",
      alasan: cariAlasan(hasil.catatanTersimpan, "Anomali", nipUtama),
    });
  }

  // Perubahan data pegawai yang ada di kedua bulan: satu sheet ringkasan + satu sheet per bidang yang punya perubahan.
  if (perubahan.length > 0) {
    const ringkasan = ringkasPerBidang(perubahan);
    const wsRingkas = workbook.addWorksheet("Ringkasan Perubahan");
    wsRingkas.columns = [
      { header: "Bidang", key: "bidang", width: 34 },
      { header: "Jumlah orang berubah", key: "jumlah", width: 22 },
      { header: "Perlu dicek (turun)", key: "mundur", width: 20 },
    ];
    wsRingkas.getRow(1).font = { bold: true };
    for (const bidang of BIDANG_PERUBAHAN) {
      if (ringkasan[bidang] === 0) continue;
      wsRingkas.addRow({ bidang, jumlah: ringkasan[bidang], mundur: perubahan.filter((p) => p.perubahan.some((x) => x.bidang === bidang && x.mundur)).length });
    }
    wsRingkas.addRow({ bidang: `Total orang berubah (${hasil.labelA} ke ${hasil.labelB})`, jumlah: perubahan.length, mundur: perubahan.filter((p) => p.perubahan.some((x) => x.mundur)).length }).font = { bold: true };

    for (const bidang of BIDANG_PERUBAHAN) {
      if (ringkasan[bidang] === 0) continue;
      const ws = workbook.addWorksheet(NAMA_SHEET_PERUBAHAN[bidang]);
      ws.columns = [
        { header: "NIP", key: "nip", width: 22 },
        { header: "Nama", key: "nama", width: 42 },
        { header: "Jenis Pegawai", key: "jenisPegawai", width: 18 },
        { header: "Unit Induk", key: "unitInduk", width: 36 },
        { header: "Unit Kerja", key: "unit", width: 36 },
        { header: "Perubahan", key: "jenis", width: 14 },
        { header: `Dari (${hasil.labelA})`, key: "dari", width: 44 },
        { header: `Ke (${hasil.labelB})`, key: "ke", width: 44 },
        { header: "Perlu dicek", key: "cek", width: 14 },
        { header: "Digantikan oleh (nama dan NIP)", key: "pengganti", width: 50 },
      ];
      ws.getRow(1).font = { bold: true };
      ws.getColumn(1).numFmt = "@";
      for (const p of perubahan) {
        for (const x of p.perubahan.filter((y) => y.bidang === bidang)) {
          ws.addRow({ nip: p.nip, nama: p.nama, jenisPegawai: p.jenisPegawai, unitInduk: p.unitInduk, unit: p.unit, jenis: x.jenis, dari: x.dari, ke: x.ke, cek: x.mundur ? "Ya (turun)" : "", pengganti: x.pengganti ?? "" });
        }
      }
      ws.views = [{ state: "frozen", ySplit: 1 }];
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 10 } };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
