"use client";

import Chart from "chart.js/auto";
import { useEffect, useRef } from "react";

import type { JenisKinerja } from "@/lib/laporan/kinerjaDetail";
import { KATEGORI_LAINNYA, type SaringanRingkasan } from "@/lib/laporan/ringkasanDetail";

import { useBukaDetail } from "./KonteksDetail";

export type DimensiGrafik = "unitInduk" | "golongan" | "pendidikan" | "status" | "jabatanDosen" | "kategori";

/** Pembatas saringan dari satu batang: nilai = nama lengkap/kode batang itu (bukan label singkat). */
export function saringanBatang(jenis: string, dimensi: DimensiGrafik, nilai: string): SaringanRingkasan {
  const dasar: SaringanRingkasan = { jenis, dasarGrafik: true };
  if (dimensi === "jabatanDosen") return { ...dasar, jabatanDosen: [nilai] };
  if (dimensi === "kategori") return { ...dasar, kategori: nilai === "Lainnya" ? KATEGORI_LAINNYA : nilai };
  return { ...dasar, [dimensi]: nilai };
}

/** Grafik batang horizontal (seperti dashboard KDS2). Dibuat di klien; dibersihkan saat dilepas. */
export function GrafikBatang({
  judul,
  labels,
  data,
  warna,
  tinggi = 260,
  detail,
  detailKinerja,
}: {
  judul: string;
  labels: string[];
  data: number[];
  warna: string;
  tinggi?: number;
  /** bila ada: klik batang membuka panel detail untuk jenis ini dengan pembatas `dimensi` = kunci[indeks] (atau label bila kunci tidak diberikan) */
  detail?: { jenis: string; bulan: number; tahun: number; dimensi: DimensiGrafik; kunci?: string[] };
  /** Dashboard Kinerja: klik batang membuka panel pegawai penyumbangnya (unit induk dengan TK, atau kategori izin = kunci[indeks]) */
  detailKinerja?: { jenis: JenisKinerja; tahun: number; dimensi: "unit" | "izin"; kunci?: string[] };
}) {
  const kanvas = useRef<HTMLCanvasElement>(null);
  const buka = useBukaDetail();
  const bukaRef = useRef(buka);
  const detailRef = useRef(detail);
  const kinerjaRef = useRef(detailKinerja);
  const labelRef = useRef(labels);
  useEffect(() => {
    bukaRef.current = buka;
    detailRef.current = detail;
    kinerjaRef.current = detailKinerja;
    labelRef.current = labels;
  });
  const bisaKlik = Boolean((detail || detailKinerja) && buka);

  useEffect(() => {
    if (!kanvas.current || labels.length === 0) return;
    const grafik = new Chart(kanvas.current, {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: warna, borderRadius: 4, barThickness: 18 }] },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        onHover: (e, aktif) => {
          const c = e.native?.target as HTMLElement | undefined;
          if (c && (detailRef.current || kinerjaRef.current)) c.style.cursor = aktif.length ? "pointer" : "default";
        },
        onClick: (_e, aktif) => {
          if (!bukaRef.current || aktif.length === 0) return;
          const k = kinerjaRef.current;
          if (k) {
            const nilai = (k.kunci ?? labelRef.current)[aktif[0].index];
            if (!nilai) return;
            bukaRef.current({ tipe: "kinerja", jenis: k.jenis, tahun: k.tahun, fokus: k.dimensi === "unit" ? { tipe: "unit", unitInduk: nilai } : { tipe: "izin", kode: nilai } });
            return;
          }
          const d = detailRef.current;
          if (!d) return;
          const nilai = (d.kunci ?? labelRef.current)[aktif[0].index];
          if (nilai) bukaRef.current({ saringan: saringanBatang(d.jenis, d.dimensi, nilai), bulan: d.bulan, tahun: d.tahun });
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 } },
          y: { grid: { display: false } },
        },
      },
    });
    return () => grafik.destroy();
  }, [labels, data, warna]);

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4">
      <figcaption className="mb-2 text-xs text-slate-500">
        {judul}
        {bisaKlik && <span className="text-slate-400"> · klik batang untuk detail</span>}
      </figcaption>
      {labels.length === 0 ? (
        <p className="flex items-center justify-center text-sm text-slate-400" style={{ height: tinggi }}>
          Belum ada data
        </p>
      ) : (
        <div style={{ position: "relative", height: tinggi }}>
          <canvas ref={kanvas} role="img" aria-label={judul}>
            {labels.map((l, i) => `${l}: ${data[i]}`).join(", ")}
          </canvas>
        </div>
      )}
    </figure>
  );
}
