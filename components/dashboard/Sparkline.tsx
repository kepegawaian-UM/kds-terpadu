import { hitungSparkline, type TitikTren } from "@/lib/laporan/sparkline";

/** Garis tren kecil tanpa sumbu (SVG, digambar di server). Teks alternatif memuat nilai awal dan akhir karena skala garis dari nilai terendah ke tertinggi. */
export function Sparkline({ titik, warna = "currentColor", kelas = "" }: { titik: readonly TitikTren[]; warna?: string; kelas?: string }) {
  const s = hitungSparkline(titik);
  if (!s) return null;
  return (
    <svg viewBox="0 0 72 22" width={72} height={22} role="img" aria-label={`Tren: ${s.teks}`} className={kelas} fill="none">
      <title>{s.teks}</title>
      <polyline points={s.poligaris} stroke={warna} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={s.akhir.x} cy={s.akhir.y} r={2} fill={warna} />
    </svg>
  );
}
