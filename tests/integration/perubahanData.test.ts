/**
 * Perubahan data pegawai antar dua batch (data SINTETIS di kds_test): dua bulan dari berkas yang sama persis tidak punya perubahan; lalu baris bulan kedua
 * diubah langsung di database (golongan, pendidikan, jabatan fungsional, unit, jabatan tambahan baru/berakhir/berganti) dan pemuat harus melaporkannya.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { hitungPerubahanData, muatSnapshotLengkap } from "@/lib/standarisasi/perubahanData";
import { simpanStandarisasi } from "@/lib/standarisasi/proses";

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

describe.skipIf(!ada)("perubahan data antar dua batch", () => {
  let a = 0;
  let b = 0;

  beforeAll(async () => {
    await kosongkanDomain(prisma);
    const { buffer } = await buatBerkasRaw({ vocab: await vocab(), bulan: 9, tahun: 2026, jumlah: 60, benih: 52, tanpaPlaceholder: true });
    a = (await simpanStandarisasi(prisma, buffer, "sep.xlsx", { bulan: 9, tahun: 2026 }, penggunaUji)).batchId;
    b = (await simpanStandarisasi(prisma, buffer, "okt.xlsx", { bulan: 10, tahun: 2026 }, penggunaUji)).batchId;
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await prisma.$disconnect();
  });

  it("dua bulan dari berkas yang sama tidak punya perubahan data, dan pemuat memberi nama (bukan kode) untuk tampilan", async () => {
    expect(await hitungPerubahanData(prisma, a, b)).toEqual([]);
    const s = await muatSnapshotLengkap(prisma, b);
    expect(s.length).toBeGreaterThan(10);
    expect(s[0]).toMatchObject({ nip: expect.stringMatching(/^\d+$/), unit: expect.any(String), unitInduk: expect.any(String), tmt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(s.some((x) => x.jfDosen !== null && x.jfDosenUrutan !== null)).toBe(true);
  });

  it("melaporkan golongan naik/turun, pendidikan, jabatan fungsional, unit, dan jabatan tambahan Baru/Berakhir/Berganti", async () => {
    const barisB = (await prisma.nominatifBulanan.findMany({ where: { uploadBatchId: b, jenisPegawaiKode: "DSN" }, orderBy: { id: "asc" }, take: 8 }));
    expect(barisB.length).toBe(8);
    const [r1, r2, r3, r4, r5, r6] = barisB;
    const nipA = (nip: string) => prisma.nominatifBulanan.findFirstOrThrow({ where: { pegawaiNip: nip, uploadBatchId: a } });

    // golongan naik dan turun (III/b -> IV/a, lalu III/b -> III/a), pendidikan S3 -> S2 (turun), unit pindah
    const unitLain = await prisma.unitAsal.findFirstOrThrow({ where: { kode: { not: r4.unitAsalKode } } });
    await prisma.nominatifBulanan.update({ where: { id: r1.id }, data: { golonganKode: "IV/a" } });
    await prisma.nominatifBulanan.update({ where: { id: (await nipA(r1.pegawaiNip)).id }, data: { golonganKode: "III/b" } });
    await prisma.nominatifBulanan.update({ where: { id: r2.id }, data: { golonganKode: "III/a", pendidikanTerakhir: "S2" } });
    await prisma.nominatifBulanan.update({ where: { id: (await nipA(r2.pegawaiNip)).id }, data: { golonganKode: "III/b", pendidikanTerakhir: "S3" } });
    await prisma.nominatifBulanan.update({ where: { id: r4.id }, data: { unitAsalKode: unitLain.kode } });

    // jabatan tambahan: r3 Berakhir (ada di A, dihapus di B), r5 Berganti (Definitif -> Plt), r6 Baru (hanya di B)
    const slot = (id: number, status: string) =>
      prisma.nominatifBulananJabatanTambahan.create({ data: { nominatifBulananId: id, jabatanTambahanRoleKode: "JBT-50", programStudiKode: "PRD-014", statusPengangkatan: status } });
    await prisma.nominatifBulananJabatanTambahan.deleteMany({ where: { nominatifBulananId: { in: [r3.id, r5.id, r6.id] } } });
    await prisma.nominatifBulananJabatanTambahan.deleteMany({ where: { nominatifBulananId: { in: await Promise.all([r3, r5, r6].map(async (r) => (await nipA(r.pegawaiNip)).id)) } } });
    await slot((await nipA(r3.pegawaiNip)).id, "Definitif");
    await slot((await nipA(r5.pegawaiNip)).id, "Definitif");
    await slot(r5.id, "Plt");
    await slot(r6.id, "Definitif");

    const hasil = await hitungPerubahanData(prisma, a, b);
    const per = (nip: string) => hasil.find((p) => p.nip === nip)?.perubahan ?? [];

    expect(per(r1.pegawaiNip)).toEqual([{ bidang: "Golongan/pangkat", jenis: "Naik", dari: "III/b", ke: "IV/a", mundur: false }]);
    expect(per(r2.pegawaiNip)).toEqual([
      { bidang: "Golongan/pangkat", jenis: "Turun", dari: "III/b", ke: "III/a", mundur: true },
      { bidang: "Pendidikan terakhir", jenis: "Turun", dari: "S3", ke: "S2", mundur: true },
    ]);
    expect(per(r4.pegawaiNip)).toMatchObject([{ bidang: "Unit kerja", jenis: "Berubah", ke: unitLain.nama }]);
    expect(per(r3.pegawaiNip)).toMatchObject([{ bidang: "Jabatan tambahan", jenis: "Berakhir", ke: "-" }]);
    expect(per(r5.pegawaiNip)).toMatchObject([{ bidang: "Jabatan tambahan", jenis: "Berganti", ke: expect.stringContaining("[Plt]") }]);
    expect(per(r6.pegawaiNip)).toMatchObject([{ bidang: "Jabatan tambahan", jenis: "Baru", dari: "-" }]);
    // pegawai lain tidak ikut tercantum
    expect(hasil.map((p) => p.nip).sort()).toEqual([r1, r2, r3, r4, r5, r6].map((r) => r.pegawaiNip).sort());
    // dibandingkan ke arah sebaliknya: naik menjadi turun
    const balik = await hitungPerubahanData(prisma, b, a);
    expect(balik.find((p) => p.nip === r1.pegawaiNip)?.perubahan).toEqual([{ bidang: "Golongan/pangkat", jenis: "Turun", dari: "IV/a", ke: "III/b", mundur: true }]);
  });
});
