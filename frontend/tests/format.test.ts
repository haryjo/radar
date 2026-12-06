import { describe, expect, it } from "vitest";
import { describeCron, hostname, initials, percent } from "../lib/format";

describe("describeCron", () => {
  it("traduit les plannings courants", () => {
    expect(describeCron("0 8 * * 1-5")).toBe("du lundi au vendredi à 08 h 00");
    expect(describeCron("30 18 * * *")).toBe("tous les jours à 18 h 30");
  });

  it("renvoie le cron tel quel s'il n'est pas reconnu", () => {
    expect(describeCron("*/30 * * * *")).toBe("*/30 * * * *");
    expect(describeCron(null)).toBe("");
  });
});

describe("helpers d'affichage", () => {
  it("extrait le domaine sans www", () => {
    expect(hostname("https://www.welcometothejungle.com/fr/jobs")).toBe("welcometothejungle.com");
    expect(hostname("pas-une-url")).toBe("pas-une-url");
  });

  it("calcule des initiales lisibles", () => {
    expect(initials("Nova Digital")).toBe("ND");
    expect(initials("Acme")).toBe("AC");
    expect(initials("")).toBe("?");
  });

  it("formate un pourcentage", () => {
    expect(percent(0.256)).toBe("26 %");
    expect(percent(undefined)).toBe("0 %");
  });
});
