/** Mini-grafik tren (sparkline) untuk kartu beranda: koordinat titik SVG dihitung di sini supaya bisa diuji. Tambahan Terpadu. */
export type TitikTren = { label: string; nilai: number };

const angka = (n: number) => n.toLocaleString("id-ID");

/**
 * Titik poligaris dalam kotak lebar x tinggi (dengan ruang pinggir). Skala dari nilai terendah ke tertinggi; seluruh nilai sama = garis datar di tengah.
 * Kurang dari 2 titik: tidak digambar (null).
 */
export function hitungSparkline(titik: readonly TitikTren[], lebar = 72, tinggi = 22, pinggir = 3) {
  if (titik.length < 2) return null;
  const nilai = titik.map((t) => t.nilai);
  const min = Math.min(...nilai);
  const maks = Math.max(...nilai);
  const rentang = maks - min;
  const x = (i: number) => pinggir + (i * (lebar - 2 * pinggir)) / (titik.length - 1);
  const y = (v: number) => (rentang === 0 ? tinggi / 2 : tinggi - pinggir - ((v - min) * (tinggi - 2 * pinggir)) / rentang);
  const pts = titik.map((t, i) => ({ x: Number(x(i).toFixed(1)), y: Number(y(t.nilai).toFixed(1)) }));
  const awal = titik[0];
  const akhir = titik[titik.length - 1];
  return { pts, poligaris: pts.map((p) => `${p.x},${p.y}`).join(" "), akhir: pts[pts.length - 1], teks: `${awal.label} ${angka(awal.nilai)} → ${akhir.label} ${angka(akhir.nilai)}` };
}
