/**
 * Pemuat data untuk perbandingan perubahan data pegawai antar dua batch (lihat lib/domain/perubahanData.ts untuk logikanya).
 * Klien Prisma dilempar sebagai argumen supaya bisa dites.
 */
import type { PrismaClient } from "@prisma/client";

import { JENIS_DILUAR_CAKUPAN } from "@/lib/standarisasi/bandingkan";
import { bandingkanPerubahanData, type PerubahanPegawai, type SnapshotLengkap } from "@/lib/domain/perubahanData";

const tanggal = (d: Date) => d.toISOString().slice(0, 10);

export async function muatSnapshotLengkap(prisma: PrismaClient, batchId: number): Promise<SnapshotLengkap[]> {
  // Snapshot = semua baris bulan batch itu (satu bulan bisa terdiri dari beberapa batch setelah koreksi manual).
  const batch = await prisma.uploadBatch.findUnique({ where: { id: batchId }, select: { bulan: true, tahun: true } });
  if (!batch || batch.bulan === null || batch.tahun === null) return [];
  const baris = await prisma.nominatifBulanan.findMany({
    where: { bulan: batch.bulan, tahun: batch.tahun, jenisPegawaiKode: { not: JENIS_DILUAR_CAKUPAN } },
    include: {
      jenisPegawai: { select: { nama: true } },
      statusKepegawaian: { select: { nama: true } },
      jabatanFungsionalDosen: { select: { nama: true, urutanJenjang: true } },
      jabatanFungsionalTendik: { select: { jabatanPokok: true, jenjang: true } },
      jabatanFungsiUmum: { select: { nama: true } },
      unitAsal: { select: { nama: true, unitIndukKode: true, unitInduk: { select: { nama: true } } } },
      jabatanTambahan: {
        orderBy: { id: "asc" },
        include: { jabatanTambahanRole: { select: { namaRole: true } }, unitAsal: { select: { nama: true } }, programStudi: { select: { nama: true } } },
      },
    },
  });
  return baris.map((n) => ({
    nip: n.pegawaiNip,
    nama: n.nama,
    jenisPegawai: n.jenisPegawai.nama,
    status: n.statusKepegawaian.nama,
    golongan: n.golonganKode,
    pendidikan: n.pendidikanTerakhir,
    jfDosen: n.jabatanFungsionalDosen?.nama ?? null,
    jfDosenUrutan: n.jabatanFungsionalDosen?.urutanJenjang ?? null,
    jfTendik: n.jabatanFungsionalTendik ? `${n.jabatanFungsionalTendik.jabatanPokok} ${n.jabatanFungsionalTendik.jenjang}`.trim() : null,
    fungsiUmum: n.jabatanFungsiUmum?.nama ?? null,
    unit: n.unitAsal.nama,
    unitInduk: n.unitAsal.unitInduk.nama,
    unitIndukKode: n.unitAsal.unitIndukKode,
    tmt: tanggal(n.tanggalMulaiKerja),
    jabatanTambahan: n.jabatanTambahan.map((j) => ({
      roleKode: j.jabatanTambahanRoleKode,
      role: j.jabatanTambahanRole.namaRole,
      target: j.programStudi?.nama ?? j.unitAsal?.nama ?? "-",
      status: j.statusPengangkatan,
    })),
  }));
}

/** Perubahan data per pegawai dari batch A (dibandingkan DARI) ke batch B (KE). */
export async function hitungPerubahanData(prisma: PrismaClient, batchAId: number, batchBId: number): Promise<PerubahanPegawai[]> {
  const [a, b] = await Promise.all([muatSnapshotLengkap(prisma, batchAId), muatSnapshotLengkap(prisma, batchBId)]);
  return bandingkanPerubahanData(a, b);
}
