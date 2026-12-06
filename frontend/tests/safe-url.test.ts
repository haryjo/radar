import { describe, expect, it } from "vitest";
import { safeUrl } from "../lib/safe-url";

describe("safeUrl", () => {
  it("garde les liens http et https", () => {
    expect(safeUrl("https://jobs.example.com/offre/42")).toBe("https://jobs.example.com/offre/42");
    expect(safeUrl("  http://example.org  ")).toBe("http://example.org/");
  });

  it("refuse les schémas qui exécutent du code ou ouvrent autre chose", () => {
    expect(safeUrl("javascript:alert(document.cookie)")).toBeUndefined();
    expect(safeUrl("JaVaScRiPt:alert(1)")).toBeUndefined();
    expect(safeUrl("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(safeUrl("vbscript:msgbox(1)")).toBeUndefined();
    expect(safeUrl("file:///etc/passwd")).toBeUndefined();
  });

  it("refuse les valeurs vides ou invalides", () => {
    expect(safeUrl(undefined)).toBeUndefined();
    expect(safeUrl(null)).toBeUndefined();
    expect(safeUrl("")).toBeUndefined();
    expect(safeUrl("pas une url")).toBeUndefined();
    expect(safeUrl("/chemin/relatif")).toBeUndefined();
  });
});
