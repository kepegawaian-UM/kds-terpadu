"use client";

import { createContext, useContext } from "react";

import type { FokusKinerja, JenisKinerja } from "@/lib/laporan/kinerjaDetail";
import type { SaringanRingkasan } from "@/lib/laporan/ringkasanDetail";

export type PermintaanPegawai = { tipe?: "pegawai"; saringan: SaringanRingkasan; bulan: number; tahun: number };
export type PermintaanKinerja = { tipe: "kinerja"; jenis: JenisKinerja; tahun: number; fokus: FokusKinerja };
export type PermintaanDetail = PermintaanPegawai | PermintaanKinerja;

export const KonteksDetail = createContext<((p: PermintaanDetail) => void) | null>(null);

/** Membuka panel detail dari komponen mana pun di bawah penyedia (kartu, batang grafik); null bila tidak ada penyedia. */
export function useBukaDetail() {
  return useContext(KonteksDetail);
}
