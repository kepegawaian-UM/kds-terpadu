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
vi.mock("@/app/(app)/ringkasanAksi", () => ({ detailRingkasanAksi: aksi }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { GrafikBatang } from "@/components/dashboard/GrafikBatang";
import { KartuJenis, PenyediaPanelDetail, selisih } from "@/components/dashboard/PanelDetail";

afterEach(() => {
  cleanup();
  aksi.mockReset();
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
});
