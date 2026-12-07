/**
 * Konfirmasi identitas Akademisi Luar secara massal (data SINTETIS di kds_test): hanya nama yang jelas baru yang ikut; nama kembar dan nama mirip orang lama
 * tidak pernah diputuskan otomatis; kelayakan dihitung ulang di server; baris lolos masuk Nominatif, yang masih bermasalah tetap menunggu.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { classifyRow } from "@/lib/domain/classify";
import { JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciIdentitasEksternal } from "@/lib/domain/identitasEksternal";
import { loadKamusMap, loadMasterCache, loadNipTerdaftar } from "@/lib/domain/masterCache";
import type { RawNominatifRow } from "@/lib/excel/types";
import { AMBANG_MIRIP_MASSAL, cariKandidatBaruMassal, pilahIdentitasBaru, tandaiIdentitasBaruMassal } from "@/lib/standarisasi/massal";
import { simpanStandarisasi } from "@/lib/standarisasi/proses";

import { kosongkanDomain } from "../../scripts/migrasi/migrasi";
import { buatBerkasRaw, type Vocab } from "../support/rawSimpega";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();
const penggunaUji = { id: null, nama: "t" };

describe("pilahIdentitasBaru (murni)", () => {
  const b = (barisId: string, nip: string, nama: string) => ({ barisId, nip, nama });
  it("nama unik dan tidak mirip -> bisa; kembar -> manual; mirip orang lama -> manual; sudah ada di Kamus -> tidak ikut", () => {
    const riwayat = [{ nip: "111", nama: "Ichabod Thornfield" }];
    const kamus = new Map([[`${JENIS_FIELD_IDENTITAS_EKSTERNAL}::${kunciIdentitasEksternal("Sudah Dikonfirmasi")}`, "999"]]);
    const hasil = pilahIdentitasBaru(
      [b("a", "1", "Zebulon Quartz Ashworth"), b("b", "2", "Xavier Longfellow"), b("c", "3", "xavier  LONGFELLOW"), b("d", "4", "Ichabod Thornfeld"), b("e", "5", "Sudah Dikonfirmasi")],
      riwayat,
      kamus,
    );
    expect(hasil.bisa.map((x) => x.barisId)).toEqual(["a"]);
    expect(hasil.perluManual.map((x) => [x.barisId, x.alasan])).toEqual([["b", "NamaKembar"], ["c", "NamaKembar"], ["d", "MiripOrangLama"]]);
    expect(hasil.perluManual[2].keterangan).toContain("Ichabod Thornfield");
    expect(AMBANG_MIRIP_MASSAL).toBe(0.7);
  });
});

async function vocab(): Promise<Vocab> {
  const unit = await prisma.unitAsal.findMany({ include: { unitInduk: true }, orderBy: { kode: "asc" } });
  return {
    unit: unit.map((u) => ({ nama: u.nama, induk: u.unitInduk.nama })), dosen: (await prisma.jabatanFungsionalDosen.findMany()).map((x) => x.nama),
    tendik: (await prisma.jabatanFungsionalTendik.findMany()).map((x) => `${x.jabatanPokok} ${x.jenjang}`.trim()), umum: (await prisma.jabatanFungsiUmumPelaksana.findMany()).map((x) => x.nama),
    akl: (await prisma.kategoriAkademisiLuar.findMany()).map((x) => x.nama), status: await prisma.statusKepegawaian.findMany(),
    role: (await prisma.jabatanTambahanRole.findMany()).map((x) => x.namaRole), prodi: (await prisma.programStudi.findMany()).map((x) => x.nama),
  };
}

describe.skipIf(!ada)("tandaiIdentitasBaruMassal (database)", () => {
  let batchId = 0;

  // kosongkanDomain tidak menghapus Kamus Koreksi: entri identitas hasil uji sebelumnya harus dibuang agar uji bisa diulang
  const bersihkanKamus = () => prisma.kamusKoreksi.deleteMany({ where: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL } });

  beforeAll(async () => {
    await kosongkanDomain(prisma);
    await bersihkanKamus();
    const { buffer } = await buatBerkasRaw({ vocab: await vocab(), bulan: 10, tahun: 2026, jumlah: 500, benih: 93 });
    batchId = (await simpanStandarisasi(prisma, new Uint8Array(buffer), "okt.xlsx", { bulan: 10, tahun: 2026 }, penggunaUji)).batchId;
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await bersihkanKamus();
    await prisma.$disconnect();
  });

  const identitas = () => prisma.barisBermasalah.findMany({ where: { uploadBatchId: batchId, alasanUtama: "IdentitasEksternalPerluVerifikasi", status: "Menunggu" }, orderBy: { dibuatPada: "asc" } });

  it("alur lengkap: kelayakan, penyelesaian massal, Kamus, Nominatif, hitungan batch, dan baris yang tidak boleh ikut", async () => {
    const rows = await identitas();
    expect(rows.length).toBeGreaterThanOrEqual(6); // berkas sintetis memuat Akademisi Luar ber-NIP placeholder

    // pilih baris yang SETELAH identitasnya dikonfirmasi lolos klasifikasi (dua), satu yang tidak lolos (bila ada)
    const [master, kamus, terdaftar] = await Promise.all([loadMasterCache(prisma), loadKamusMap(prisma), loadNipTerdaftar(prisma)]);
    const lolos = (r: (typeof rows)[number]) => classifyRow(r.dataMentah as unknown as RawNominatifRow, master, kamus, terdaftar).ok;
    const rowsOk = rows.filter(lolos);
    const rowsGagal = rows.filter((r) => !lolos(r));
    expect(rowsOk.length).toBeGreaterThanOrEqual(2);
    const [okA, okB] = rowsOk;
    const [kembar1, kembar2, mirip] = rowsOk.slice(2).concat(rowsGagal).slice(0, 3);
    expect(mirip).toBeTruthy();

    // atur nama terkendali (hanya dataMentah.namaDenganGelar yang dipakai pencocokan)
    const ganti = (id: string, base: RawNominatifRow, nama: string) => prisma.barisBermasalah.update({ where: { id }, data: { dataMentah: { ...base, namaDenganGelar: nama, namaTanpaGelar: nama } as never } });
    const raw = (r: (typeof rows)[number]) => r.dataMentah as unknown as RawNominatifRow;
    await ganti(okA.id, raw(okA), "Zebulon Quartz Ashworth");
    await ganti(okB.id, raw(okB), "Marcellus Wynterbourne");
    await ganti(kembar1.id, raw(kembar1), "Xavier Longfellow");
    await ganti(kembar2.id, raw(kembar2), "Xavier Longfellow");
    await ganti(mirip.id, raw(mirip), "Ichabod Thornfeld");
    // riwayat Akademisi Luar bulan lalu: orang lama yang namanya mirip
    const templateAkl = await prisma.nominatifBulanan.findFirstOrThrow({ where: { jenisPegawaiKode: "AKL", uploadBatchId: batchId } });
    const salinan: Partial<typeof templateAkl> = { ...templateAkl };
    delete salinan.id;
    await prisma.pegawai.create({ data: { nip: "900000000000000099" } });
    await prisma.nominatifBulanan.create({ data: { ...(salinan as typeof templateAkl), pegawaiNip: "900000000000000099", bulan: 9, nama: "Ichabod Thornfield" } });

    const { bisa, perluManual } = await cariKandidatBaruMassal(prisma, batchId);
    const idBisa = new Set(bisa.map((b) => b.barisId));
    expect({ a: idBisa.has(okA.id), b: idBisa.has(okB.id), manual: perluManual.filter((p) => [okA.id, okB.id].includes(p.barisId)) }).toEqual({ a: true, b: true, manual: [] });
    expect([kembar1.id, kembar2.id, mirip.id].some((id) => idBisa.has(id))).toBe(false);
    expect(perluManual.filter((p) => [kembar1.id, kembar2.id].includes(p.barisId)).map((p) => p.alasan)).toEqual(["NamaKembar", "NamaKembar"]);
    expect(perluManual.find((p) => p.barisId === mirip.id)?.alasan).toBe("MiripOrangLama");

    const sebelum = await prisma.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
    const nominatifSebelum = await prisma.nominatifBulanan.count({ where: { bulan: 10, tahun: 2026 } });
    // id klien yang tidak layak (kembar, mirip) dan id asing ikut dikirim: dilewati, tidak diproses
    const h = await tandaiIdentitasBaruMassal(prisma, batchId, [okA.id, okB.id, kembar1.id, mirip.id, "bukan-id-baris"], penggunaUji);
    expect(h.diselesaikan).toBe(2);
    expect(h.dilewati).toBe(3);
    expect(h.perluLanjutan).toBe(0);

    // Kamus berisi nama -> NIP placeholder; hanya untuk yang diproses
    const k = (nama: string) => prisma.kamusKoreksi.findUnique({ where: { jenisField_kunciMentah: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciMentah: kunciIdentitasEksternal(nama) } } });
    expect((await k("Zebulon Quartz Ashworth"))?.nilaiResolusi).toBe(okA.nip);
    expect((await k("Marcellus Wynterbourne"))?.nilaiResolusi).toBe(okB.nip);
    expect(await k("Xavier Longfellow")).toBeNull();
    expect(await k("Ichabod Thornfeld")).toBeNull();

    // baris selesai dan masuk Nominatif bulan batch; yang dilewati tetap menunggu
    const status = async (id: string) => (await prisma.barisBermasalah.findUniqueOrThrow({ where: { id } })).status;
    expect([await status(okA.id), await status(okB.id)]).toEqual(["Terselesaikan", "Terselesaikan"]);
    expect([await status(kembar1.id), await status(mirip.id)]).toEqual(["Menunggu", "Menunggu"]);
    expect(await prisma.nominatifBulanan.count({ where: { bulan: 10, tahun: 2026 } })).toBe(nominatifSebelum + 2);
    expect(await prisma.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: okA.nip, bulan: 10, tahun: 2026 } } })).toMatchObject({ uploadBatchId: batchId, jenisPegawaiKode: "AKL" });

    // hitungan batch
    const sesudah = await prisma.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
    expect(sesudah.jumlahBerhasil).toBe(sebelum.jumlahBerhasil + 2);
    expect(sesudah.jumlahPerluReview).toBe(sebelum.jumlahPerluReview - 2);
    expect(await prisma.barisBermasalah.count({ where: { uploadBatchId: batchId, status: "Menunggu" } })).toBe(sesudah.jumlahPerluReview);

    // diulang pada baris yang sama: tidak ada yang diproses lagi
    expect(await tandaiIdentitasBaruMassal(prisma, batchId, [okA.id, okB.id], penggunaUji)).toEqual({ diselesaikan: 0, perluLanjutan: 0, dilewati: 2 });
    // jejak audit
    expect(await prisma.auditLog.count({ where: { namaTabel: "baris_bermasalah", nilaiBaru: { contains: "identitas baru, massal" } } })).toBe(2);
  });

  it("identitas ditetapkan tetapi baris masih punya masalah lain: Kamus tercatat, baris tetap menunggu dengan alasan baru (bukan identitas lagi)", async () => {
    const [master, kamus, terdaftar] = await Promise.all([loadMasterCache(prisma), loadKamusMap(prisma), loadNipTerdaftar(prisma)]);
    const sisa = await identitas();
    const gagal = sisa.find((r) => !classifyRow(r.dataMentah as unknown as RawNominatifRow, master, kamus, terdaftar).ok);
    if (!gagal) return; // berkas sintetis tanpa baris seperti itu: tidak ada yang diuji
    const nama = `Penguji Unik ${gagal.id.slice(-6)} Quillfeather`.replace(/\d/g, "x");
    await prisma.barisBermasalah.update({ where: { id: gagal.id }, data: { dataMentah: { ...(gagal.dataMentah as object), namaDenganGelar: nama, namaTanpaGelar: nama } as never } });
    const h = await tandaiIdentitasBaruMassal(prisma, batchId, [gagal.id], penggunaUji);
    expect(h).toMatchObject({ diselesaikan: 0, perluLanjutan: 1 });
    const baris = await prisma.barisBermasalah.findUniqueOrThrow({ where: { id: gagal.id } });
    expect(baris.status).toBe("Menunggu");
    expect(baris.alasanUtama).not.toBe("IdentitasEksternalPerluVerifikasi");
    expect((await prisma.kamusKoreksi.findUnique({ where: { jenisField_kunciMentah: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciMentah: kunciIdentitasEksternal(nama) } } }))?.nilaiResolusi).toBe(gagal.nip);
  });
});
