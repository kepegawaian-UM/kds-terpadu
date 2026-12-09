"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { type DetailRingkasan, JENIS_RINGKASAN, detailRingkasan } from "@/lib/laporan/ringkasanDetail";

export type HasilDetailRingkasan = { ok: true; detail: DetailRingkasan } | { ok: false; error: string };

/** Detail di balik angka Ringkasan untuk panel samping. Hanya membaca; wajib login. */
export async function detailRingkasanAksi(masukan: { jenis: string; unitInduk?: string | null; bulan: number; tahun: number }): Promise<HasilDetailRingkasan> {
  if (!(await auth())?.user) return { ok: false, error: "Sesi login sudah habis, silakan masuk ulang." };
  if (!JENIS_RINGKASAN.includes(masukan.jenis)) return { ok: false, error: "Jenis pegawai tidak valid." };
  if (!Number.isInteger(masukan.bulan) || masukan.bulan < 1 || masukan.bulan > 12 || !Number.isInteger(masukan.tahun) || masukan.tahun < 2000 || masukan.tahun > 2100) {
    return { ok: false, error: "Periode tidak valid." };
  }
  try {
    return { ok: true, detail: await detailRingkasan(prisma, { jenis: masukan.jenis, unitInduk: masukan.unitInduk ?? null }, masukan.bulan, masukan.tahun) };
  } catch {
    return { ok: false, error: "Gagal memuat detail. Coba lagi." };
  }
}
