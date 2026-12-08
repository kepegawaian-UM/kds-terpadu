"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { prosesUlangReviewAksi } from "@/app/(app)/standarisasi/actions";

/** Tombol "Proses ulang": klasifikasi ulang baris Review dengan master dan Kamus terbaru (setelah master diperbarui atau Kamus terisi). */
export function ProsesUlangReview({ batchId, jumlah }: { batchId: number; jumlah: number }) {
  const router = useRouter();
  const [pesan, setPesan] = useState<{ jenis: "ok" | "galat"; teks: string } | null>(null);
  const [sibuk, mulai] = useTransition();

  function kirim() {
    setPesan(null);
    mulai(async () => {
      const h = await prosesUlangReviewAksi(batchId);
      if (!h.ok) return setPesan({ jenis: "galat", teks: h.error });
      const { diselesaikan, masihMenunggu, dilewati } = h.hasil;
      setPesan({ jenis: "ok", teks: `${diselesaikan} baris selesai dan masuk Nominatif, ${masihMenunggu} masih perlu diputuskan${dilewati > 0 ? `, ${dilewati} baris identitas dilewati` : ""}.` });
      router.refresh();
    });
  }

  if (jumlah === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm">
      <button type="button" onClick={kirim} disabled={sibuk} className="rounded-md bg-sidebar px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
        {sibuk ? "Memproses..." : "Proses ulang dengan master dan Kamus terbaru"}
      </button>
      <span className="text-xs text-slate-600">Dipakai setelah master atau Kamus diperbarui: baris yang kini dikenali langsung masuk Nominatif, sisanya tetap menunggu.</span>
      {pesan && <p role="status" className={`w-full text-xs ${pesan.jenis === "ok" ? "text-emerald-800" : "text-red-700"}`}>{pesan.teks}</p>}
    </div>
  );
}
