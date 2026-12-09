import { hitungSparkline, type TitikTren } from "@/lib/laporan/sparkline";

const angka = (n: number) => n.toLocaleString("id-ID");

/** Grafik tren kecil (SVG, digambar di server): area + garis, tiap titik punya tooltip bulan dan nilai, keterangan awal-akhir di bawahnya. */
export function Sparkline({ titik, warna = "currentColor", kelas = "", satuan = "" }: { titik: readonly TitikTren[]; warna?: string; kelas?: string; satuan?: string }) {
  const s = hitungSparkline(titik);
  if (!s) return null;
  const d = s.selisih;
  return (
    <div className={kelas}>
      <svg viewBox={`0 0 ${s.lebar} ${s.tinggi}`} className="h-10 w-full" preserveAspectRatio="none" role="img" aria-label={`Tren: ${s.teks}`} fill="none">
        <title>{s.teks}</title>
        <polygon points={s.area} fill={warna} fillOpacity={0.1} />
        <polyline points={s.poligaris} stroke={warna} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {s.pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={4} fill="transparent">
            <title>{`${titik[i].label}: ${angka(titik[i].nilai)}${satuan}`}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between text-[10px] leading-tight text-slate-400">
        <span>{s.awal.label}</span>
        <span className={d === 0 ? "" : "font-medium text-slate-500"}>{d === 0 ? "tetap" : `${d > 0 ? "+" : "−"}${angka(Math.abs(d))}`}</span>
        <span>{s.akhirTitik.label}</span>
      </div>
    </div>
  );
}
