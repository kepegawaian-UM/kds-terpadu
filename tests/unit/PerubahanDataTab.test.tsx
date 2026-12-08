// @vitest-environment jsdom
/** Tab Perubahan Data: ringkasan per bidang bisa diklik, saringan unit induk/pencarian/hanya-turun, dan penanda Perlu dicek. */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PerubahanDataTab } from "@/components/standarisasi/PerubahanDataTab";
import type { PerubahanPegawai } from "@/lib/domain/perubahanData";

afterEach(cleanup);

const data: PerubahanPegawai[] = [
  { nip: "111", nama: "Ani", jenisPegawai: "Dosen", unit: "Departemen A", unitInduk: "Fakultas Satu", unitIndukKode: "UI-1", perubahan: [{ bidang: "Golongan/pangkat", jenis: "Naik", dari: "III/b", ke: "III/c", mundur: false }] },
  { nip: "222", nama: "Budi", jenisPegawai: "Dosen", unit: "Departemen B", unitInduk: "Fakultas Dua", unitIndukKode: "UI-2", perubahan: [
    { bidang: "Pendidikan terakhir", jenis: "Turun", dari: "S3", ke: "S2", mundur: true },
    { bidang: "Unit kerja", jenis: "Berubah", dari: "Departemen X", ke: "Departemen B", mundur: false },
  ] },
  { nip: "333", nama: "Citra", jenisPegawai: "Tendik", unit: "Biro C", unitInduk: "Fakultas Satu", unitIndukKode: "UI-1", perubahan: [{ bidang: "Jabatan tambahan", jenis: "Baru", dari: "-", ke: "Ketua Prodi - Fisika", mundur: false }] },
];

const namaTampil = () => screen.queryAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent!.replace(/\d{3}$/, ""));

describe("PerubahanDataTab", () => {
  it("menampilkan ringkasan per bidang (hanya yang punya perubahan) dan semua pegawai", () => {
    render(<PerubahanDataTab data={data} />);
    const tombol = screen.getAllByRole("button").map((b) => b.textContent!).filter((t) => /: \d+$/.test(t)); // tombol urut (Nama, dst.) tidak dihitung
    expect(tombol).toEqual(["Golongan/pangkat: 1", "Pendidikan terakhir: 1", "Unit kerja: 1", "Jabatan tambahan: 1"]);
    expect(namaTampil()).toEqual(["Ani", "Budi", "Citra"]);
    expect(screen.getByText("Perlu dicek")).toBeTruthy(); // hanya Budi (pendidikan turun)
    expect(screen.getByText("3 dari 3 pegawai")).toBeTruthy();
  });

  it("klik bidang menyaring orang dan hanya menampilkan perubahan pada bidang itu", () => {
    render(<PerubahanDataTab data={data} />);
    fireEvent.click(screen.getByRole("button", { name: "Unit kerja: 1" }));
    expect(namaTampil()).toEqual(["Budi"]);
    expect(screen.queryByText("Pendidikan terakhir")).toBeNull(); // perubahan lain milik Budi disembunyikan selama saringan bidang aktif
    fireEvent.click(screen.getByRole("button", { name: "Unit kerja: 1" })); // klik lagi = lepas saringan
    expect(namaTampil()).toEqual(["Ani", "Budi", "Citra"]);
  });

  it("saringan hanya yang turun, unit induk, dan pencarian NIP/nama bekerja bersama", () => {
    render(<PerubahanDataTab data={data} />);
    fireEvent.click(screen.getByLabelText(/Hanya yang turun/));
    expect(namaTampil()).toEqual(["Budi"]);
    fireEvent.click(screen.getByLabelText(/Hanya yang turun/));

    fireEvent.change(screen.getByLabelText("Unit Induk"), { target: { value: "UI-1" } });
    expect(namaTampil()).toEqual(["Ani", "Citra"]);
    fireEvent.change(screen.getByLabelText("Cari NIP atau nama"), { target: { value: "cit" } });
    expect(namaTampil()).toEqual(["Citra"]);
    fireEvent.change(screen.getByLabelText("Cari NIP atau nama"), { target: { value: "222" } });
    expect(screen.getByText("Tidak ada yang cocok dengan saringan ini.")).toBeTruthy();
  });

  it("tanpa perubahan: pesan kosong, tanpa tabel", () => {
    render(<PerubahanDataTab data={[]} />);
    expect(screen.getByText(/Tidak ada perubahan data/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
