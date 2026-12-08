// @vitest-environment jsdom
/** Kelompok menu sidebar berupa akordeon: satu kelompok terbuka dalam satu waktu; awalnya kelompok halaman aktif; klik kelompok terbuka melipatnya. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Sidebar } from "@/app/(app)/Sidebar";

const jalur = vi.hoisted(() => ({ nilai: "/nominatif" }));
vi.mock("next/navigation", () => ({ usePathname: () => jalur.nilai }));
vi.mock("next/image", () => ({ default: () => null }));

afterEach(cleanup);

const tampil = () => render(<Sidebar userName="Admin SDM" userEmail="a@b.c" onSignOut={async () => {}} />);
const adaTautan = (href: string) => document.querySelector(`a[href="${href}"]`) !== null;

describe("Sidebar akordeon", () => {
  it("awalnya hanya kelompok halaman aktif yang terbuka; membuka kelompok lain melipat yang sebelumnya; klik lagi melipat", () => {
    jalur.nilai = "/rekap-kehadiran/bulanan"; // kelompok Absensi
    tampil();
    expect(adaTautan("/rekap-kehadiran/upload")).toBe(true);
    expect(adaTautan("/bersihkan")).toBe(false);
    expect(adaTautan("/statistik/dosen")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Statistik/ }));
    expect(adaTautan("/statistik/dosen")).toBe(true);
    expect(adaTautan("/rekap-kehadiran/upload")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Statistik/ }));
    expect(adaTautan("/statistik/dosen")).toBe(false);
    expect(adaTautan("/")).toBe(true); // Ringkasan tanpa kelompok selalu tampil
  });

  it("di Ringkasan (tanpa kelompok aktif) kelompok pertama terbuka", () => {
    jalur.nilai = "/";
    tampil();
    expect(adaTautan("/bersihkan")).toBe(true);
    expect(adaTautan("/rekap-kehadiran/upload")).toBe(false);
  });
});
