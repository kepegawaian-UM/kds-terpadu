"use client";

import { createContext, useContext } from "react";

export type PermintaanDetail = { jenis: string; unitInduk?: string | null; bulan: number; tahun: number };

export const KonteksDetail = createContext<((p: PermintaanDetail) => void) | null>(null);

/** Membuka panel detail dari komponen mana pun di bawah penyedia (kartu, batang grafik); null bila tidak ada penyedia. */
export function useBukaDetail() {
  return useContext(KonteksDetail);
}
