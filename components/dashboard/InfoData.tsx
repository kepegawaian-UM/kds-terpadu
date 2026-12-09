import { namaBulan } from "@/lib/laporan/periode";

/** Pil kecil "Nominatif: Oktober 2026 · diunggah ..." untuk judul halaman dashboard. */
export function InfoData({ nama, data }: { nama: string; data: { bulan: number; tahun: number; diunggah: string | null } | null }) {
  return (
    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
      {nama}:{" "}
      {data ? (
        <>
          <strong className="font-medium text-slate-800">
            {namaBulan(data.bulan)} {data.tahun}
          </strong>
          {data.diunggah ? <> · diunggah {data.diunggah}</> : null}
        </>
      ) : (
        "belum ada"
      )}
    </span>
  );
}
