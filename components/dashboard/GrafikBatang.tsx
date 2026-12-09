"use client";

import Chart from "chart.js/auto";
import { useEffect, useRef } from "react";

import { useBukaDetail } from "./KonteksDetail";

/** Grafik batang horizontal (seperti dashboard KDS2). Dibuat di klien; dibersihkan saat dilepas. */
export function GrafikBatang({
  judul,
  labels,
  data,
  warna,
  tinggi = 260,
  detail,
}: {
  judul: string;
  labels: string[];
  data: number[];
  warna: string;
  tinggi?: number;
  /** bila ada: klik batang membuka panel detail untuk jenis ini dan unit induk = kunci[indeks] (nama lengkap, bukan label singkat) */
  detail?: { jenis: string; bulan: number; tahun: number; kunci: string[] };
}) {
  const kanvas = useRef<HTMLCanvasElement>(null);
  const buka = useBukaDetail();
  const bukaRef = useRef(buka);
  const detailRef = useRef(detail);
  useEffect(() => {
    bukaRef.current = buka;
    detailRef.current = detail;
  });
  const bisaKlik = Boolean(detail && buka);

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
          if (c && detailRef.current) c.style.cursor = aktif.length ? "pointer" : "default";
        },
        onClick: (_e, aktif) => {
          const d = detailRef.current;
          if (!d || !bukaRef.current || aktif.length === 0) return;
          const unitInduk = d.kunci[aktif[0].index];
          if (unitInduk) bukaRef.current({ jenis: d.jenis, unitInduk, bulan: d.bulan, tahun: d.tahun });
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
