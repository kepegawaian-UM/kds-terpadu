/**
 * NIP kembar yang melibatkan Kamus identitas (data SINTETIS di kds_test): dua baris placeholder dengan nama berbeda yang Kamus-nya menunjuk NIP yang sama tidak
 * lagi menolak seluruh berkas; kedua baris masuk Review dan sisa berkas tetap diproses.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { isNipPlaceholderTidakStabil, JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciIdentitasEksternal } from "@/lib/domain/identitasEksternal";
import { klasifikasiBerkas } from "@/lib/standarisasi/proses";

import { kosongkanDomain } from "../../scripts/migrasi/migrasi";
import { buatBerkasRaw, type Vocab } from "../support/rawSimpega";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();

async function vocab(): Promise<Vocab> {
  const unit = await prisma.unitAsal.findMany({ include: { unitInduk: true }, orderBy: { kode: "asc" } });
  return {
    unit: unit.map((u) => ({ nama: u.nama, induk: u.unitInduk.nama })), dosen: (await prisma.jabatanFungsionalDosen.findMany()).map((x) => x.nama),
    tendik: (await prisma.jabatanFungsionalTendik.findMany()).map((x) => `${x.jabatanPokok} ${x.jenjang}`.trim()), umum: (await prisma.jabatanFungsiUmumPelaksana.findMany()).map((x) => x.nama),
    akl: (await prisma.kategoriAkademisiLuar.findMany()).map((x) => x.nama), status: await prisma.statusKepegawaian.findMany(),
    role: (await prisma.jabatanTambahanRole.findMany()).map((x) => x.namaRole), prodi: (await prisma.programStudi.findMany()).map((x) => x.nama),
  };
}

describe.skipIf(!ada)("klasifikasiBerkas: NIP kembar akibat Kamus", () => {
  const bersihkanKamus = () => prisma.kamusKoreksi.deleteMany({ where: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL } });
  beforeAll(async () => {
    await kosongkanDomain(prisma);
    await bersihkanKamus();
    if ((await prisma.user.count()) === 0) await prisma.user.create({ data: { email: `t${Date.now()}@uji.test`, passwordHash: "x", nama: "Admin" } });
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await bersihkanKamus();
    await prisma.$disconnect();
  });

  it("dua nama placeholder dipetakan ke satu NIP: keduanya ke Review, berkas tidak ditolak, baris lain tetap masuk", async () => {
    const { buffer } = await buatBerkasRaw({ vocab: await vocab(), bulan: 10, tahun: 2026, jumlah: 400, benih: 71 });
    const polos = await klasifikasiBerkas(prisma, new Uint8Array(buffer), 10, 2026);
    const placeholder = polos.bermasalah.filter((b) => b.alasanUtama === "IdentitasEksternalPerluVerifikasi");
    expect(placeholder.length).toBeGreaterThanOrEqual(2);
    const nama = (b: (typeof placeholder)[number]) => {
      const m = b.dataMentah as { namaDenganGelar?: string; namaTanpaGelar?: string };
      return m.namaDenganGelar || m.namaTanpaGelar || "";
    };
    const [a, b] = placeholder;
    expect(isNipPlaceholderTidakStabil(a.nip, 10, 2026)).toBe(true);
    const admin = await prisma.user.findFirstOrThrow();
    for (const x of [a, b]) {
      await prisma.kamusKoreksi.create({ data: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciMentah: kunciIdentitasEksternal(nama(x)), nilaiResolusi: "900000000000000123", dibuatOlehId: admin.id } });
    }

    const hasil = await klasifikasiBerkas(prisma, new Uint8Array(buffer), 10, 2026);
    expect(hasil.nominatif.some((n) => n.pegawaiNip === "900000000000000123")).toBe(false);
    const alasan = hasil.bermasalah.filter((x) => x.detailAlasan.includes("900000000000000123"));
    // nama sintetis bisa berulang di berkas: semua baris dengan dua nama itu ikut ke Review
    const kunci = new Set([a, b].map((x) => kunciIdentitasEksternal(nama(x))));
    const diharapkan = placeholder.filter((x) => kunci.has(kunciIdentitasEksternal(nama(x)))).length;
    expect(diharapkan).toBeGreaterThanOrEqual(2);
    // yang gagal klasifikasi tetap di Review dengan alasan aslinya; yang lolos lalu kembar NIP dipindahkan ke Review
    expect(alasan.length).toBeGreaterThanOrEqual(2);
    expect(alasan.length).toBeLessThanOrEqual(diharapkan);
    expect(alasan.every((x) => x.alasanUtama === "IdentitasEksternalPerluVerifikasi")).toBe(true);
    // baris jabatan tambahan masih menunjuk indeks Nominatif yang valid
    expect(hasil.jabatan.every((j) => j.indeksNominatif >= 0 && j.indeksNominatif < hasil.nominatif.length)).toBe(true);
    expect(hasil.nominatif.length + hasil.bermasalah.length).toBe(polos.nominatif.length + polos.bermasalah.length);
  });
});
