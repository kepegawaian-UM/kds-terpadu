/** Mini-grafik tren (sparkline) untuk kartu beranda: koordinat titik SVG dihitung di sini supaya bisa diuji. Tambahan Terpadu. */
export type TitikTren = { label: string; nilai: number };

const angka = (n: number) => n.toLocaleString("id-ID");

/**
 * Titik poligaris dalam kotak lebar x tinggi (dengan ruang pinggir). Skala berpusat pada tengah rentang dengan lebar minimal 10% dari nilai tertinggi, supaya perubahan kecil (mis. 1.219 -> 1.285) tidak tampak seperti lonjakan; seluruh nilai sama = garis datar di tengah.
 * Kurang dari 2 titik: tidak digambar (null).
 */
export function hitungSparkline(titik: readonly TitikTren[], lebar = 160, tinggi = 40, pinggir = 4) {
  if (titik.length < 2) return null;
  const nilai = titik.map((t) => t.nilai);
  const min = Math.min(...nilai);
  const maks = Math.max(...nilai);
  const rentang = Math.max(maks - min, Math.abs(maks) * 0.1);
  const dasar = (min + maks) / 2 - rentang / 2;
  const x = (i: number) => pinggir + (i * (lebar - 2 * pinggir)) / (titik.length - 1);
  const y = (v: number) => (rentang === 0 ? tinggi / 2 : tinggi - pinggir - ((v - dasar) * (tinggi - 2 * pinggir)) / rentang);
  const pts = titik.map((t, i) => ({ x: Number(x(i).toFixed(1)), y: Number(y(t.nilai).toFixed(1)) }));
  const awal = titik[0];
  const akhir = titik[titik.length - 1];
  const dasarY = tinggi - 1;
  const area = `${pts[0].x},${dasarY} ${pts.map((p) => `${p.x},${p.y}`).join(" ")} ${pts[pts.length - 1].x},${dasarY}`;
  return { lebar, tinggi, area, awal, selisih: akhir.nilai - awal.nilai, akhirTitik: akhir, pts, poligaris: pts.map((p) => `${p.x},${p.y}`).join(" "), akhir: pts[pts.length - 1], teks: `${awal.label} ${angka(awal.nilai)} → ${akhir.label} ${angka(akhir.nilai)}` };
}
