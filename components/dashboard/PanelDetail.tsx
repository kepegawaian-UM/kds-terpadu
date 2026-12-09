"use client";

import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { Ikon } from "@/components/dashboard/KartuKpi";
import type { Kpi } from "@/lib/laporan/dashboard";
import { detailKinerjaAksi, detailRingkasanAksi } from "@/app/(app)/ringkasanAksi";
import type { DetailKinerja } from "@/lib/laporan/kinerjaDetail";
import { type DetailRingkasan, labelSaringan, type SaringanRingkasan } from "@/lib/laporan/ringkasanDetail";

import { KonteksDetail, type PermintaanDetail, useBukaDetail } from "./KonteksDetail";

type Keadaan = { jenis: "tutup" } | { jenis: "muat"; judul: string } | { jenis: "galat"; pesan: string } | { jenis: "isi"; detail: DetailRingkasan } | { jenis: "isiKinerja"; detail: DetailKinerja };

const angka = (n: number) => n.toLocaleString("id-ID");

export function selisih(total: number, sebelumnya: number | null) {
  if (sebelumnya === null) return null;
  const d = total - sebelumnya;
  return { d, teks: d === 0 ? "sama dengan bulan lalu" : `${d > 0 ? "▲" : "▼"} ${angka(Math.abs(d))} dari bulan lalu`, kelas: d === 0 ? "text-slate-500" : d > 0 ? "text-emerald-700" : "text-red-700" };
}

