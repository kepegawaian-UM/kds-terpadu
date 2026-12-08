/**
 * "Proses ulang Review": baris batch yang masih Menunggu diklasifikasi lagi dengan master dan Kamus TERBARU. Dipakai setelah master/Kamus diperbarui (mis. role atau prodi baru
 * ditambahkan, atau Kamus diisi dari keputusan bulan lalu) supaya baris yang kini bisa dikenali langsung masuk Nominatif tanpa diselesaikan satu per satu. Baris yang masih gagal
 * tetap Menunggu (alasannya diperbarui). Baris identitas Akademisi Luar tidak diproses di sini (butuh keputusan orang). Satu transaksi.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

import { classifyRow, pilihAlasanUtama } from "@/lib/domain/classify";
import { loadKamusMap, loadMasterCache, loadNipTerdaftar } from "@/lib/domain/masterCache";
import type { RawNominatifRow } from "@/lib/excel/types";

export type HasilProsesUlang = { diselesaikan: number; masihMenunggu: number; dilewati: number };

export async function prosesUlangReview(prisma: PrismaClient, batchId: number, pengguna: { id: string | null; nama: string }): Promise<HasilProsesUlang> {
  const batch = await prisma.uploadBatch.findFirst({ where: { id: batchId, jenis: "standarisasi_nominatif" }, select: { id: true, bulan: true, tahun: true } });
  if (!batch || batch.bulan === null || batch.tahun === null) throw new Error("Batch tidak ditemukan.");
  const { bulan, tahun } = { bulan: batch.bulan, tahun: batch.tahun };
  const semua = await prisma.barisBermasalah.findMany({ where: { uploadBatchId: batchId, status: "Menunggu" }, orderBy: { dibuatPada: "asc" } });
  const rows = semua.filter((r) => r.alasanUtama !== "IdentitasEksternalPerluVerifikasi");
  const dilewati = semua.length - rows.length;
  if (rows.length === 0) return { diselesaikan: 0, masihMenunggu: 0, dilewati };

  const [master, kamus, nipTerdaftar] = await Promise.all([loadMasterCache(prisma), loadKamusMap(prisma), loadNipTerdaftar(prisma)]);
  const ada = pengguna.id ? await prisma.user.findUnique({ where: { id: pengguna.id }, select: { id: true } }) : null;
  const olehId = ada?.id ?? null;

  return prisma.$transaction(
    async (tx) => {
      let diselesaikan = 0;
      let masihMenunggu = 0;
      const sekarang = new Date();
      for (const r of rows) {
        const hasil = classifyRow(r.dataMentah as unknown as RawNominatifRow, master, kamus, nipTerdaftar);
        if (!hasil.ok) {
          masihMenunggu++;
          await tx.barisBermasalah.update({ where: { id: r.id }, data: { alasanUtama: pilihAlasanUtama(hasil.issues), detailAlasan: hasil.issues.map((i) => i.detail).join(" | ") } });
          continue;
        }
        const { jabatanTambahan, ...data } = hasil.data;
        await tx.pegawai.upsert({ where: { nip: r.nip }, create: { nip: r.nip }, update: {} });
        const nominatif = await tx.nominatifBulanan.upsert({
          where: { pegawaiNip_bulan_tahun: { pegawaiNip: r.nip, bulan, tahun } },
          create: { pegawaiNip: r.nip, bulan, tahun, uploadBatchId: batchId, ...data },
          update: { uploadBatchId: batchId, ...data },
        });
        await tx.nominatifBulananJabatanTambahan.deleteMany({ where: { nominatifBulananId: nominatif.id } });
        if (jabatanTambahan.length > 0) await tx.nominatifBulananJabatanTambahan.createMany({ data: jabatanTambahan.map((slot) => ({ nominatifBulananId: nominatif.id, ...slot })) });
        await tx.barisBermasalah.update({
          where: { id: r.id },
          data: { status: "Terselesaikan", resolvedFields: hasil.data as unknown as Prisma.InputJsonValue, diselesaikanOlehId: olehId, diselesaikanPada: sekarang },
        });
        await tx.auditLog.create({
          data: { namaTabel: "baris_bermasalah", idRecord: r.id, fieldDiubah: "status", nilaiLama: "Menunggu", nilaiBaru: "Terselesaikan (proses ulang dengan master/Kamus terbaru)", diubahOleh: pengguna.nama, diubahPada: sekarang, aksi: "UPDATE" },
        });
        diselesaikan++;
      }
      const batchSekarang = await tx.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
      const sisaMenunggu = await tx.barisBermasalah.count({ where: { uploadBatchId: batchId, status: "Menunggu" } });
      await tx.uploadBatch.update({
        where: { id: batchId },
        data: { jumlahBerhasil: batchSekarang.jumlahBerhasil + diselesaikan, jumlahPerluReview: sisaMenunggu, status: sisaMenunggu === 0 ? "Selesai" : "MenungguReview" },
      });
      return { diselesaikan, masihMenunggu, dilewati };
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}
