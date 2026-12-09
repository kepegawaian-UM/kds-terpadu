"use client";

import { createContext, useContext } from "react";

import type { SaringanRingkasan } from "@/lib/laporan/ringkasanDetail";

export type PermintaanDetail = { saringan: SaringanRingkasan; bulan: number; tahun: number };

export const KonteksDetail = createContext<((p: PermintaanDetail) => void) | null>(null);

/** Membuka panel detail dari komponen mana pun di bawah penyedia (kartu, batang grafik); null bila tidak ada penyedia. */
export function useBukaDetail() {
  return useContext(KonteksDetail);
}
