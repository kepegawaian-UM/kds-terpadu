// @vitest-environment jsdom
/** Komponen konfirmasi identitas massal: semua tercentang bawaan, bisa dibuang/dicari, tombol menghitung yang terpilih, konfirmasi sebelum kirim, hasil ditampilkan. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IdentitasBaruMassal } from "@/components/standarisasi/IdentitasBaruMassal";

const aksi = vi.hoisted(() => ({ identitasBaruMassalAksi: vi.fn() }));
const segarkan = vi.hoisted(() => vi.fn());
vi.mock("@/app/(app)/standarisasi/actions", () => aksi);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: segarkan }) }));

beforeEach(() => {
  aksi.identitasBaruMassalAksi.mockReset();
  segarkan.mockReset();
});
afterEach(cleanup);

const bisa = [
  { barisId: "b1", nip: "202610202610111111", nama: "Zebulon Quartz Ashworth" },
  { barisId: "b2", nip: "202610202610222222", nama: "Marcellus Wynterbourne" },
  { barisId: "b3", nip: "202610202610333333", nama: "Prof. Dr. Ng Yu Jin" },
];

describe("IdentitasBaruMassal", () => {
  it("semua tercentang bawaan; tombol menyebut jumlah terpilih; mengosongkan menonaktifkan tombol", () => {
    render(<IdentitasBaruMassal batchId={7} bisa={bisa} jumlahManual={5} />);
    expect(screen.getByRole("button", { name: "Tetapkan 3 orang sebagai pegawai baru" })).toBeTruthy();
    expect(screen.getByText("Dipilih 3 dari 3")).toBeTruthy();
    expect(screen.getByText(/5 nama lain mirip orang lama atau kembar/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Pilih Marcellus Wynterbourne"));
    expect(screen.getByRole("button", { name: "Tetapkan 2 orang sebagai pegawai baru" })).toBeTruthy();
    fireEvent.click(screen.getByText("Kosongkan"));
    expect((screen.getByRole("button", { name: "Tetapkan 0 orang sebagai pegawai baru" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("Pilih semua"));
    expect(screen.getByText("Dipilih 3 dari 3")).toBeTruthy();
  });

  it("pencarian menyaring daftar tanpa mengubah pilihan", () => {
    render(<IdentitasBaruMassal batchId={7} bisa={bisa} jumlahManual={0} />);
    fireEvent.change(screen.getByLabelText("Cari nama atau NIP"), { target: { value: "wynter" } });
    expect(screen.queryByLabelText("Pilih Zebulon Quartz Ashworth")).toBeNull();
    expect(screen.getByLabelText("Pilih Marcellus Wynterbourne")).toBeTruthy();
    expect(screen.getByText("Dipilih 3 dari 3")).toBeTruthy();
  });

  it("konfirmasi dibatalkan: tidak ada yang dikirim", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<IdentitasBaruMassal batchId={7} bisa={bisa} jumlahManual={0} />);
    fireEvent.click(screen.getByRole("button", { name: /Tetapkan 3 orang/ }));
    expect(aksi.identitasBaruMassalAksi).not.toHaveBeenCalled();
  });

  it("dikonfirmasi: mengirim id terpilih ke batch yang benar, menampilkan hasil, dan menyegarkan halaman", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    aksi.identitasBaruMassalAksi.mockResolvedValue({ ok: true, hasil: { diselesaikan: 1, perluLanjutan: 1, dilewati: 0 } });
    render(<IdentitasBaruMassal batchId={7} bisa={bisa} jumlahManual={0} />);
    fireEvent.click(screen.getByLabelText("Pilih Prof. Dr. Ng Yu Jin")); // dibuang
    fireEvent.click(screen.getByRole("button", { name: "Tetapkan 2 orang sebagai pegawai baru" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("1 orang selesai dan masuk Nominatif."));
    expect(aksi.identitasBaruMassalAksi).toHaveBeenCalledWith(7, ["b1", "b2"]);
    expect(screen.getByRole("status").textContent).toContain("1 orang identitasnya sudah ditetapkan tetapi masih punya masalah lain");
    expect(segarkan).toHaveBeenCalled();
  });

  it("galat dari server ditampilkan sebagai peringatan dan halaman tidak disegarkan", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    aksi.identitasBaruMassalAksi.mockResolvedValue({ ok: false, error: "Sesi login sudah habis, silakan masuk ulang." });
    render(<IdentitasBaruMassal batchId={7} bisa={bisa} jumlahManual={0} />);
    fireEvent.click(screen.getByRole("button", { name: /Tetapkan 3 orang/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Sesi login sudah habis"));
    expect(segarkan).not.toHaveBeenCalled();
  });

  it("tanpa kandidat: tidak menampilkan apa pun", () => {
    const { container } = render(<IdentitasBaruMassal batchId={7} bisa={[]} jumlahManual={3} />);
    expect(container.innerHTML).toBe("");
  });
});
