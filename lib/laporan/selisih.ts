const angka = (n: number) => n.toLocaleString("id-ID");

/** Selisih jumlah terhadap bulan lalu untuk kartu Ringkasan (null bila bulan lalu tidak punya data). */
export function selisih(total: number, sebelumnya: number | null) {
  if (sebelumnya === null) return null;
  const d = total - sebelumnya;
  return { d, teks: d === 0 ? "sama dengan bulan lalu" : `${d > 0 ? "▲" : "▼"} ${angka(Math.abs(d))} dari bulan lalu`, kelas: d === 0 ? "text-slate-500" : d > 0 ? "text-emerald-700" : "text-red-700" };
}
