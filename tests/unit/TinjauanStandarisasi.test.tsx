// @vitest-environment jsdom
/** Tinjauan hasil Periksa Standarisasi: peringatan periode menampilkan panel merah dan mengunci tombol Simpan sampai kotak konfirmasi dicentang. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Tinjauan } from "@/components/upload/FormUploadStandarisasi";
import type { RingkasanStandarisasi } from "@/lib/standarisasi/proses";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/app/(app)/standarisasi/actions", () => ({ periksaUploadStandarisasi: async () => ({}), simpanUploadStandarisasi: async () => ({}), batalkanUploadStandarisasi: async () => {} }));

afterEach(cleanup);

const ringkasan = (o: Partial<RingkasanStandarisasi> = {}): RingkasanStandarisasi => ({
  totalBaris: 3022, berhasil: 2904, perluReview: 118, dikecualikan: 0, perAlasan: [], tmtDikoreksi: 0, akanMenimpa: 2448, tidakAdaDiBerkas: 0, pembanding: null, contohBermasalah: [], peringatanPeriode: [], ...o,
});

function Bungkus({ r }: { r: RingkasanStandarisasi }) {
  const [konfirmasi, setKonfirmasi] = useState(false);
  return <Tinjauan r={r} bulan={2} tahun={2026} sibuk={false} konfirmasi={konfirmasi} saatKonfirmasi={setKonfirmasi} saatSimpan={() => {}} saatBatal={() => {}} />;
}

describe("Tinjauan: pengaman bulan", () => {
  it("tanpa peringatan periode: tidak ada panel merah dan Simpan langsung aktif", () => {
    render(<Bungkus r={ringkasan()} />);
    expect(screen.queryByText("Periksa bulan yang dipilih sebelum menyimpan")).toBeNull();
    expect((screen.getByRole("button", { name: "Simpan" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("dengan peringatan: pesan tampil, Simpan terkunci sampai kotak konfirmasi dicentang, bisa dikunci lagi", () => {
    render(<Bungkus r={ringkasan({ peringatanPeriode: [
      { kode: "BulanLebihLama", pesan: "Bulan yang dipilih (Februari 2026) LEBIH LAMA daripada bulan terbaru yang sudah tersimpan (November 2026)." },
      { kode: "IsiBeda", pesan: "Jumlah baris berkas (3022) berbeda 23% dari Nominatif Februari 2026 (2448 baris)." },
    ] })} />);
    expect(screen.getByText("Periksa bulan yang dipilih sebelum menyimpan")).toBeTruthy();
    expect(screen.getByText(/LEBIH LAMA daripada bulan terbaru/)).toBeTruthy();
    expect(screen.getByText(/berbeda 23%/)).toBeTruthy();
    const simpan = screen.getByRole("button", { name: "Simpan" }) as HTMLButtonElement;
    expect(simpan.disabled).toBe(true);
    const kotak = screen.getByRole("checkbox");
    expect(screen.getByText(/Februari 2026 memang benar untuk berkas ini dan 2\.448 baris yang sudah tersimpan boleh digantikan seluruhnya/)).toBeTruthy();
    fireEvent.click(kotak);
    expect(simpan.disabled).toBe(false);
    fireEvent.click(kotak);
    expect(simpan.disabled).toBe(true);
  });

  it("peringatan pada bulan yang belum punya data: teks konfirmasi tidak menyebut baris yang diganti", () => {
    render(<Bungkus r={ringkasan({ akanMenimpa: 0, peringatanPeriode: [{ kode: "BulanLompat", pesan: "Bulan yang dipilih melompat 2 bulan." }] })} />);
    expect(screen.getByText(/memang benar untuk berkas ini\./)).toBeTruthy();
    expect(screen.queryByText(/boleh digantikan seluruhnya/)).toBeNull();
  });
});
