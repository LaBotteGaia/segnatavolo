/** Regola password unica per inviti e creazione account: condivisa da moduli e validazione server. */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULE_TEXT =
  "Almeno 8 caratteri. Evita nomi, parole comuni e sequenze (es. 12345678, password, qwerty): le password presenti negli elenchi di password rubate vengono rifiutate. Per una password forte usa una frase lunga oppure maiuscole, minuscole, numeri e simboli.";

export type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string; hint: string };

const COMMON = ["password", "passw0rd", "qwerty", "qwertz", "asdfgh", "abc123", "abcdef", "letmein", "welcome", "benvenuto", "ciaociao", "iloveyou", "admin", "segnatavolo", "ristorante", "osteria", "juventus", "milan", "inter", "napoli", "forzaroma"];
const SEQUENCES = ["01234567890", "09876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function predictable(pw: string, avoid: string[]): boolean {
  const low = pw.toLowerCase();
  if (/^\d+$/.test(pw)) return true;
  if (/^(.)\1+$/.test(pw)) return true;
  if (COMMON.some((w) => low.includes(w))) return true;
  // Sequenza di tastiera o alfabetica che copre quasi tutta la password.
  const core = plain(pw);
  if (core.length >= 6 && SEQUENCES.some((s) => s.includes(core))) return true;
  return avoid.map(plain).some((a) => a.length >= 4 && core.includes(a));
}

/** Stima locale e immediata: l'ultima parola spetta al server, che verifica anche gli elenchi di password rubate. */
export function passwordStrength(pw: string, avoid: string[] = []): PasswordStrength {
  if (pw.length === 0) return { score: 0, label: "", hint: "" };
  if (pw.length < PASSWORD_MIN_LENGTH) {
    const missing = PASSWORD_MIN_LENGTH - pw.length;
    return { score: 0, label: "Troppo corta", hint: missing === 1 ? "Manca 1 carattere" : `Mancano ${missing} caratteri` };
  }
  if (predictable(pw, avoid)) return { score: 1, label: "Debole", hint: "Troppo prevedibile: evita nomi, parole comuni e sequenze" };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let score = 1;
  if (pw.length >= 12) score += 1;
  if (classes >= 3) score += 1;
  if (pw.length >= 16 || classes === 4) score += 1;
  if (score >= 4) return { score: 4, label: "Forte", hint: "Ottima password" };
  if (score === 3) return { score: 3, label: "Buona", hint: "Puoi renderla più forte allungandola" };
  if (score === 2) return { score: 2, label: "Discreta", hint: "Aggiungi caratteri o varietà per rafforzarla" };
  return { score: 1, label: "Debole", hint: "Allungala o aggiungi maiuscole, numeri e simboli" };
}

/** Messaggio reale per un errore di creazione account, dal codice restituito dal servizio di accesso. */
export function accountCreationError(code: string | undefined, reasons: readonly string[] = []): string {
  if (code === "weak_password") {
    if (reasons.includes("pwned")) return "Questa password compare negli elenchi di password rubate o troppo comuni. Scegline una diversa e più sicura.";
    if (reasons.includes("length")) return `La password deve contenere almeno ${PASSWORD_MIN_LENGTH} caratteri.`;
    return "Password non abbastanza sicura. Scegline una più lunga, con lettere, numeri e simboli.";
  }
  if (code === "email_exists" || code === "user_already_exists") return "Esiste già un account con questa email. Chiedi al Master un invito con un'altra email.";
  if (code === "over_request_rate_limit") return "Troppi tentativi ravvicinati. Attendi un minuto e riprova.";
  return "Non è stato possibile creare l'account. Riprova tra poco; se il problema continua avvisa il Master.";
}
