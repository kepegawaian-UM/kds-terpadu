/**
 * Singkatan nama unit induk untuk label grafik (supaya batang tidak tertutup nama panjang). Hanya tampilan: data dan paritas tidak berubah.
 * Nama yang tidak dikenal dikembalikan apa adanya.
 */
const SINGKATAN: Record<string, string> = {
  "Fakultas Ekonomi dan Bisnis": "FEB",
  "Fakultas Ilmu Keolahragaan": "FIK",
  "Fakultas Ilmu Pendidikan": "FIP",
  "Fakultas Ilmu Sosial": "FIS",
  "Fakultas Kedokteran": "FK",
  "Fakultas Matematika dan Ilmu Pengetahuan Alam": "FMIPA",
  "Fakultas Psikologi": "FPsi",
  "Fakultas Sastra": "FS",
  "Fakultas Teknik": "FT",
  "Fakultas Vokasi": "FV",
  "Lembaga Penelitian dan Pengabdian Kepada Masyarakat": "LP2M",
  "Lembaga Pengembangan Pendidikan dan Pembelajaran": "LP3",
};

export const singkatUnit = (nama: string): string => SINGKATAN[nama.trim()] ?? nama;
export const singkatSemua = (labels: string[]): string[] => labels.map(singkatUnit);
