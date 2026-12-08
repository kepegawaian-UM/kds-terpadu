"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { APLIKASI_LAIN } from "@/lib/aplikasiLain";

type NavItem = { href: string; label: string; ikon: string; exact?: boolean };

/** Ikon garis 24x24 (path SVG) per menu; dipakai di ubin menu. */
const IKON = {
  ringkasan: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  bersihkan: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4",
  standarisasi: "M12 3l9 5-9 5-9-5z M3 13l9 5 9-5",
  bandingkan: "M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4",
  unggah: "M12 16V4M7 9l5-5 5 5M4 20h16",
  koreksi: "M4 20h4L19 9l-4-4L4 16z M13 7l4 4",
  belum: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2",
  daftar: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  kalender: "M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M4 10h16M9 3v4M15 3v4",
  grafik: "M5 20V10M12 20V4M19 20v-7",
  orang: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 4-6 8-6s8 2 8 6",
  dosen: "M12 4L2 9l10 5 10-5z M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5",
  tendik: "M4 8h16v11H4z M9 8V5h6v3 M4 13h16",
  orangCek: "M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-6 7-6 M15 17l2 2 4-4",
  status: "M3 12h4l3-8 4 16 3-8h4",
} as const;

// Urutan mengikuti alur kerja bulanan: masukkan data -> periksa -> laporan. Yang jarang dipakai ada di bawah.
const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  { label: "", items: [{ href: "/", label: "Ringkasan", ikon: IKON.ringkasan, exact: true }] },
  {
    label: "1. Masukkan data bulan baru",
    items: [
      { href: "/bersihkan", label: "Bersihkan Berkas", ikon: IKON.bersihkan },
      { href: "/standarisasi", label: "Standarisasi", ikon: IKON.standarisasi },
      { href: "/bandingkan", label: "Bandingkan Batch", ikon: IKON.bandingkan },
      { href: "/rekap-kehadiran/upload", label: "Upload Absensi", ikon: IKON.unggah },
      { href: "/koreksi-rekap", label: "Koreksi Absensi", ikon: IKON.koreksi },
    ],
  },
  {
    label: "2. Periksa hasilnya",
    items: [
      { href: "/rekap-kehadiran/belum-upload", label: "Belum Ada Absensi", ikon: IKON.belum },
      { href: "/nominatif", label: "Nominatif", ikon: IKON.daftar },
      { href: "/rekap-kehadiran/bulanan", label: "Absensi Bulanan", ikon: IKON.kalender },
    ],
  },
  {
    label: "3. Laporan",
    items: [
      { href: "/rekap-kehadiran/tahunan", label: "Absensi Tahunan", ikon: IKON.grafik },
      { href: "/rekap-kehadiran/individual", label: "Absensi Pegawai", ikon: IKON.orang },
      { href: "/statistik/dosen", label: "Statistik Dosen", ikon: IKON.dosen },
      { href: "/statistik/tendik", label: "Statistik Tendik", ikon: IKON.tendik },
    ],
  },
  {
    label: "Jarang dipakai",
    items: [
      { href: "/koreksi-pegawai", label: "Koreksi Pegawai", ikon: IKON.orangCek },
      { href: "/status", label: "Status Sistem", ikon: IKON.status },
    ],
  },
];

const SEMUA_HREF = NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.href));

/** Yang menyala hanya alamat paling spesifik (mis. /nominatif/upload tidak ikut menyalakan /nominatif). */
function itemAktif(item: NavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href) && !SEMUA_HREF.some((h) => h.length > item.href.length && h !== "/" && pathname.startsWith(h));
}

/** Label kelompok yang berisi halaman aktif (kelompok tanpa label tidak dihitung); kosong bila tidak ada. */
const kelompokAktif = (pathname: string) => NAV_SECTIONS.find((sec) => sec.label && sec.items.some((i) => itemAktif(i, pathname)))?.label ?? "";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? parts[1]?.[0] ?? "" : "";
  return (first + second).toUpperCase() || "A";
}

