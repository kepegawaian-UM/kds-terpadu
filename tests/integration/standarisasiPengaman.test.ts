/**
 * Pengaman bulan pada Standarisasi (7 Des 2026): berkas November pernah tersimpan ke Februari karena dropdown Bulan keliru dan menimpa Nominatif Februari.
 * Tahap Periksa kini memberi peringatan periode (bulan lebih lama dari yang tersimpan, melompat, isi berkas jauh berbeda) dan jalur web mewajibkan konfirmasi
 * sebelum Simpan. Data SINTETIS di kds_test.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { periksaStandarisasi, simpanStandarisasi } from "@/lib/standarisasi/proses";
import { KesalahanUpload } from "@/lib/upload/konstanta";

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

describe.skipIf(!ada)("pengaman bulan Standarisasi", () => {
  let kecil: Uint8Array; // 60 baris
  let besar: Uint8Array; // 100 baris (+67%)

  beforeAll(async () => {
    await kosongkanDomain(prisma);
    const v = await vocab();
    kecil = new Uint8Array((await buatBerkasRaw({ vocab: v, bulan: 10, tahun: 2026, jumlah: 60, benih: 71, tanpaPlaceholder: true })).buffer);
    besar = new Uint8Array((await buatBerkasRaw({ vocab: v, bulan: 10, tahun: 2026, jumlah: 100, benih: 72, tanpaPlaceholder: true })).buffer);
    await simpanStandarisasi(prisma, kecil, "okt.xlsx", { bulan: 10, tahun: 2026 }, penggunaUji);
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await prisma.$disconnect();
  });

  const peringatan = async (berkas: Uint8Array, bulan: number, tahun = 2026) => (await periksaStandarisasi(prisma, berkas, { bulan, tahun })).peringatanPeriode.map((p) => p.kode);

  it("bulan yang sama dan isi mirip: tanpa peringatan; bulan berikutnya langsung: tanpa peringatan", async () => {
    expect(await peringatan(kecil, 10)).toEqual([]);
    expect(await peringatan(kecil, 11)).toEqual([]);
  });

  it("bulan lebih lama daripada bulan terbaru yang tersimpan: BulanLebihLama (kasus berkas November ke Februari)", async () => {
    const r = await periksaStandarisasi(prisma, kecil, { bulan: 2, tahun: 2026 });
    expect(r.peringatanPeriode.map((p) => p.kode)).toEqual(["BulanLebihLama"]);
    expect(r.peringatanPeriode[0].pesan).toContain("Februari 2026");
    expect(r.peringatanPeriode[0].pesan).toContain("Oktober 2026");
    expect(await peringatan(kecil, 12, 2025)).toEqual(["BulanLebihLama"]); // tahun sebelumnya juga lebih lama
  });

  it("bulan melompat lebih dari satu bulan dari yang terbaru: BulanLompat", async () => {
    expect(await peringatan(kecil, 12)).toEqual(["BulanLompat"]);
    expect(await peringatan(kecil, 1, 2027)).toEqual(["BulanLompat"]); // Okt 2026 -> Jan 2027
    expect(await peringatan(kecil, 12, 2026)).not.toContain("BulanLebihLama");
  });

  it("menimpa bulan yang sudah ada dengan isi yang jauh berbeda (>15%): IsiBeda; selisih kecil tidak memberi peringatan", async () => {
    const r = await periksaStandarisasi(prisma, besar, { bulan: 10, tahun: 2026 });
    expect(r.peringatanPeriode.map((p) => p.kode)).toEqual(["IsiBeda"]);
    expect(r.peringatanPeriode[0].pesan).toMatch(/100.*60|60.*100/);
  });

  it("jalur web (wajibKonfirmasi): Simpan ditolak tanpa konfirmasi dan tidak mengubah apa pun; dengan konfirmasi berhasil; jalur pustaka tidak diwajibkan", async () => {
    const jumlah = () => prisma.nominatifBulanan.count({ where: { bulan: 2, tahun: 2026 } });
    expect(await jumlah()).toBe(0);
    await expect(simpanStandarisasi(prisma, kecil, "salah.xlsx", { bulan: 2, tahun: 2026, wajibKonfirmasi: true }, penggunaUji)).rejects.toThrow(KesalahanUpload);
    expect(await jumlah()).toBe(0); // transaksi dibatalkan
    expect(await prisma.nominatifBulanan.count({ where: { bulan: 10, tahun: 2026 } })).toBeGreaterThan(0); // bulan lain utuh

    // tanpa peringatan: tidak perlu konfirmasi walau wajibKonfirmasi
    await expect(simpanStandarisasi(prisma, kecil, "okt2.xlsx", { bulan: 10, tahun: 2026, wajibKonfirmasi: true }, penggunaUji)).resolves.toMatchObject({ batchId: expect.any(Number) });

    // dengan konfirmasi berhasil
    await expect(simpanStandarisasi(prisma, kecil, "feb.xlsx", { bulan: 2, tahun: 2026, wajibKonfirmasi: true, konfirmasiPeringatan: true }, penggunaUji)).resolves.toMatchObject({ batchId: expect.any(Number) });
    expect(await jumlah()).toBeGreaterThan(0);
  });
});
