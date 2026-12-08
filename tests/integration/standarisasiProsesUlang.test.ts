/**
 * Proses ulang Review (data SINTETIS di kds_test): baris Menunggu yang kini lolos klasifikasi (master/Kamus terbaru) masuk Nominatif; yang masih gagal tetap Menunggu;
 * baris identitas Akademisi Luar tidak disentuh; hitungan batch dan audit konsisten.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { classifyRow } from "@/lib/domain/classify";
import { loadKamusMap, loadMasterCache, loadNipTerdaftar } from "@/lib/domain/masterCache";
import type { RawNominatifRow } from "@/lib/excel/types";
import { simpanStandarisasi } from "@/lib/standarisasi/proses";
import { prosesUlangReview } from "@/lib/standarisasi/prosesUlang";

import { kosongkanDomain } from "../../scripts/migrasi/migrasi";
import { buatBerkasRaw, type Vocab } from "../support/rawSimpega";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();
const penggunaUji = { id: null, nama: "t" };

async function vocab(): Promise<Vocab> {
  const unit = await prisma.unitAsal.findMany({ include: { unitInduk: true }, orderBy: { kode: "asc" } });
  return {
    unit: unit.map((u) => ({ nama: u.nama, induk: u.unitInduk.nama })), dosen: (await prisma.jabatanFungsionalDosen.findMany()).map((x) => x.nama),
    tendik: (await prisma.jabatanFungsionalTendik.findMany()).map((x) => `${x.jabatanPokok} ${x.jenjang}`.trim()), umum: (await prisma.jabatanFungsiUmumPelaksana.findMany()).map((x) => x.nama),
    akl: (await prisma.kategoriAkademisiLuar.findMany()).map((x) => x.nama), status: await prisma.statusKepegawaian.findMany(),
    role: (await prisma.jabatanTambahanRole.findMany()).map((x) => x.namaRole), prodi: (await prisma.programStudi.findMany()).map((x) => x.nama),
  };
}

describe.skipIf(!ada)("prosesUlangReview (database)", () => {
  let batchId = 0;
  beforeAll(async () => {
    await kosongkanDomain(prisma);
    const { buffer } = await buatBerkasRaw({ vocab: await vocab(), bulan: 10, tahun: 2026, jumlah: 500, benih: 93 });
    batchId = (await simpanStandarisasi(prisma, new Uint8Array(buffer), "okt.xlsx", { bulan: 10, tahun: 2026 }, penggunaUji)).batchId;
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await prisma.$disconnect();
  });

  it("yang kini lolos masuk Nominatif, yang gagal tetap menunggu, identitas dilewati, hitungan batch konsisten", async () => {
    const [master, kamus, terdaftar] = await Promise.all([loadMasterCache(prisma), loadKamusMap(prisma), loadNipTerdaftar(prisma)]);
    const identitas = await prisma.barisBermasalah.findMany({ where: { uploadBatchId: batchId, status: "Menunggu", alasanUtama: "IdentitasEksternalPerluVerifikasi" } });
    const lolos = identitas.filter((r) => classifyRow(r.dataMentah as unknown as RawNominatifRow, master, kamus, terdaftar).ok);
    const gagal = identitas.filter((r) => !classifyRow(r.dataMentah as unknown as RawNominatifRow, master, kamus, terdaftar).ok);
    expect(lolos.length).toBeGreaterThanOrEqual(2);
    const [dikenali, tetap] = lolos; // pura-pura: dulu gagal karena Kamus belum ada, kini sudah lolos
    await prisma.barisBermasalah.update({ where: { id: dikenali.id }, data: { alasanUtama: "JabatanTambahanTidakDikenali" } });
    const gagalNyata = gagal[0];
    if (gagalNyata) await prisma.barisBermasalah.update({ where: { id: gagalNyata.id }, data: { alasanUtama: "JabatanKosong" } });

    const sebelum = await prisma.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
    const nominatifSebelum = await prisma.nominatifBulanan.count({ where: { bulan: 10, tahun: 2026 } });
    const nonIdentitas = await prisma.barisBermasalah.count({ where: { uploadBatchId: batchId, status: "Menunggu", alasanUtama: { not: "IdentitasEksternalPerluVerifikasi" } } });
    const h = await prosesUlangReview(prisma, batchId, penggunaUji);
    expect(h.diselesaikan).toBe(1);
    expect(h.masihMenunggu).toBe(nonIdentitas - 1); // berkas sintetis juga memuat baris non-identitas lain yang memang masih gagal
    expect(h.masihMenunggu).toBeGreaterThanOrEqual(gagalNyata ? 1 : 0);
    expect(h.dilewati).toBe(identitas.length - 1 - (gagalNyata ? 1 : 0));

    const status = async (id: string) => (await prisma.barisBermasalah.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(dikenali.id)).toBe("Terselesaikan");
    expect(await status(tetap.id)).toBe("Menunggu"); // baris identitas tidak disentuh
    expect(await prisma.nominatifBulanan.count({ where: { bulan: 10, tahun: 2026 } })).toBe(nominatifSebelum + 1);
    const sesudah = await prisma.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
    expect(sesudah.jumlahBerhasil).toBe(sebelum.jumlahBerhasil + 1);
    expect(await prisma.barisBermasalah.count({ where: { uploadBatchId: batchId, status: "Menunggu" } })).toBe(sesudah.jumlahPerluReview);
    expect(await prisma.auditLog.count({ where: { nilaiBaru: { contains: "proses ulang dengan master/Kamus terbaru" } } })).toBe(1);

    // diulang: tidak ada lagi yang berubah
    expect(await prosesUlangReview(prisma, batchId, penggunaUji)).toMatchObject({ diselesaikan: 0 });
  });
});
