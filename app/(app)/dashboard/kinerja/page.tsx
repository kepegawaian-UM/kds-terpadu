import { GrafikBatang } from "@/components/dashboard/GrafikBatang";
import { GrafikTren } from "@/components/dashboard/GrafikTren";
import { InfoData } from "@/components/dashboard/InfoData";
import { KartuKpi } from "@/components/dashboard/KartuKpi";
import { KartuKpiKlik, PenyediaPanelDetail } from "@/components/dashboard/PanelDetail";
import { TabBertingkat } from "@/components/dashboard/TabDashboard";
import { FormOtomatis } from "@/components/laporan/FormOtomatis";
import { prisma } from "@/lib/db";
import { dataDashboardKinerja, dataInfoTerakhir } from "@/lib/laporan/dashboard";
import type { JenisKinerja } from "@/lib/laporan/kinerjaDetail";
import { tahunNominatif } from "@/lib/laporan/nominatif";
import { singkatSemua } from "@/lib/laporan/singkatUnit";

const HIJAU = "#1d443a";
const MERAH = "#dc2626";

const kotak = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

export default async function DashboardKinerjaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [d, daftarTahun, info] = await Promise.all([dataDashboardKinerja(prisma, sp), tahunNominatif(prisma), dataInfoTerakhir(prisma)]);
  const tahunPilihan = [...new Set([...daftarTahun, d.tahunKinerja])].sort((a, b) => b - a);

  return (
    <PenyediaPanelDetail>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-slate-900">Dashboard Kinerja</h1>
          <div className="flex flex-wrap items-center gap-3">
            <InfoData nama="Absensi" data={info.rekapTerakhir} />
            <FormOtomatis>
              <label className="flex items-center gap-1.5 text-sm text-slate-500">
                Tahun
                <select name="tahun_kinerja" defaultValue={d.tahunKinerja} className={kotak}>
                  {tahunPilihan.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </FormOtomatis>
          </div>
        </div>

        <TabBertingkat
          tab={[
            { kode: "SEMUA", label: "Semua", k: d.dashboardKinerja },
            { kode: "DSN", label: "Dosen", k: d.kinerjaPerJenis.DSN },
            { kode: "TDK", label: "Tendik", k: d.kinerjaPerJenis.TDK },
          ].map(({ kode, label, k }) => ({
            kode,
            label,
            isi: (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {k.kpi.map((x) =>
                    x.label === "Total TK setahun" ? (
                      <KartuKpiKlik key={x.label} kpi={x} permintaan={{ tipe: "kinerja", jenis: kode as JenisKinerja, tahun: d.tahunKinerja, fokus: { tipe: "izin", kode: "TK" } }} />
                    ) : (
                      <KartuKpi key={x.label} kpi={x} />
                    )
                  )}
                </div>
                <GrafikBatang
                  judul={`Total per kategori izin (tahun ${d.tahunKinerja})`}
                  labels={k.chartKategoriIzin.labels}
                  data={k.chartKategoriIzin.data}
                  warna={HIJAU}
                  tinggi={320}
                  detailKinerja={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja, dimensi: "izin", kunci: k.chartKategoriIzin.labels.map((l) => k.chartTren.series.find((s) => s.label === l)?.kode ?? "") }}
                />
                <GrafikBatang
                  judul="Unit dengan Tanpa Keterangan (TK) tertinggi"
                  labels={singkatSemua(k.chartUnitTk.labels)}
                  data={k.chartUnitTk.data}
                  warna={MERAH}
                  detailKinerja={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja, dimensi: "unit", kunci: k.chartUnitTk.labels }}
                />
                <GrafikTren bulanLabel={k.chartTren.bulanLabel} series={k.chartTren.series} detail={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja }} />
              </>
            ),
          }))}
        />
      </div>
    </PenyediaPanelDetail>
  );
}
