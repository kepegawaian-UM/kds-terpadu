import { GrafikBatang } from "@/components/dashboard/GrafikBatang";
import { InfoData } from "@/components/dashboard/InfoData";
import { KartuKpi } from "@/components/dashboard/KartuKpi";
import { KartuJenis, KartuKpiKlik, PenyediaPanelDetail } from "@/components/dashboard/PanelDetail";
import { TabBertingkat } from "@/components/dashboard/TabDashboard";
import { FormOtomatis } from "@/components/laporan/FormOtomatis";
import { prisma } from "@/lib/db";
import { dataDashboardPegawai, dataInfoTerakhir } from "@/lib/laporan/dashboard";
import { tahunNominatif } from "@/lib/laporan/nominatif";
import { NAMA_BULAN } from "@/lib/laporan/periode";
import { saringanKpi } from "@/lib/laporan/ringkasanKpi";
import { singkatSemua } from "@/lib/laporan/singkatUnit";

const HIJAU = "#1d443a";
const EMAS = "#d1ab68";

const JENIS = [
  { kode: "DSN", label: "Dosen", judulUtama: "Jabatan fungsional", dimensiUtama: "jabatanDosen" },
  { kode: "TDK", label: "Tendik", judulUtama: "Status kepegawaian", dimensiUtama: "status" },
  { kode: "AKL", label: "Akademisi Luar UM", judulUtama: "Kategori akademisi luar", dimensiUtama: "kategori" },
] as const;

const kotak = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

export default async function DashboardPegawaiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [d, daftarTahun, info] = await Promise.all([dataDashboardPegawai(prisma, sp), tahunNominatif(prisma), dataInfoTerakhir(prisma)]);
  const tahunPilihan = [...new Set([...daftarTahun, ...(d.tahunPegawai ? [d.tahunPegawai] : [])])].sort((a, b) => b - a);
  const strip = [
    { kode: "DSN", label: "Dosen", nilai: d.jumlahPerJenis.DSN, ikon: "school", redup: false },
    { kode: "TDK", label: "Tendik", nilai: d.jumlahPerJenis.TDK, ikon: "briefcase", redup: false },
    // Akademisi Luar di luar cakupan analisis tim: tetap ditampilkan tetapi redup
    { kode: "AKL", label: "Akademisi Luar UM", nilai: d.jumlahPerJenis.AKL, ikon: "globe", redup: true },
  ];

  return (
    <PenyediaPanelDetail>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-slate-900">Dashboard Pegawai</h1>
          <div className="flex flex-wrap items-center gap-3">
            <InfoData nama="Nominatif" data={info.nominatifTerakhir} />
            {d.bulanPegawai && d.tahunPegawai ? (
              <FormOtomatis>
                <label className="flex items-center gap-1.5 text-sm text-slate-500">
                  Bulan
                  <select name="bulan_pegawai" defaultValue={d.bulanPegawai} className={kotak}>
                    {NAMA_BULAN.slice(1).map((n, i) => (
                      <option key={n} value={i + 1}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5 text-sm text-slate-500">
                  Tahun
                  <select name="tahun_pegawai" defaultValue={d.tahunPegawai} className={kotak}>
                    {tahunPilihan.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              </FormOtomatis>
            ) : null}
          </div>
        </div>

        {d.dashboardPegawai && d.bulanPegawai && d.tahunPegawai ? (
          <>
            {d.bulanTerbaru && d.tahunTerbaru && (
              <div className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {strip.map((k) => (
                  <KartuJenis
                    key={k.kode}
                    label={k.label}
                    nilai={k.nilai}
                    sebelumnya={d.jumlahPerJenisSebelumnya ? (d.jumlahPerJenisSebelumnya[k.kode] ?? 0) : null}
                    ikon={k.ikon}
                    redup={k.redup}
                    jenis={k.kode}
                    bulan={d.bulanTerbaru!}
                    tahun={d.tahunTerbaru!}
                  />
                ))}
              </div>
            )}
            <TabBertingkat
              tab={JENIS.map((j) => {
                const x = d.dashboardPegawai![j.kode];
                const bulan = d.bulanPegawai!;
                const tahun = d.tahunPegawai!;
                return {
                  kode: j.kode,
                  label: j.label,
                  isi: (
                    <>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {x.kpi.map((k) => {
                          const sar = saringanKpi(j.kode, k, x.chartDistribusiUtama.labels);
                          return sar ? <KartuKpiKlik key={k.label} kpi={k} saringan={sar} bulan={bulan} tahun={tahun} /> : <KartuKpi key={k.label} kpi={k} />;
                        })}
                      </div>
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <GrafikBatang judul={j.judulUtama} labels={x.chartDistribusiUtama.labels} data={x.chartDistribusiUtama.data} warna={HIJAU} detail={{ jenis: j.kode, bulan, tahun, dimensi: j.dimensiUtama }} />
                        <GrafikBatang judul="Sebaran unit induk (6 terbesar)" labels={singkatSemua(x.chartSebaranUnit.labels)} data={x.chartSebaranUnit.data} warna={EMAS} detail={{ jenis: j.kode, bulan, tahun, dimensi: "unitInduk", kunci: x.chartSebaranUnit.labels }} />
                        <GrafikBatang judul="Golongan" labels={x.chartGolongan.labels} data={x.chartGolongan.data} warna={HIJAU} detail={{ jenis: j.kode, bulan, tahun, dimensi: "golongan" }} />
                        <GrafikBatang judul="Pendidikan terakhir" labels={x.chartPendidikan.labels} data={x.chartPendidikan.data} warna={EMAS} detail={{ jenis: j.kode, bulan, tahun, dimensi: "pendidikan" }} />
                      </div>
                    </>
                  ),
                };
              })}
            />
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Belum ada snapshot Nominatif yang diupload.</div>
        )}
      </div>
    </PenyediaPanelDetail>
  );
}
