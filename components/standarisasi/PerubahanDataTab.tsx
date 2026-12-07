"use client";

import { useMemo, useState } from "react";

import { BIDANG_PERUBAHAN, type BidangPerubahan, type JenisPerubahan, type PerubahanPegawai, ringkasPerBidang } from "@/lib/domain/perubahanData";

const MAKS_BARIS = 300;

const WARNA_JENIS: Record<JenisPerubahan, string> = {
  Naik: "bg-emerald-100 text-emerald-800",
  Turun: "bg-red-100 text-red-800",
  Berubah: "bg-slate-100 text-slate-700",
  Diisi: "bg-sky-100 text-sky-800",
  Dikosongkan: "bg-amber-100 text-amber-800",
  Baru: "bg-emerald-100 text-emerald-800",
  Berakhir: "bg-amber-100 text-amber-800",
  Berganti: "bg-sky-100 text-sky-800",
};

/**
 * Tab "Perubahan Data": untuk pegawai yang ada di kedua bulan, bidang apa yang berubah (golongan, pendidikan, jabatan fungsional, unit, jabatan tambahan, dst.).
 * Ringkasan per bidang bisa diklik untuk menyaring; perubahan "Turun" (golongan/pendidikan/jabatan fungsional dosen) ditandai sebagai perlu dicek.
 */
export function PerubahanDataTab({ data }: { data: PerubahanPegawai[] }) {
  const [bidangAktif, setBidangAktif] = useState<Set<BidangPerubahan>>(new Set());
  const [unitInduk, setUnitInduk] = useState("");
  const [cari, setCari] = useState("");
  const [hanyaMundur, setHanyaMundur] = useState(false);
  const [urut, setUrut] = useState<"nama" | "bidang" | "cek">("nama");

  const ringkasan = useMemo(() => ringkasPerBidang(data), [data]);
  const daftarUnitInduk = useMemo(() => [...new Map(data.map((p) => [p.unitIndukKode, p.unitInduk])).entries()].sort((a, b) => a[1].localeCompare(b[1], "id")), [data]);
  const jumlahMundur = useMemo(() => data.filter((p) => p.perubahan.some((x) => x.mundur)).length, [data]);

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const indeksBidang = (p: PerubahanPegawai) => Math.min(...p.perubahan.map((x) => BIDANG_PERUBAHAN.indexOf(x.bidang)));
    const hasil = data
      .map((p) => ({ ...p, perubahan: bidangAktif.size === 0 ? p.perubahan : p.perubahan.filter((x) => bidangAktif.has(x.bidang)) }))
      .filter((p) => p.perubahan.length > 0)
      .filter((p) => !hanyaMundur || p.perubahan.some((x) => x.mundur))
      .filter((p) => !unitInduk || p.unitIndukKode === unitInduk)
      .filter((p) => !kata || p.nip.includes(kata) || p.nama.toLowerCase().includes(kata));
    // data sudah urut nama; sort JS stabil, jadi urutan nama terjaga di dalam tiap kelompok
    if (urut === "bidang") hasil.sort((x, y) => indeksBidang(x) - indeksBidang(y));
    else if (urut === "cek") hasil.sort((x, y) => Number(y.perubahan.some((q) => q.mundur)) - Number(x.perubahan.some((q) => q.mundur)));
    return hasil;
  }, [data, bidangAktif, unitInduk, cari, hanyaMundur, urut]);

  const ubahBidang = (b: BidangPerubahan) =>
    setBidangAktif((s) => {
      const baru = new Set(s);
      if (baru.has(b)) baru.delete(b);
      else baru.add(b);
      return baru;
    });

  if (data.length === 0) {
    return <p className="p-6 text-center text-sm text-slate-500">Tidak ada perubahan data pada pegawai yang ada di kedua bulan.</p>;
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Saring menurut bidang">
        {BIDANG_PERUBAHAN.filter((b) => ringkasan[b] > 0).map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={bidangAktif.has(b)}
            onClick={() => ubahBidang(b)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              bidangAktif.has(b) ? "border-sidebar bg-sidebar text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {b}: {ringkasan[b]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5 text-slate-600">
          Unit Induk
          <select value={unitInduk} onChange={(e) => setUnitInduk(e.target.value)} className="max-w-56 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
            <option value="">Semua unit induk</option>
            {daftarUnitInduk.map(([kode, nama]) => (
              <option key={kode} value={kode}>
                {nama}
              </option>
            ))}
          </select>
        </label>
        <input
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari NIP atau nama"
          aria-label="Cari NIP atau nama"
          className="w-52 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <label className="flex items-center gap-1.5 text-slate-600">
          <input type="checkbox" checked={hanyaMundur} onChange={(e) => setHanyaMundur(e.target.checked)} />
          Hanya yang turun (perlu dicek){jumlahMundur > 0 ? `: ${jumlahMundur}` : ""}
        </label>
        <div className="flex items-center gap-1" role="group" aria-label="Urutkan">
          <span className="text-slate-600">Urutkan:</span>
          {([["nama", "Nama"], ["bidang", "Jenis perubahan"], ["cek", "Perlu dicek dulu"]] as const).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={urut === k}
              onClick={() => setUrut(k)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${urut === k ? "border-sidebar bg-sidebar text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          {tampil.length} dari {data.length} pegawai
        </span>
      </div>

      <p className="text-xs text-slate-500">
        Perubahan Jabatan tambahan dan Fungsi umum bisa dipengaruhi pembaruan aturan pencocokan aplikasi, bukan hanya perubahan nyata di sumber; periksa dulu sebelum dijadikan dasar.
      </p>

      {tampil.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-500">Tidak ada yang cocok dengan saringan ini.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Pegawai</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Perubahan (bulan A → bulan B)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tampil.slice(0, MAKS_BARIS).map((p) => (
                <tr key={p.nip} className="align-top">
                  <td className="px-4 py-3">
                    <div className="text-slate-900">{p.nama}</div>
                    <div className="font-mono text-xs text-slate-500">{p.nip}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{p.unit}</div>
                    <div className="text-xs text-slate-400">{p.unitInduk}</div>
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-1.5">
                      {p.perubahan.map((x, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-slate-500">{x.bidang}</span>
                          <span className={`rounded-full px-2 py-0.5 text-xs ${WARNA_JENIS[x.jenis]}`}>{x.jenis}</span>
                          <span className="text-slate-700">{x.dari}</span>
                          <span aria-hidden="true">→</span>
                          <span className="text-slate-900">{x.ke}</span>
                          {x.pengganti && <span className="w-full text-xs text-emerald-700">Digantikan oleh: {x.pengganti}</span>}
                          {x.mundur && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">Perlu dicek</span>}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {tampil.length > MAKS_BARIS && <p className="p-3 text-xs text-slate-500">Menampilkan {MAKS_BARIS} pertama dari {tampil.length}. Gunakan saringan atau unduh Excel untuk daftar lengkap.</p>}
        </div>
      )}
    </div>
  );
}
