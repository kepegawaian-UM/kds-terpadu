/**
 * Konfirmasi identitas Akademisi Luar UM secara MASSAL (tambahan Terpadu, tidak ada di KDS1): Akademisi Luar ber-NIP placeholder SIMPEGA wajib dikonfirmasi
 * satu per satu (orang baru atau orang lama ber-NIP baru). Untuk nama yang jelas-jelas belum pernah ada (tidak mirip siapa pun di riwayat Akademisi Luar,
 * tidak kembar di batch yang sama), satu aksi menetapkannya sebagai pegawai baru: nama -> NIP placeholder dicatat di Kamus (seperti tombol "Ini benar
 * pegawai baru"), lalu barisnya diklasifikasi ulang dan, bila lolos, langsung masuk snapshot Nominatif bulan batch itu. Baris yang masih punya masalah
 * lain tetap menunggu (alasannya diperbarui) dan diselesaikan lewat formulir biasa. Nama yang mirip orang lama TIDAK pernah diputuskan otomatis.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

import { classifyRow } from "@/lib/domain/classify";
import { cariKandidatIdentitasMirip, JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciIdentitasEksternal } from "@/lib/domain/identitasEksternal";
import { loadKamusMap, loadMasterCache, loadNipTerdaftar } from "@/lib/domain/masterCache";
import { pilihAlasanUtama } from "@/lib/domain/classify";
import type { RawNominatifRow } from "@/lib/excel/types";

/** Kemiripan nama (Dice) di atas ini dengan orang lama dianggap "mungkin orang yang sama": tidak ikut aksi massal. */
export const AMBANG_MIRIP_MASSAL = 0.7;

export type BarisIdentitas = { barisId: string; nip: string; nama: string };
export type PerluManual = BarisIdentitas & { alasan: "MiripOrangLama" | "NamaKembar"; keterangan: string };

const namaDari = (raw: RawNominatifRow) => raw.namaDenganGelar || raw.namaTanpaGelar || "";

/** Logika murni: pilah baris identitas menjadi yang aman ditetapkan sebagai orang baru dan yang perlu diputuskan satu per satu. */
export function pilahIdentitasBaru(
  baris: BarisIdentitas[],
  riwayatAkl: { nip: string; nama: string }[],
  kamus: Map<string, string>,
): { bisa: BarisIdentitas[]; perluManual: PerluManual[] } {
  const hitungKunci = new Map<string, number>();
  for (const b of baris) hitungKunci.set(kunciIdentitasEksternal(b.nama), (hitungKunci.get(kunciIdentitasEksternal(b.nama)) ?? 0) + 1);
  const bisa: BarisIdentitas[] = [];
  const perluManual: PerluManual[] = [];
  for (const b of baris) {
    const kunci = kunciIdentitasEksternal(b.nama);
    if (kamus.has(`${JENIS_FIELD_IDENTITAS_EKSTERNAL}::${kunci}`)) continue; // sudah dikonfirmasi: lanjut lewat formulir biasa, bukan aksi massal
    if ((hitungKunci.get(kunci) ?? 0) > 1) {
      perluManual.push({ ...b, alasan: "NamaKembar", keterangan: "Nama yang sama muncul lebih dari sekali di batch ini dengan NIP placeholder berbeda." });
      continue;
    }
    const mirip = cariKandidatIdentitasMirip(b.nama, riwayatAkl, 1).find((k) => k.skor >= AMBANG_MIRIP_MASSAL);
    if (mirip) {
      perluManual.push({ ...b, alasan: "MiripOrangLama", keterangan: `Mirip ${mirip.skor >= 0.995 ? "persis" : `${Math.round(mirip.skor * 100)}%`} dengan "${mirip.nama}" (NIP ${mirip.nip}) di riwayat Akademisi Luar.` });
      continue;
    }
    bisa.push(b);
  }
  return { bisa, perluManual };
}

async function barisIdentitasMenunggu(prisma: PrismaClient, batchId: number, hanyaId?: string[]) {
  const rows = await prisma.barisBermasalah.findMany({
    where: { uploadBatchId: batchId, status: "Menunggu", alasanUtama: "IdentitasEksternalPerluVerifikasi", ...(hanyaId ? { id: { in: hanyaId } } : {}) },
    orderBy: { dibuatPada: "asc" },
  });
  return rows.map((r) => ({ barisId: r.id, nip: r.nip, nama: namaDari(r.dataMentah as unknown as RawNominatifRow), raw: r.dataMentah as unknown as RawNominatifRow }));
}

/** Untuk halaman Review: baris identitas yang aman diselesaikan massal dan yang perlu manual (semua yang masih Menunggu di batch itu). */
export async function cariKandidatBaruMassal(prisma: PrismaClient, batchId: number): Promise<{ bisa: BarisIdentitas[]; perluManual: PerluManual[] }> {
  const rows = await barisIdentitasMenunggu(prisma, batchId);
  const [riwayat, kamus] = await Promise.all([
    prisma.nominatifBulanan.findMany({ where: { jenisPegawaiKode: "AKL" }, distinct: ["pegawaiNip"], select: { pegawaiNip: true, nama: true } }),
    loadKamusMap(prisma),
  ]);
  return pilahIdentitasBaru(rows.map(({ barisId, nip, nama }) => ({ barisId, nip, nama })), riwayat.map((r) => ({ nip: r.pegawaiNip, nama: r.nama })), kamus);
}

