/**
 * Daftar "Perlu perhatian" di beranda Ringkasan: hal yang menunggu tindakan admin. Aturan murni (susunPerhatian) dipisah dari pengambilan data supaya mudah diuji.
 * Tambahan Terpadu. Hanya membaca.
 */
import type { PrismaClient } from "@prisma/client";

import { bulanTahunSekarang, namaBulan } from "./periode";

export type Perhatian = { tingkat: "penting" | "info"; teks: string; href: string; aksi: string };
type BulanTahun = { bulan: number; tahun: number };
export type MasukanPerhatian = {
  sekarang: BulanTahun;
  nominatifTerakhir: BulanTahun | null;
  rekapTerakhir: BulanTahun | null;
  /** baris Review Standarisasi yang masih menunggu, dan batch terbaru yang memilikinya */
  review: { jumlah: number; jumlahBatch: number; batchId: number; periode: BulanTahun } | null;
};

const indeks = (x: BulanTahun) => x.tahun * 12 + x.bulan - 1;
const dariIndeks = (i: number): BulanTahun => ({ tahun: Math.floor(i / 12), bulan: (i % 12) + 1 });
const label = (x: BulanTahun) => `${namaBulan(x.bulan)} ${x.tahun}`;
const angka = (n: number) => n.toLocaleString("id-ID");

export function susunPerhatian(m: MasukanPerhatian): Perhatian[] {
  const hasil: Perhatian[] = [];

  if (m.review && m.review.jumlah > 0) {
    hasil.push({
      tingkat: "penting",
      teks: `${angka(m.review.jumlah)} baris Review Standarisasi menunggu${m.review.jumlahBatch > 1 ? ` (${m.review.jumlahBatch} batch)` : ` (${label(m.review.periode)})`}`,
      href: `/standarisasi/${m.review.batchId}/review`,
      aksi: "Buka Review",
    });
  }

  // Absensi baru ada setelah bulannya lewat: yang dinanti adalah bulan SETELAH Absensi terakhir, selama masih sebelum bulan Nominatif terbaru
  if (m.nominatifTerakhir) {
    const batas = indeks(m.nominatifTerakhir) - 1; // bulan terakhir yang seharusnya sudah punya Absensi
    if (!m.rekapTerakhir) {
      hasil.push({ tingkat: "penting", teks: "Belum ada Absensi yang diunggah", href: "/rekap-kehadiran/upload", aksi: "Upload Absensi" });
    } else if (indeks(m.rekapTerakhir) < batas) {
      const berikut = dariIndeks(indeks(m.rekapTerakhir) + 1);
      const kurang = batas - indeks(m.rekapTerakhir);
      hasil.push({
        tingkat: kurang >= 2 ? "penting" : "info",
        teks: `Absensi ${label(berikut)}${kurang > 1 ? ` dan ${kurang - 1} bulan sesudahnya` : ""} belum diunggah`,
        href: "/rekap-kehadiran/upload",
        aksi: "Upload Absensi",
      });
    }
  }

  const idxSekarang = indeks(m.sekarang);
  if (!m.nominatifTerakhir) {
    hasil.push({ tingkat: "penting", teks: "Belum ada Nominatif yang diunggah", href: "/standarisasi", aksi: "Standarisasi" });
  } else if (indeks(m.nominatifTerakhir) < idxSekarang) {
    hasil.push({ tingkat: "info", teks: `Nominatif ${label(m.sekarang)} belum diunggah (terakhir ${label(m.nominatifTerakhir)})`, href: "/standarisasi", aksi: "Standarisasi" });
  }

  return hasil.sort((a, b) => (a.tingkat === b.tingkat ? 0 : a.tingkat === "penting" ? -1 : 1));
}

type Db = Pick<PrismaClient, "nominatifBulanan" | "rekapKehadiranBulanan" | "uploadBatch">;

export async function ambilPerhatian(db: Db, sekarang: Date = new Date()): Promise<Perhatian[]> {
  const urut = [{ tahun: "desc" as const }, { bulan: "desc" as const }];
  const [nom, rek, batch] = await Promise.all([
    db.nominatifBulanan.findFirst({ orderBy: urut, select: { bulan: true, tahun: true } }),
    db.rekapKehadiranBulanan.findFirst({ orderBy: urut, select: { bulan: true, tahun: true } }),
    db.uploadBatch.findMany({ where: { status: "MenungguReview", jumlahPerluReview: { gt: 0 } }, orderBy: [{ tahun: "desc" }, { bulan: "desc" }, { id: "desc" }], select: { id: true, bulan: true, tahun: true, jumlahPerluReview: true } }),
  ]);
  const [bulan, tahun] = bulanTahunSekarang(sekarang);
  const adaPeriode = batch.filter((b) => b.bulan !== null && b.tahun !== null);
  return susunPerhatian({
    sekarang: { bulan, tahun },
    nominatifTerakhir: nom,
    rekapTerakhir: rek,
    review: batch.length
      ? { jumlah: batch.reduce((n, b) => n + b.jumlahPerluReview, 0), jumlahBatch: batch.length, batchId: batch[0].id, periode: { bulan: adaPeriode[0]?.bulan ?? bulan, tahun: adaPeriode[0]?.tahun ?? tahun } }
      : null,
  });
}
