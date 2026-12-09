
import { GrafikBatang } from "@/components/dashboard/GrafikBatang";
import { GrafikTren } from "@/components/dashboard/GrafikTren";
import { Ikon, KartuKpi } from "@/components/dashboard/KartuKpi";
import { KartuJenis, KartuKpiKlik, PenyediaPanelDetail } from "@/components/dashboard/PanelDetail";
import type { JenisKinerja } from "@/lib/laporan/kinerjaDetail";
import { saringanKpi } from "@/lib/laporan/ringkasanKpi";
import { TabBertingkat, TabUtama } from "@/components/dashboard/TabDashboard";
import { FormOtomatis } from "@/components/laporan/FormOtomatis";
import { prisma } from "@/lib/db";
import { dataDashboard } from "@/lib/laporan/dashboard";
import { tahunNominatif } from "@/lib/laporan/nominatif";
import { NAMA_BULAN, namaBulan } from "@/lib/laporan/periode";
import { singkatSemua } from "@/lib/laporan/singkatUnit";


const HIJAU = "#1d443a";
const EMAS = "#d1ab68";
const MERAH = "#dc2626";

const JENIS = [
  { kode: "DSN", label: "Dosen", judulUtama: "Jabatan fungsional", dimensiUtama: "jabatanDosen" },
  { kode: "TDK", label: "Tendik", judulUtama: "Status kepegawaian", dimensiUtama: "status" },
  { kode: "AKL", label: "Akademisi Luar UM", judulUtama: "Kategori akademisi luar", dimensiUtama: "kategori" },
] as const;

const kotak = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

