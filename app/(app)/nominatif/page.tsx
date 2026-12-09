import Link from "next/link";

import { TabelNominatif } from "@/components/laporan/TabelNominatif";
import { BidangPeriode, FormLaporan } from "@/components/laporan/FormLaporan";
import { KepalaHalaman, tombolSekunder, tombolUtama } from "@/components/laporan/KepalaHalaman";
import { prisma } from "@/lib/db";
import { akademisiLuarTerakhir, daftarNominatif, namaFileNominatif, tahunNominatif } from "@/lib/laporan/nominatif";
import { JENIS_RINGKASAN } from "@/lib/laporan/ringkasanDetail";
import { resolveBulanTahun } from "@/lib/laporan/periode";


export default async function NominatifPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [bulan, tahun] = await resolveBulanTahun(prisma, sp);
  // Saringan dari tautan Ringkasan (?jenis=DSN&unit_induk=...); tanpa parameter = seluruh snapshot seperti biasa
  const jenisParam = typeof sp.jenis === "string" && JENIS_RINGKASAN.includes(sp.jenis) ? sp.jenis : null;
  const unitParam = jenisParam && typeof sp.unit_induk === "string" && sp.unit_induk.trim() ? sp.unit_induk.trim() : null;
  const saringan = jenisParam ? { jenis: jenisParam, unitInduk: unitParam } : null;
  const [semuaBaris, daftarTahun] = await Promise.all([daftarNominatif(prisma, bulan, tahun, saringan), tahunNominatif(prisma)]);
  // Akademisi Luar UM di paling bawah (urutan nama di dalam tiap kelompok tetap): bukan fokus analisis dan namanya sering memuat tanda "-"
  const baris = akademisiLuarTerakhir(semuaBaris);


  return (
    <div className="space-y-5">
      <KepalaHalaman judul="Detail Pegawai">
        <FormLaporan>
          <BidangPeriode bulan={bulan} tahun={tahun} tahunTersedia={daftarTahun} />
          {saringan && <input type="hidden" name="jenis" value={saringan.jenis} />}
          {saringan?.unitInduk && <input type="hidden" name="unit_induk" value={saringan.unitInduk} />}
        </FormLaporan>
        <a href={`/nominatif/export?format=lengkap&bulan=${bulan}&tahun=${tahun}`} className={tombolSekunder} download>
          Excel Lengkap
        </a>
        <Link href="/nominatif/baru" className={tombolUtama}>
          + Tambah Pegawai
        </Link>
      </KepalaHalaman>

      {saringan && (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span className="rounded-full bg-slate-100 px-3 py-1">
            {{ DSN: "Dosen", TDK: "Tendik", AKL: "Akademisi Luar UM" }[saringan.jenis]}
            {saringan.unitInduk ? ` · ${saringan.unitInduk}` : ""}
          </span>
          <Link href={`/nominatif?bulan=${bulan}&tahun=${tahun}`} className="text-blue-700 underline">
            Hapus saringan
          </Link>
        </div>
      )}

      <TabelNominatif
        baris={baris}
        namaFile={namaFileNominatif(bulan, tahun)}
        urlExcel={saringan ? undefined : `/nominatif/export?bulan=${bulan}&tahun=${tahun}`} // Excel server memuat seluruh bulan; bila disaring pakai Salin/CSV
      />
    </div>
  );
}