export function Sidebar({
  userName,
  userEmail,
  onSignOut,
}: {
  userName: string;
  userEmail: string;
  onSignOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  // Di layar sempit (< lg) sidebar menjadi laci yang dibuka lewat tombol di bilah atas; di lg ke atas selalu tampil.
  const [terbuka, setTerbuka] = useState(false);
  const [jalurSebelumnya, setJalurSebelumnya] = useState(pathname);
  if (jalurSebelumnya !== pathname) {
    // Pindah halaman: tutup laci (disesuaikan saat render, bukan di effect).
    setJalurSebelumnya(pathname);
    setTerbuka(false);
  }

  // Kelompok menu berupa akordeon: membuka satu kelompok otomatis melipat yang lain. Awalnya yang terbuka kelompok berisi halaman aktif;
  // pindah halaman membuka kelompok halaman barunya (disesuaikan saat render, bukan di effect).
  const [dibuka, setDibuka] = useState(() => kelompokAktif(pathname) || NAV_SECTIONS.find((sec) => sec.label)?.label || "");
  const [jalurKelompok, setJalurKelompok] = useState(pathname);
  if (jalurKelompok !== pathname) {
    setJalurKelompok(pathname);
    const baru = kelompokAktif(pathname);
    if (baru) setDibuka(baru);
  }
  const ubahKelompok = (label: string) => setDibuka((sekarang) => (sekarang === label ? "" : label));

  useEffect(() => {
    if (!terbuka) return;
    const tutupDenganEsc = (e: KeyboardEvent) => e.key === "Escape" && setTerbuka(false);
    window.addEventListener("keydown", tutupDenganEsc);
    return () => window.removeEventListener("keydown", tutupDenganEsc);
  }, [terbuka]);

  return (
    <>
      <div className="tanpa-cetak fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-3 bg-sidebar px-3 text-white lg:hidden">
        <button
          type="button"
          onClick={() => setTerbuka(true)}
          aria-label="Buka menu"
          aria-expanded={terbuka}
          aria-controls="menu-samping"
          className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-sidebar-lighter"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <span className="truncate text-sm font-bold">KDS Terpadu</span>
      </div>
      {terbuka && <div className="tanpa-cetak fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setTerbuka(false)} aria-hidden="true" />}
    <aside
      id="menu-samping"
      className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-sidebar text-white transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0 ${
        terbuka ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white p-1">
          <Image src="/logo.png" alt="Logo KDS SDM" width={40} height={40} className="h-full w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">KDS Terpadu</p>
          <p className="truncate text-xs leading-tight text-sidebar-muted">SDM Universitas Negeri Malang</p>
        </div>
        <button
          type="button"
          onClick={() => setTerbuka(false)}
          aria-label="Tutup menu"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-sidebar-lighter lg:hidden"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-2">
        {NAV_SECTIONS.map((section) => {
          const buka = !section.label || dibuka === section.label;
          return (
            <div key={section.label || "atas"}>
              {section.label && (
                <button
                  type="button"
                  onClick={() => ubahKelompok(section.label)}
                  aria-expanded={buka}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-semibold tracking-wider text-sidebar-muted transition-colors hover:bg-sidebar-lighter hover:text-white"
                >
                  <span>{section.label}</span>
                  <span aria-hidden="true" className={`transition-transform ${buka ? "" : "-rotate-90"}`}>▾</span>
                </button>
              )}
              {buka && (
                <ul className={`grid gap-2 ${section.label ? "mt-1.5 grid-cols-2" : "grid-cols-1"}`}>
                  {section.items.map((item) => {
                    const active = itemAktif(item, pathname);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`flex h-full min-h-[3.25rem] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-center text-xs leading-tight ${section.label ? "flex-col" : "flex-row gap-2.5"} transition-colors ${
                            active
                              ? "border-sidebar-muted/40 bg-sidebar-active font-medium text-white"
                              : "border-sidebar-lighter text-sidebar-muted hover:bg-sidebar-lighter hover:text-white"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d={item.ikon} />
                          </svg>
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
        <div className="space-y-2 pt-1">
          {APLIKASI_LAIN.length > 0 && (
            <details className="group rounded-2xl border border-sidebar-lighter text-sm text-sidebar-muted">
              <summary className="flex cursor-pointer list-none items-center justify-between rounded-full px-3 py-2 transition-colors hover:bg-sidebar-lighter hover:text-white [&::-webkit-details-marker]:hidden">
                <span>Aplikasi lain</span>
                <span aria-hidden="true" className="transition-transform group-open:rotate-180">▾</span>
              </summary>
              <ul className="space-y-1 px-1 pb-2" aria-label="Aplikasi lain">
                {APLIKASI_LAIN.map((app) => (
                  <li key={app.url}>
                    <a
                      href={app.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-sm transition-colors hover:bg-sidebar-lighter hover:text-white"
                    >
                      <span className="truncate">{app.nama}</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <a
            href="/panduan/index.html"
            target="_blank"
            rel="noopener"
            className="flex items-center justify-between rounded-full border border-sidebar-lighter px-3 py-2 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-lighter hover:text-white"
          >
            <span>Panduan</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </nav>

      <div className="border-t border-sidebar-lighter px-4 py-4">
        <Link href="/akun" title="Pengaturan akun dan kata sandi" className="-m-2 flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-sidebar-lighter">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-green text-xs font-semibold text-white">
            {initialsOf(userName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{userName}</p>
            <p className="truncate text-xs text-sidebar-muted">{userEmail}</p>
          </div>
        </Link>
        <form action={onSignOut} className="mt-3">
          <button
            type="submit"
            className="w-full rounded-md border border-sidebar-lighter px-3 py-1.5 text-xs text-sidebar-muted transition-colors hover:bg-sidebar-lighter hover:text-white"
          >
            Keluar
          </button>
        </form>
      </div>
    </aside>
    </>
  );
}