/** Penyedia + panel samping: klik kartu/batang meluncurkan ringkasan dan 10 pegawai pertama, dengan tombol ke daftar lengkap. */
export function PenyediaPanelDetail({ children }: { children: ReactNode }) {
  const [k, setK] = useState<Keadaan>({ jenis: "tutup" });
  const tutupRef = useRef<HTMLButtonElement>(null);
  const urutan = useRef(0);

  const buka = useCallback((p: PermintaanDetail) => {
    const no = ++urutan.current;
    const gagal = () => no === urutan.current && setK({ jenis: "galat", pesan: "Gagal memuat detail. Coba lagi." });
    if (p.tipe === "kinerja") {
      setK({ jenis: "muat", judul: "Memuat…" });
      detailKinerjaAksi(p)
        .then((h) => {
          if (no !== urutan.current) return;
          setK(h.ok ? { jenis: "isiKinerja", detail: h.detail } : { jenis: "galat", pesan: h.error });
        })
        .catch(gagal);
      return;
    }
    setK({ jenis: "muat", judul: labelSaringan(p.saringan) });
    detailRingkasanAksi(p)
      .then((h) => {
        if (no !== urutan.current) return; // permintaan lebih baru sudah menggantikan
        setK(h.ok ? { jenis: "isi", detail: h.detail } : { jenis: "galat", pesan: h.error });
      })
      .catch(gagal);
  }, []);
  const tutup = useCallback(() => {
    urutan.current++;
    setK({ jenis: "tutup" });
  }, []);

  useEffect(() => {
    if (k.jenis === "tutup") return;
    const tekan = (e: KeyboardEvent) => e.key === "Escape" && tutup();
    window.addEventListener("keydown", tekan);
    tutupRef.current?.focus();
    return () => window.removeEventListener("keydown", tekan);
  }, [k.jenis, tutup]);

  const terbuka = k.jenis !== "tutup";
  return (
    <KonteksDetail.Provider value={buka}>
      {children}
      <div className={`tanpa-cetak fixed inset-0 z-40 transition-opacity duration-200 ${terbuka ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={!terbuka}>
        <div className="absolute inset-0 bg-slate-900/30" onClick={tutup} />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Detail"
          className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-white shadow-xl transition-transform duration-200 ${terbuka ? "translate-x-0" : "translate-x-full"}`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{k.jenis === "isi" || k.jenis === "isiKinerja" ? k.detail.judul : k.jenis === "muat" ? k.judul : "Detail"}</h2>
              {(k.jenis === "isi" || k.jenis === "isiKinerja") && <div className="text-xs text-slate-500">{k.detail.periode}</div>}
            </div>
            <button ref={tutupRef} type="button" onClick={tutup} aria-label="Tutup" className="rounded-md px-2 py-1 text-lg leading-none text-slate-500 hover:bg-slate-100">
              ×
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {k.jenis === "muat" && <p role="status" className="text-sm text-slate-500">Memuat…</p>}
            {k.jenis === "galat" && <p role="alert" className="text-sm text-red-700">{k.pesan}</p>}
            {k.jenis === "isi" && <IsiDetail d={k.detail} />}
            {k.jenis === "isiKinerja" && <IsiKinerja d={k.detail} />}
          </div>
        </aside>
      </div>
    </KonteksDetail.Provider>
  );
}

function IsiDetail({ d }: { d: DetailRingkasan }) {
  const s = selisih(d.total, d.sebelumnya);
  return (
    <>
      <div>
        <div className="text-3xl font-semibold text-sidebar">{angka(d.total)}</div>
        {s && <div className={`text-xs ${s.kelas}`}>{s.teks}</div>}
      </div>
      {d.rincian.map((r) => {
        const maks = Math.max(...r.baris.map((b) => b.jumlah), 1);
        return (
          <section key={r.judul}>
            <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{r.judul}</h3>
            <ul className="space-y-1">
              {r.baris.map((b) => (
                <li key={b.label} className="flex items-center gap-2 text-sm">
                  <span className="w-40 shrink-0 truncate text-slate-700" title={b.label}>{b.label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                    <span className="block h-full rounded bg-sidebar/70" style={{ width: `${(b.jumlah / maks) * 100}%` }} />
                  </span>
                  <span className="w-10 text-right tabular-nums text-slate-600">{angka(b.jumlah)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section>
        <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Pegawai (urut nama)</h3>
        <ul className="divide-y divide-slate-100 text-sm">
          {d.contoh.map((c) => (
            <li key={c.id}>
              <Link href={`/nominatif/${c.id}`} className="block py-1.5 hover:bg-slate-50">
                <span className="text-slate-900">{c.nama}</span>
                <span className="block text-xs text-slate-500">{c.nip} · {c.unit}</span>
              </Link>
            </li>
          ))}
        </ul>
        {d.total > d.contoh.length && <p className="mt-1 text-xs text-slate-500">{d.contoh.length} dari {angka(d.total)} pegawai.</p>}
      </section>
      <Link href={d.urlDaftar} className="block rounded-md bg-sidebar px-3 py-2 text-center text-sm font-medium text-white hover:opacity-90">
        Buka daftar lengkap
      </Link>
    </>
  );
}

/** Kartu jumlah per jenis pegawai pada strip Ringkasan: bisa diklik untuk membuka panel detail, lengkap dengan selisih dari bulan lalu. */
export function KartuJenis({
  label, nilai, sebelumnya, ikon, redup, jenis, bulan, tahun,
}: {
  label: string; nilai: number; sebelumnya: number | null; ikon: string; redup: boolean; jenis: string; bulan: number; tahun: number;
}) {
  const buka = useBukaDetail();
  const s = selisih(nilai, sebelumnya);
  return (
    <button
      type="button"
      onClick={() => buka?.({ saringan: { jenis }, bulan, tahun })}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
      aria-label={`Lihat detail ${label}`}
    >
      <span className={redup ? "text-slate-400" : "text-sidebar"}>
        <Ikon nama={ikon} kelas="h-5 w-5" />
      </span>
      <span>
        <span className="block text-xs text-slate-500">{label}</span>
        <span className={`block text-xl font-semibold leading-tight ${redup ? "text-slate-500" : "text-sidebar"}`}>{angka(nilai)}</span>
        {s && <span className={`block text-xs ${s.d === 0 ? "text-slate-400" : s.kelas}`}>{s.d === 0 ? "tetap" : s.teks.replace(" dari bulan lalu", "")}</span>}
      </span>
    </button>
  );
}

/** Kotak KPI yang bisa diklik: membuka panel detail untuk pegawai yang dihitung oleh angka itu. */
export function KartuKpiKlik({ kpi, saringan, bulan, tahun, permintaan }: { kpi: Kpi; saringan?: SaringanRingkasan; bulan?: number; tahun?: number; permintaan?: PermintaanDetail }) {
  const buka = useBukaDetail();
  const nilai = typeof kpi.value === "number" ? kpi.value.toLocaleString("id-ID") : kpi.value;
  return (
    <button
      type="button"
      onClick={() => buka?.(permintaan ?? { saringan: { ...saringan!, keterangan: saringan!.keterangan ?? kpi.label }, bulan: bulan!, tahun: tahun! })}
      className="rounded-lg bg-slate-50 px-3 py-2 text-left transition-colors hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none"
      aria-label={`Lihat detail ${kpi.label}`}
    >
      <div className="text-xs text-slate-500">{kpi.label}</div>
      <div className={`${kpi.teks ? "text-sm" : "text-lg"} font-semibold leading-tight text-slate-900`}>
        {nilai}
        {kpi.suffix ?? ""}
      </div>
    </button>
  );
}

function IsiKinerja({ d }: { d: DetailKinerja }) {
  return (
    <>
      <div>
        <div className="text-3xl font-semibold text-sidebar">
          {angka(d.total)} <span className="text-base font-normal text-slate-500">hari</span>
        </div>
        <div className="text-xs text-slate-500">{angka(d.pegawaiBernilai)} pegawai</div>
      </div>
      {d.rincian.map((r) => {
        const maks = Math.max(...r.baris.map((b) => b.jumlah), 1);
        return (
          <section key={r.judul}>
            <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{r.judul}</h3>
            <ul className="space-y-1">
              {r.baris.map((b) => (
                <li key={b.label} className="flex items-center gap-2 text-sm">
                  <span className="w-40 shrink-0 truncate text-slate-700" title={b.label}>{b.label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                    <span className="block h-full rounded bg-red-500/70" style={{ width: `${(b.jumlah / maks) * 100}%` }} />
                  </span>
                  <span className="w-10 text-right tabular-nums text-slate-600">{angka(b.jumlah)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {d.contoh.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Terbanyak</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {d.contoh.map((c) => (
              <li key={c.id}>
                <Link href={`/nominatif/${c.id}`} className="flex items-center justify-between gap-3 py-1.5 hover:bg-slate-50">
                  <span>
                    <span className="text-slate-900">{c.nama}</span>
                    <span className="block text-xs text-slate-500">{c.nip} · {c.unit}</span>
                  </span>
                  <span className="tabular-nums text-slate-700">{angka(c.jumlah)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {d.pegawaiBernilai > d.contoh.length && <p className="mt-1 text-xs text-slate-500">{d.contoh.length} dari {angka(d.pegawaiBernilai)} pegawai.</p>}
        </section>
      )}
      <Link href={d.urlDaftar} className="block rounded-md bg-sidebar px-3 py-2 text-center text-sm font-medium text-white hover:opacity-90">
        {d.labelUrl}
      </Link>
    </>
  );
}
