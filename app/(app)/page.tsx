import Link from "next/link";
import { redirect } from "next/navigation";

import { InfoData } from "@/components/dashboard/InfoData";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { Ikon } from "@/components/dashboard/KartuKpi";
import { prisma } from "@/lib/db";
import { dataBeranda, dataInfoTerakhir } from "@/lib/laporan/dashboard";
import { ambilPerhatian } from "@/lib/laporan/perhatian";
import { namaBulan } from "@/lib/laporan/periode";
import { selisih } from "@/lib/laporan/selisih";

type Sp = Record<string, string | string[] | undefined>;

/** Alamat lama `/?tab=kinerja|pegawai&...` (satu halaman dua tab) diarahkan ke halaman dashboard masing-masing, dengan filter yang sama. */
function alihkanAlamatLama(sp: Sp) {
  const teks = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  if (sp.tab === "kinerja") redirect(teks("tahun_kinerja") ? `/dashboard/kinerja?tahun_kinerja=${encodeURIComponent(teks("tahun_kinerja")!)}` : "/dashboard/kinerja");
  if (sp.tab === "pegawai") {
    const q = new URLSearchParams();
    if (teks("bulan_pegawai")) q.set("bulan_pegawai", teks("bulan_pegawai")!);
    if (teks("tahun_pegawai")) q.set("tahun_pegawai", teks("tahun_pegawai")!);
    redirect(q.size ? `/dashboard/pegawai?${q}` : "/dashboard/pegawai");
  }
}

const angka = (n: number) => n.toLocaleString("id-ID");

export default async function RingkasanPage({ searchParams }: { searchParams: Promise<Sp> }) {
  alihkanAlamatLama(await searchParams);
  const [d, info, perhatian] = await Promise.all([dataBeranda(prisma), dataInfoTerakhir(prisma), ambilPerhatian(prisma)]);
  const jenis = [
    { kode: "DSN", label: "Dosen", ikon: "school", redup: false },
    { kode: "TDK", label: "Tendik", ikon: "briefcase", redup: false },
    // Akademisi Luar di luar cakupan analisis tim: tetap ditampilkan tetapi redup
    { kode: "AKL", label: "Akademisi Luar UM", ikon: "globe", redup: true },
  ];
  const kpi = (label: string) => d.kpiKinerja.find((k) => k.label === label);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Ringkasan</h1>
        <div className="flex flex-wrap gap-2">
          <InfoData nama="Nominatif" data={info.nominatifTerakhir} />
          <InfoData nama="Absensi" data={info.rekapTerakhir} />
        </div>
      </div>

      <section aria-label="Perlu perhatian" className="rounded-xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900">Perlu perhatian</h2>
        {perhatian.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-3 text-sm text-emerald-700">
            <Ikon nama="check" kelas="h-4 w-4" /> Tidak ada yang menunggu.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {perhatian.map((p) => (
              <li key={p.teks} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="flex items-center gap-2 text-slate-800">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${p.tingkat === "penting" ? "bg-amber-500" : "bg-slate-300"}`} aria-hidden="true" />
                  {p.teks}
                </span>
                <Link href={p.href} className="shrink-0 text-blue-700 underline">
                  {p.aksi}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Link href="/dashboard/pegawai" className="group rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 hover:bg-slate-50">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Dashboard Pegawai</h2>
              <div className="text-xs text-slate-500">{d.terbaru ? `${namaBulan(d.terbaru.bulan)} ${d.terbaru.tahun}` : "Belum ada Nominatif"}</div>
            </div>
            <span className="text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
              ›
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {jenis.map((j) => {
              const nilai = d.jumlahPerJenis[j.kode] ?? 0;
              const s = selisih(nilai, d.jumlahPerJenisSebelumnya ? (d.jumlahPerJenisSebelumnya[j.kode] ?? 0) : null);
              return (
                <div key={j.kode}>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span className={j.redup ? "text-slate-400" : "text-sidebar"}>
                      <Ikon nama={j.ikon} kelas="h-4 w-4" />
                    </span>
                    {j.label}
                  </div>
                  <div className={`text-xl font-semibold leading-tight ${j.redup ? "text-slate-500" : "text-sidebar"}`}>{angka(nilai)}</div>
                  {s && <div className={`text-xs ${s.d === 0 ? "text-slate-400" : s.kelas}`}>{s.d === 0 ? "tetap" : s.teks.replace(" dari bulan lalu", "")}</div>}
                  <Sparkline titik={d.trenJumlah[j.kode] ?? []} kelas={`mt-2 ${j.redup ? "text-slate-400" : "text-sidebar"}`} />
                </div>
              );
            })}
          </div>
        </Link>

        <Link href="/dashboard/kinerja" className="group rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 hover:bg-slate-50">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Dashboard Kinerja</h2>
              <div className="text-xs text-slate-500">Tahun {d.tahunKinerja} · Dosen + Tendik</div>
            </div>
            <span className="text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
              ›
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Total TK setahun", k: kpi("Total TK setahun"), ikon: "alert-triangle" },
              { label: "Rata-rata kehadiran", k: kpi("Rata-rata kehadiran"), ikon: "check" },
              { label: "Kelengkapan upload", k: kpi("Kelengkapan upload"), ikon: "upload" },
            ].map((x) => (
              <div key={x.label}>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="text-sidebar">
                    <Ikon nama={x.ikon} kelas="h-4 w-4" />
                  </span>
                  {x.label}
                </div>
                <div className="text-xl font-semibold leading-tight text-sidebar">
                  {typeof x.k?.value === "number" ? angka(x.k.value) : (x.k?.value ?? "-")}
                  {x.k?.suffix ?? ""}
                </div>
                {x.label === "Total TK setahun" && <Sparkline titik={d.trenTk} warna="#dc2626" kelas="mt-2" satuan=" hari TK" />}
              </div>
            ))}
          </div>
        </Link>
      </div>
    </div>
  );
}
