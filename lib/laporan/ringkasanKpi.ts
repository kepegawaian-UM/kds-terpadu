import type { Kpi } from "./dashboard";
import type { SaringanRingkasan } from "./ringkasanDetail";

/** Saringan panel detail untuk tiap KPI Dashboard Pegawai (null = angka tanpa padanan daftar pegawai, tidak bisa diklik). */
export function saringanKpi(jenis: string, kpi: Kpi, labelJabatan: string[]): SaringanRingkasan | null {
  const dasar: SaringanRingkasan = { jenis, dasarGrafik: true };
  switch (`${jenis}|${kpi.label}`) {
    case "DSN|Total dosen":
    case "TDK|Total tendik":
      return dasar;
    case "AKL|Total akademisi luar":
      return { jenis };
    case "DSN|Guru besar + lektor kepala": {
      const nama = labelJabatan.filter((l) => /guru besar|lektor kepala/i.test(l));
      return nama.length ? { ...dasar, jabatanDosen: nama } : null;
    }
    case "DSN|Bergelar S3":
      return { ...dasar, pendidikan: "S3" };
    case "DSN|Punya jabatan tambahan":
      return { jenis, punyaJabatanTambahan: true };
    case "TDK|PNS + CPNS":
      return { ...dasar, status: "PNS|CPNS" };
    case "TDK|PPPK":
      return { ...dasar, status: "PPPK" };
    case "TDK|PTT":
      return { ...dasar, status: "PTT" };
    case "AKL|Kategori terbanyak":
      return typeof kpi.value === "string" && kpi.value !== "-" ? { jenis, kategori: kpi.value } : null;
    default:
      return null;
  }
}
