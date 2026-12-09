// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

type Cfg = { options: { onClick?: (e: unknown, aktif: { index: number }[]) => void } };
const instansi = vi.hoisted(() => [] as { config: Cfg }[]);
vi.mock("chart.js/auto", () => ({
  default: class {
    config: Cfg;
    constructor(_el: unknown, cfg: Cfg) {
      this.config = cfg;
      instansi.push(this);
    }
    destroy() {}
  },
}));
const aksi = vi.hoisted(() => vi.fn());
const aksiKinerja = vi.hoisted(() => vi.fn());
vi.mock("@/app/(app)/ringkasanAksi", () => ({ detailRingkasanAksi: aksi, detailKinerjaAksi: aksiKinerja }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { GrafikBatang } from "@/components/dashboard/GrafikBatang";
import { GrafikTren } from "@/components/dashboard/GrafikTren";
import { KartuJenis, PenyediaPanelDetail } from "@/components/dashboard/PanelDetail";
import { selisih } from "@/lib/laporan/selisih";

afterEach(() => {
  cleanup();
  aksi.mockReset();
  aksiKinerja.mockReset();
  instansi.length = 0;
});

const detail = {
  judul: "Dosen · Fakultas Teknik", periode: "Desember 2026", total: 12, sebelumnya: 10,
  rincian: [{ judul: "Status kepegawaian", baris: [{ label: "PNS", jumlah: 12 }] }],
  contoh: [{ id: 7, nip: "900000000000000001", nama: "Ani", unit: "Departemen A" }],
  urlDaftar: "/nominatif?bulan=12&tahun=2026&jenis=DSN&unit_induk=Fakultas+Teknik",
};

describe("selisih", () => {
  it("naik, turun, sama, dan tanpa pembanding", () => {
    expect(selisih(12, 10)).toMatchObject({ d: 2, teks: "▲ 2 dari bulan lalu" });
    expect(selisih(8, 10)).toMatchObject({ d: -2, teks: "▼ 2 dari bulan lalu" });
    expect(selisih(5, 5)!.d).toBe(0);
    expect(selisih(5, null)).toBeNull();
  });
});

describe("panel detail Ringkasan", () => {
  it("klik kartu memuat detail jenis itu, menampilkan isi dan tombol ke daftar lengkap, lalu bisa ditutup", async () => {
    aksi.mockResolvedValue({ ok: true, detail });
    render(
      <PenyediaPanelDetail>
        <KartuJenis label="Dosen" nilai={12} sebelumnya={10} ikon="school" redup={false} jenis="DSN" bulan={12} tahun={2026} />
      </PenyediaPanelDetail>
    );
    expect(screen.getByText("▲ 2")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Lihat detail Dosen" }));
    expect(aksi).toHaveBeenCalledWith({ saringan: { jenis: "DSN" }, bulan: 12, tahun: 2026 });
    await waitFor(() => expect(screen.getByText("Dosen · Fakultas Teknik")).toBeTruthy());
    expect(screen.getByText("Ani")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Buka daftar lengkap" }).getAttribute("href")).toBe(detail.urlDaftar);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { hidden: true }).closest("div")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("klik batang grafik membuka detail dengan nama unit induk LENGKAP (bukan label singkat)", async () => {
    aksi.mockResolvedValue({ ok: true, detail });
    render(
      <PenyediaPanelDetail>
        <GrafikBatang judul="Sebaran" labels={["FT"]} data={[12]} warna="#000" detail={{ jenis: "DSN", bulan: 12, tahun: 2026, dimensi: "unitInduk", kunci: ["Fakultas Teknik"] }} />
      </PenyediaPanelDetail>
    );
    expect(screen.getByText(/klik batang untuk detail/)).toBeTruthy();
    instansi[0].config.options.onClick!({}, [{ index: 0 }]);
    await waitFor(() => expect(aksi).toHaveBeenCalledWith({ saringan: { jenis: "DSN", dasarGrafik: true, unitInduk: "Fakultas Teknik" }, bulan: 12, tahun: 2026 }));
  });

  it("galat dari server ditampilkan sebagai peringatan", async () => {
    aksi.mockResolvedValue({ ok: false, error: "Sesi login sudah habis, silakan masuk ulang." });
    render(
      <PenyediaPanelDetail>
        <KartuJenis label="Tendik" nilai={3} sebelumnya={null} ikon="briefcase" redup={false} jenis="TDK" bulan={12} tahun={2026} />
      </PenyediaPanelDetail>
    );
    await userEvent.click(screen.getByRole("button", { name: "Lihat detail Tendik" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Sesi login sudah habis"));
  });

  it("grafik tanpa penyedia/detail tidak menampilkan petunjuk klik", () => {
    render(<GrafikBatang judul="Golongan" labels={["III/a"]} data={[1]} warna="#000" />);
    expect(screen.queryByText(/klik batang/)).toBeNull();
  });

  it("Kinerja: klik batang unit/izin dan titik tren membuka panel kinerja dengan fokus yang benar", async () => {
    aksiKinerja.mockResolvedValue({
      ok: true,
      detail: { judul: "Fakultas Teknik · TK", periode: "Dosen + Tendik · 2026", total: 40, pegawaiBernilai: 5, rincian: [], contoh: [{ id: 3, nip: "900000000000000009", nama: "Budi", unit: "Dept B", jumlah: 12 }], urlDaftar: "/rekap-kehadiran/tahunan?tahun=2026", labelUrl: "Buka Absensi Tahunan" },
    });
    render(
      <PenyediaPanelDetail>
        <GrafikBatang judul="Unit TK" labels={["FT"]} data={[40]} warna="#000" detailKinerja={{ jenis: "SEMUA", tahun: 2026, dimensi: "unit", kunci: ["Fakultas Teknik"] }} />
        <GrafikBatang judul="Izin" labels={["Sakit"]} data={[9]} warna="#000" detailKinerja={{ jenis: "DSN", tahun: 2026, dimensi: "izin", kunci: ["S"] }} />
        <GrafikTren bulanLabel={["Januari", "Februari"]} series={[{ kode: "TK", label: "TK", data: [1, 2], default: true }]} detail={{ jenis: "TDK", tahun: 2026 }} />
      </PenyediaPanelDetail>
    );
    instansi[0].config.options.onClick!({}, [{ index: 0 }]);
    await waitFor(() => expect(aksiKinerja).toHaveBeenCalledWith({ tipe: "kinerja", jenis: "SEMUA", tahun: 2026, fokus: { tipe: "unit", unitInduk: "Fakultas Teknik" } }));
    await waitFor(() => expect(screen.getByText("Budi")).toBeTruthy());
    expect(screen.getByRole("link", { name: "Buka Absensi Tahunan" }).getAttribute("href")).toBe("/rekap-kehadiran/tahunan?tahun=2026");
    instansi[1].config.options.onClick!({}, [{ index: 0 }]);
    await waitFor(() => expect(aksiKinerja).toHaveBeenLastCalledWith({ tipe: "kinerja", jenis: "DSN", tahun: 2026, fokus: { tipe: "izin", kode: "S" } }));
    (instansi[2].config.options as { onClick?: (e: unknown, a: { datasetIndex: number; index: number }[]) => void }).onClick!({}, [{ datasetIndex: 0, index: 1 }]);
    await waitFor(() => expect(aksiKinerja).toHaveBeenLastCalledWith({ tipe: "kinerja", jenis: "TDK", tahun: 2026, fokus: { tipe: "tren", kode: "TK", bulan: 2 } }));
  });
});