export type HasilBaruMassal = {
  /** baris yang lolos klasifikasi dan masuk snapshot Nominatif */
  diselesaikan: number;
  /** identitas ditetapkan, tetapi masih ada masalah lain: tetap menunggu (alasan diperbarui) */
  perluLanjutan: number;
  /** tidak diproses (bukan baris identitas yang menunggu di batch ini, nama kembar, atau mirip orang lama) */
  dilewati: number;
};

/**
 * Tetapkan baris terpilih sebagai pegawai baru. Kelayakan dihitung ulang di server (id dari klien tidak dipercaya). Satu transaksi: semua atau tidak sama sekali.
 */
export async function tandaiIdentitasBaruMassal(
  prisma: PrismaClient,
  batchId: number,
  barisIds: string[],
  pengguna: { id: string | null; nama: string },
): Promise<HasilBaruMassal> {
  const batch = await prisma.uploadBatch.findFirst({ where: { id: batchId, jenis: "standarisasi_nominatif" }, select: { id: true, bulan: true, tahun: true } });
  if (!batch || batch.bulan === null || batch.tahun === null) throw new Error("Batch tidak ditemukan.");
  const unik = [...new Set(barisIds)];
  const { bisa } = await cariKandidatBaruMassal(prisma, batchId);
  const layak = new Set(bisa.map((b) => b.barisId));
  const target = unik.filter((id) => layak.has(id));
  const dilewati = unik.length - target.length;
  if (target.length === 0) return { diselesaikan: 0, perluLanjutan: 0, dilewati };

  const rows = await barisIdentitasMenunggu(prisma, batchId, target);
  const [master, kamusAwal, nipTerdaftar] = await Promise.all([loadMasterCache(prisma), loadKamusMap(prisma), loadNipTerdaftar(prisma)]);
  const ada = pengguna.id ? await prisma.user.findUnique({ where: { id: pengguna.id }, select: { id: true } }) : null;
  const olehId = ada?.id ?? null;
  const pembuatKamusId = olehId ?? (await prisma.user.findFirst({ orderBy: { dibuatPada: "asc" }, select: { id: true } }))?.id;
  if (!pembuatKamusId) throw new Error("Tidak ada pengguna terdaftar.");
  const { bulan, tahun } = { bulan: batch.bulan, tahun: batch.tahun };

  return prisma.$transaction(
    async (tx) => {
      const kamus = new Map(kamusAwal);
      let diselesaikan = 0;
      let perluLanjutan = 0;
      const sekarang = new Date();
      for (const r of rows) {
        const kunci = kunciIdentitasEksternal(r.nama);
        await tx.kamusKoreksi.upsert({
          where: { jenisField_kunciMentah: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciMentah: kunci } },
          create: { jenisField: JENIS_FIELD_IDENTITAS_EKSTERNAL, kunciMentah: kunci, nilaiResolusi: r.nip, dibuatOlehId: pembuatKamusId },
          update: { nilaiResolusi: r.nip },
        });
        kamus.set(`${JENIS_FIELD_IDENTITAS_EKSTERNAL}::${kunci}`, r.nip);
        await tx.auditLog.create({
          data: { namaTabel: "kamus_koreksi", idRecord: r.barisId, fieldDiubah: "identitas_eksternal", nilaiLama: r.nip, nilaiBaru: `${r.nip} (pegawai baru, massal)`, diubahOleh: pengguna.nama, diubahPada: sekarang, aksi: "UPDATE" },
        });

        const hasil = classifyRow({ ...r.raw, nip: r.nip }, master, kamus, nipTerdaftar);
        if (!hasil.ok) {
          perluLanjutan++;
          await tx.barisBermasalah.update({ where: { id: r.barisId }, data: { alasanUtama: pilihAlasanUtama(hasil.issues), detailAlasan: hasil.issues.map((i) => i.detail).join(" | ") } });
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
          where: { id: r.barisId },
          data: { status: "Terselesaikan", resolvedFields: hasil.data as unknown as Prisma.InputJsonValue, diselesaikanOlehId: olehId, diselesaikanPada: sekarang },
        });
        await tx.auditLog.create({
          data: { namaTabel: "baris_bermasalah", idRecord: r.barisId, fieldDiubah: "status", nilaiLama: "Menunggu", nilaiBaru: "Terselesaikan (identitas baru, massal)", diubahOleh: pengguna.nama, diubahPada: sekarang, aksi: "UPDATE" },
        });
        diselesaikan++;
      }
      const batchSekarang = await tx.uploadBatch.findUniqueOrThrow({ where: { id: batchId } });
      const sisaMenunggu = await tx.barisBermasalah.count({ where: { uploadBatchId: batchId, status: "Menunggu" } });
      await tx.uploadBatch.update({
        where: { id: batchId },
        data: { jumlahBerhasil: batchSekarang.jumlahBerhasil + diselesaikan, jumlahPerluReview: sisaMenunggu, status: sisaMenunggu === 0 ? "Selesai" : "MenungguReview" },
      });
      return { diselesaikan, perluLanjutan, dilewati };
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}