export default async function RingkasanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [d, daftarTahun] = await Promise.all([dataDashboard(prisma, sp), tahunNominatif(prisma)]);
  const tahunPilihan = (t: number | null) => [...new Set([...daftarTahun, ...(t ? [t] : [])])].sort((a, b) => b - a);
  const tabAwal = sp.tab === "kinerja" ? "kinerja" : "pegawai";
  const kinerja = d.dashboardKinerja;

  const infoData = (nama: string, x: { bulan: number; tahun: number; diunggah: string | null } | null) => (
    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
      {nama}:{" "}
      {x ? (
        <>
          <strong className="font-medium text-slate-800">
            {namaBulan(x.bulan)} {x.tahun}
          </strong>
          {x.diunggah ? <> · diunggah {x.diunggah}</> : null}
        </>
      ) : (
        "belum ada"
      )}
    </span>
  );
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
        <h1 className="text-xl font-semibold text-slate-900">Ringkasan</h1>
        <div className="flex flex-wrap gap-2">
          {infoData("Nominatif", d.nominatifTerakhir)}
          {infoData("Absensi", d.rekapTerakhir)}
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {strip.map((k) =>
          d.bulanTerbaru && d.tahunTerbaru ? (
            <KartuJenis
              key={k.kode}
              label={k.label}
              nilai={k.nilai}
              sebelumnya={d.jumlahPerJenisSebelumnya ? (d.jumlahPerJenisSebelumnya[k.kode] ?? 0) : null}
              ikon={k.ikon}
              redup={k.redup}
              jenis={k.kode}
              bulan={d.bulanTerbaru}
              tahun={d.tahunTerbaru}
            />
          ) : (
            <div key={k.kode} className="flex items-center gap-3 px-4 py-3">
              <span className={k.redup ? "text-slate-400" : "text-sidebar"}>
                <Ikon nama={k.ikon} kelas="h-5 w-5" />
              </span>
              <div>
                <div className="text-xs text-slate-500">{k.label}</div>
                <div className={`text-xl font-semibold leading-tight ${k.redup ? "text-slate-500" : "text-sidebar"}`}>{k.nilai.toLocaleString("id-ID")}</div>
              </div>
            </div>
          )
        )}
      </div>

      <TabUtama
        tabAwal={tabAwal}
        aksiPegawai={
          d.bulanPegawai && d.tahunPegawai ? (
            <FormOtomatis>
              <input type="hidden" name="tab" value="pegawai" />
              <input type="hidden" name="tahun_kinerja" value={d.tahunKinerja} />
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
                  {tahunPilihan(d.tahunPegawai).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </FormOtomatis>
          ) : null
        }
        aksiKinerja={
          <FormOtomatis>
            <input type="hidden" name="tab" value="kinerja" />
            {d.bulanPegawai && d.tahunPegawai && (
              <>
                <input type="hidden" name="bulan_pegawai" value={d.bulanPegawai} />
                <input type="hidden" name="tahun_pegawai" value={d.tahunPegawai} />
              </>
            )}
            <label className="flex items-center gap-1.5 text-sm text-slate-500">
              Tahun
              <select name="tahun_kinerja" defaultValue={d.tahunKinerja} className={kotak}>
                {tahunPilihan(d.tahunKinerja).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </FormOtomatis>
        }
        panelPegawai={
          d.dashboardPegawai && d.bulanPegawai && d.tahunPegawai ? (
            <div className="space-y-4">
              <TabBertingkat
                tab={JENIS.map((j) => {
                  const x = d.dashboardPegawai![j.kode];
                  return {
                    kode: j.kode,
                    label: j.label,
                    isi: (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          {x.kpi.map((k) => {
                            const sar = saringanKpi(j.kode, k, x.chartDistribusiUtama.labels);
                            return sar ? <KartuKpiKlik key={k.label} kpi={k} saringan={sar} bulan={d.bulanPegawai!} tahun={d.tahunPegawai!} /> : <KartuKpi key={k.label} kpi={k} />;
                          })}
                        </div>
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          <GrafikBatang judul={j.judulUtama} labels={x.chartDistribusiUtama.labels} data={x.chartDistribusiUtama.data} warna={HIJAU} detail={{ jenis: j.kode, bulan: d.bulanPegawai!, tahun: d.tahunPegawai!, dimensi: j.dimensiUtama }} />
                          <GrafikBatang judul="Sebaran unit induk (6 terbesar)" labels={singkatSemua(x.chartSebaranUnit.labels)} data={x.chartSebaranUnit.data} warna={EMAS} detail={{ jenis: j.kode, bulan: d.bulanPegawai!, tahun: d.tahunPegawai!, dimensi: "unitInduk", kunci: x.chartSebaranUnit.labels }} />
                          <GrafikBatang judul="Golongan" labels={x.chartGolongan.labels} data={x.chartGolongan.data} warna={HIJAU} detail={{ jenis: j.kode, bulan: d.bulanPegawai!, tahun: d.tahunPegawai!, dimensi: "golongan" }} />
                          <GrafikBatang judul="Pendidikan terakhir" labels={x.chartPendidikan.labels} data={x.chartPendidikan.data} warna={EMAS} detail={{ jenis: j.kode, bulan: d.bulanPegawai!, tahun: d.tahunPegawai!, dimensi: "pendidikan" }} />
                        </div>
                      </>
                    ),
                  };
                })}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Belum ada snapshot Nominatif yang diupload.</div>
          )
        }
        panelKinerja={
          <div className="space-y-4">
            <TabBertingkat
              tab={[
                { kode: "SEMUA", label: "Semua", k: kinerja },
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
                    <GrafikBatang judul={`Total per kategori izin (tahun ${d.tahunKinerja})`} labels={k.chartKategoriIzin.labels} data={k.chartKategoriIzin.data} warna={HIJAU} tinggi={320} detailKinerja={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja, dimensi: "izin", kunci: k.chartKategoriIzin.labels.map((l) => k.chartTren.series.find((s) => s.label === l)?.kode ?? "") }} />
                    <GrafikBatang judul="Unit dengan Tanpa Keterangan (TK) tertinggi" labels={singkatSemua(k.chartUnitTk.labels)} data={k.chartUnitTk.data} warna={MERAH} detailKinerja={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja, dimensi: "unit", kunci: k.chartUnitTk.labels }} />
                    <GrafikTren bulanLabel={k.chartTren.bulanLabel} series={k.chartTren.series} detail={{ jenis: kode as JenisKinerja, tahun: d.tahunKinerja }} />
                  </>
                ),
              }))}
            />
          </div>
        }
      />
    </div>
    </PenyediaPanelDetail>
  );
}
