"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { type DetailKinerja, detailKinerja, type FokusKinerja, FokusTidakValid, JENIS_KINERJA } from "@/lib/laporan/kinerjaDetail";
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

export type HasilDetailKinerja = { ok: true; detail: DetailKinerja } | { ok: false; error: string };

/** Detail di balik grafik/KPI Dashboard Kinerja untuk panel samping. Hanya membaca; wajib login; masukan klien divalidasi. */
export async function detailKinerjaAksi(masukan: { jenis: string; tahun: number; fokus: unknown }): Promise<HasilDetailKinerja> {
  if (!(await auth())?.user) return { ok: false, error: "Sesi login sudah habis, silakan masuk ulang." };
  const jenis = JENIS_KINERJA.find((j) => j === masukan?.jenis);
  const tahun = masukan?.tahun;
  if (!jenis || !Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) return { ok: false, error: "Periode tidak valid." };
  const f = (masukan.fokus ?? {}) as Record<string, unknown>;
  let fokus: FokusKinerja | null = null;
  if (f.tipe === "unit" && teks(f.unitInduk)) fokus = { tipe: "unit", unitInduk: teks(f.unitInduk)! };
  else if (f.tipe === "izin" && teks(f.kode)) fokus = { tipe: "izin", kode: teks(f.kode)! };
  else if (f.tipe === "tren" && teks(f.kode) && typeof f.bulan === "number") fokus = { tipe: "tren", kode: teks(f.kode)!, bulan: f.bulan };
  if (!fokus) return { ok: false, error: "Permintaan tidak valid." };
  try {
    return { ok: true, detail: await detailKinerja(prisma, jenis, tahun, fokus) };
  } catch (e) {
    return { ok: false, error: e instanceof FokusTidakValid ? e.message : "Gagal memuat detail. Coba lagi." };
  }
}
