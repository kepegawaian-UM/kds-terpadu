"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { identitasBaruMassalAksi } from "@/app/(app)/standarisasi/actions";
import type { BarisIdentitas } from "@/lib/standarisasi/massal";

/**
 * Konfirmasi identitas Akademisi Luar massal: daftar nama yang belum pernah ada di riwayat (semua tercentang bawaan), satu tombol menetapkannya sebagai
 * pegawai baru. Yang mirip orang lama atau kembar dikeluarkan dan diputuskan satu per satu di bawah.
 */
export function IdentitasBaruMassal({ batchId, bisa, jumlahManual }: { batchId: number; bisa: BarisIdentitas[]; jumlahManual: number }) {
  const router = useRouter();
  const [dipilih, setDipilih] = useState<Set<string>>(() => new Set(bisa.map((b) => b.barisId)));
  const [pesan, setPesan] = useState<{ jenis: "ok" | "galat"; teks: string } | null>(null);
  const [sibuk, mulai] = useTransition();
  const [cari, setCari] = useState("");

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return kata ? bisa.filter((b) => b.nama.toLowerCase().includes(kata) || b.nip.includes(kata)) : bisa;
  }, [bisa, cari]);

  const ubah = (id: string, centang: boolean) =>
    setDipilih((s) => {
      const baru = new Set(s);
      if (centang) baru.add(id);
      else baru.delete(id);
      return baru;
    });

  function kirim() {
    if (!window.confirm(`Tetapkan ${dipilih.size} orang sebagai pegawai baru (NIP placeholder dipakai sebagai identitas permanen)? Nama dan NIP-nya dicatat di Kamus.`)) return;
    setPesan(null);
    mulai(async () => {
      const h = await identitasBaruMassalAksi(batchId, [...dipilih]);
      if (!h.ok) return setPesan({ jenis: "galat", teks: h.error });
      const { diselesaikan, perluLanjutan, dilewati } = h.hasil;
      setPesan({
        jenis: "ok",
        teks: `${diselesaikan} orang selesai dan masuk Nominatif.${perluLanjutan > 0 ? ` ${perluLanjutan} orang identitasnya sudah ditetapkan tetapi masih punya masalah lain (selesaikan lewat tombol Selesaikan di tabel).` : ""}${dilewati > 0 ? ` ${dilewati} dilewati.` : ""}`,
      });
      router.refresh();
    });
  }

  if (bisa.length === 0) return null;

  return (
    <section className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50 p-5" aria-label="Konfirmasi identitas massal">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Konfirmasi identitas Akademisi Luar baru ({bisa.length} orang)</h2>
        <p className="mt-1 text-xs text-slate-700">
          Nama-nama ini belum pernah ada di riwayat Akademisi Luar dan tidak mirip siapa pun di sana, jadi hampir pasti orang baru. Menekan tombol di bawah menetapkannya sebagai
          pegawai baru (NIP placeholder dipakai sebagai identitas permanen dan dicatat di Kamus supaya bulan depan tidak diminta lagi), lalu barisnya langsung masuk Nominatif bila
          datanya lengkap. Buang centang pada nama yang meragukan. {jumlahManual > 0 && <b>{jumlahManual} nama lain mirip orang lama atau kembar: putuskan satu per satu di tabel bawah.</b>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau NIP" aria-label="Cari nama atau NIP" className="w-56 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
        <button type="button" onClick={() => setDipilih(new Set(bisa.map((b) => b.barisId)))} className="text-xs text-blue-700 underline">Pilih semua</button>
        <button type="button" onClick={() => setDipilih(new Set())} className="text-xs text-blue-700 underline">Kosongkan</button>
        <span className="text-xs text-slate-600">Dipilih {dipilih.size} dari {bisa.length}</span>
      </div>
      <div className="max-h-72 overflow-auto rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <tbody>
            {tampil.map((b) => (
              <tr key={b.barisId} className="border-b border-slate-100 last:border-0">
                <td className="w-8 px-3 py-1.5">
                  <input type="checkbox" aria-label={`Pilih ${b.nama}`} checked={dipilih.has(b.barisId)} onChange={(e) => ubah(b.barisId, e.target.checked)} />
                </td>
                <td className="px-2 py-1.5 text-slate-900">{b.nama}</td>
                <td className="px-2 py-1.5 font-mono text-xs text-slate-500">{b.nip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pesan && (
        <p role={pesan.jenis === "galat" ? "alert" : "status"} className={`rounded-md p-2 text-sm ${pesan.jenis === "galat" ? "bg-red-100 text-red-800" : "bg-white text-emerald-800"}`}>
          {pesan.teks}
        </p>
      )}
      <button type="button" onClick={kirim} disabled={sibuk || dipilih.size === 0} className="rounded-md bg-sidebar px-4 py-2 text-sm font-medium text-white hover:bg-sidebar-lighter disabled:opacity-50">
        {sibuk ? "Memproses…" : `Tetapkan ${dipilih.size} orang sebagai pegawai baru`}
      </button>
    </section>
  );
}
