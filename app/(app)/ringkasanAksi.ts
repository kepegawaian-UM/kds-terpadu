"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { type DetailRingkasan, JENIS_RINGKASAN, detailRingkasan, type SaringanRingkasan } from "@/lib/laporan/ringkasanDetail";

export type HasilDetailRingkasan = { ok: true; detail: DetailRingkasan } | { ok: false; error: string };

const teks = (x: unknown): string | null => (typeof x === "string" && x.trim() && x.length <= 200 ? x.trim() : null);

/** Masukan dari klien tidak dipercaya: hanya kolom yang dikenal, bertipe teks, dan dibatasi panjangnya. */
function bersihkan(m: unknown): SaringanRingkasan | null {
  const x = (m ?? {}) as Record<string, unknown>;
  const jenis = teks(x.jenis);
  if (!jenis || !JENIS_RINGKASAN.includes(jenis)) return null;
  const jabatan = Array.isArray(x.jabatanDosen) ? x.jabatanDosen.map(teks).filter((v): v is string => v !== null).slice(0, 10) : null;
  return {
    jenis,
    unitInduk: teks(x.unitInduk),
    golongan: teks(x.golongan),
    pendidikan: teks(x.pendidikan),
    status: teks(x.status),
    jabatanDosen: jabatan?.length ? jabatan : null,
    kategori: teks(x.kategori),
    punyaJabatanTambahan: x.punyaJabatanTambahan === true,
    dasarGrafik: x.dasarGrafik === true,
    keterangan: teks(x.keterangan),
  };
}

/** Detail di balik angka Ringkasan untuk panel samping. Hanya membaca; wajib login. */
export async function detailRingkasanAksi(masukan: { saringan: SaringanRingkasan; bulan: number; tahun: number }): Promise<HasilDetailRingkasan> {
  if (!(await auth())?.user) return { ok: false, error: "Sesi login sudah habis, silakan masuk ulang." };
  const saringan = bersihkan(masukan?.saringan);
  if (!saringan) return { ok: false, error: "Jenis pegawai tidak valid." };
  const { bulan, tahun } = masukan;
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12 || !Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) return { ok: false, error: "Periode tidak valid." };
  try {
    return { ok: true, detail: await detailRingkasan(prisma, saringan, bulan, tahun) };
  } catch {
    return { ok: false, error: "Gagal memuat detail. Coba lagi." };
  }
}
