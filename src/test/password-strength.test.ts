import { describe, expect, it } from "vitest";
import { accountCreationError, passwordStrength } from "../lib/password-strength";

describe("Robustezza password", () => {
  it("sette caratteri sono troppo pochi, otto bastano per la lunghezza", () => {
    expect(passwordStrength("Xk4!mq2").label).toBe("Troppo corta");
    expect(passwordStrength("Xk4!mq2z").score).toBeGreaterThan(0);
  });
  it("parole comuni, sole cifre e sequenze restano deboli anche se lunghe", () => {
    for (const pw of ["password123", "1234567890123", "qwertyuiop", "aaaaaaaaaaaa", "Segnatavolo2026!"]) expect(passwordStrength(pw).label).toBe("Debole");
  });
  it("il nome o l'email dell'invitato rendono debole la password", () => {
    expect(passwordStrength("Alessandro#77", ["Alessandro", "olmiale"]).label).toBe("Debole");
  });
  it("cresce da debole a forte con lunghezza e varietà", () => {
    expect(passwordStrength("tavolino").label).toBe("Debole");
    expect(passwordStrength("tavolinoverde").label).toBe("Discreta");
    expect(passwordStrength("Tavolinoverde7").label).toBe("Buona");
    expect(passwordStrength("Tavolino!verde7").label).toBe("Forte");
  });
});

describe("Errore reale alla creazione dell'account", () => {
  it("password rifiutata: non parla mai di email già usata", () => {
    const msg = accountCreationError("weak_password", ["pwned"]);
    expect(msg).toContain("password");
    expect(msg).not.toContain("Esiste già");
  });
  it("email già registrata: lo dice solo in quel caso", () => {
    expect(accountCreationError("email_exists")).toContain("Esiste già un account");
    expect(accountCreationError(undefined)).not.toContain("Esiste già");
  });
});
