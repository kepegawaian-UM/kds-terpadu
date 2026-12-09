// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Sparkline } from "@/components/dashboard/Sparkline";
import { hitungSparkline } from "@/lib/laporan/sparkline";

afterEach(cleanup);

describe("hitungSparkline", () => {
  it("kurang dari 2 titik tidak digambar", () => {
    expect(hitungSparkline([])).toBeNull();
    expect(hitungSparkline([{ label: "Jan", nilai: 5 }])).toBeNull();
  });

  it("naik = y titik akhir lebih kecil (lebih tinggi di layar) dari titik awal; titik di dalam kotak", () => {
    const s = hitungSparkline([{ label: "Jan 2026", nilai: 1020 }, { label: "Feb 2026", nilai: 1030 }, { label: "Mar 2026", nilai: 1052 }])!;
    expect(s.pts[2].y).toBeLessThan(s.pts[0].y);
    for (const p of s.pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(72);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(22);
    }
    expect(s.teks).toBe("Jan 2026 1.020 → Mar 2026 1.052");
  });

  it("semua nilai sama: garis datar di tengah, tanpa pembagian dengan nol", () => {
    const s = hitungSparkline([{ label: "a", nilai: 7 }, { label: "b", nilai: 7 }, { label: "c", nilai: 7 }])!;
    expect(new Set(s.pts.map((p) => p.y))).toEqual(new Set([11]));
    expect(s.poligaris).not.toContain("NaN");
  });

  it("nilai nol (bulan tanpa pegawai jenis itu) tetap digambar", () => {
    expect(hitungSparkline([{ label: "a", nilai: 0 }, { label: "b", nilai: 3 }])!.poligaris).not.toContain("NaN");
  });
});

describe("<Sparkline>", () => {
  it("memuat teks alternatif nilai awal dan akhir", () => {
    render(<Sparkline titik={[{ label: "Jan", nilai: 1 }, { label: "Feb", nilai: 4 }]} />);
    expect(screen.getByRole("img", { name: "Tren: Jan 1 → Feb 4" })).toBeTruthy();
  });
  it("tanpa cukup titik tidak merender apa pun", () => {
    const { container } = render(<Sparkline titik={[{ label: "Jan", nilai: 1 }]} />);
    expect(container.querySelector("svg")).toBeNull();
  });
});
