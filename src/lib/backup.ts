/** Backup JSON dei ristoranti (pannello Super Admin). */
export type BackupSummary = {
  exportedAt: string | null;
  restaurantName: string;
  rooms: number;
  tables: number;
  reservations: number;
  customers: number;
};

export type BackupGroup = "Configurazione" | "Sala" | "Dati operativi" | "Comunicazioni" | "Staff e storico";
export type BackupSection = { key: string; label: string; hint: string; group: BackupGroup; counted: boolean };

/** Sezioni selezionabili del backup: le chiavi coincidono con quelle accettate da export_restaurant_data. */
export const BACKUP_SECTIONS: BackupSection[] = [
  { key: "identity", group: "Configurazione", counted: false, label: "Anagrafica del locale", hint: "Ragione sociale, P.IVA, indirizzi, contatti, sito, logo, fuso orario" },
  { key: "service_settings", group: "Configurazione", counted: false, label: "Turni, orari e servizio", hint: "Turni, durate, riallestimento, tolleranza No-Show, doppi turni, festivi ed eccezioni, meteo, Sala Live e Gantt" },
  { key: "online_booking", group: "Configurazione", counted: false, label: "Prenotazioni online", hint: "Canale, indirizzo web, anticipo e chiusura, testi, turni e contatti dedicati" },
  { key: "reminders", group: "Configurazione", counted: false, label: "Promemoria e riepiloghi", hint: "Promemoria del mattino, riepilogo giornaliero, canale predefinito" },
  { key: "assignment_rules", group: "Configurazione", counted: true, label: "Regole di assegnazione tavoli", hint: "Testo dettato e logica confermata dal Master" },
  { key: "rooms", group: "Sala", counted: true, label: "Sale", hint: "Mappa, pareti, ambiente, giorni di apertura, chiusure e doppi turni" },
  { key: "tables", group: "Sala", counted: true, label: "Tavoli", hint: "Posizione, coperti comodi e massimi, unioni vietate, ordine di riempimento" },
  { key: "reservations", group: "Dati operativi", counted: true, label: "Prenotazioni", hint: "Storiche e future, comprese cancellate, No-Show e tempi di Sala Live" },
  { key: "customers", group: "Dati operativi", counted: true, label: "Rubrica clienti", hint: "Nomi, telefoni, email, note e consensi" },
  { key: "service_notes", group: "Dati operativi", counted: true, label: "Note di servizio", hint: "Appunti per data e turno" },
  { key: "delivery_settings", group: "Comunicazioni", counted: true, label: "Email e modelli dei messaggi", hint: "Server di invio, mittente, modelli; la password non viene inclusa" },
  { key: "whatsapp_settings", group: "Comunicazioni", counted: true, label: "WhatsApp Business", hint: "Numero e modello; il token non viene incluso" },
  { key: "ai_settings", group: "Comunicazioni", counted: true, label: "Dettatura vocale", hint: "Fornitore e stato; la chiave non viene inclusa" },
  { key: "staff", group: "Staff e storico", counted: true, label: "Staff e ruoli", hint: "Membri, ruoli Master/Staff e ruoli operativi" },
  { key: "invites", group: "Staff e storico", counted: true, label: "Inviti", hint: "Inviti inviati, senza il codice di accesso" },
  { key: "reminder_logs", group: "Staff e storico", counted: true, label: "Storico promemoria", hint: "Promemoria inviati ai clienti con esito" },
  { key: "notifications", group: "Staff e storico", counted: true, label: "Notifiche di servizio", hint: "Avvisi ricevuti dal locale" },
];

export const BACKUP_GROUPS: BackupGroup[] = ["Configurazione", "Sala", "Dati operativi", "Comunicazioni", "Staff e storico"];
export const ALL_BACKUP_KEYS = BACKUP_SECTIONS.map((s) => s.key);
/** Tutto tranne prenotazioni, clienti, note e storici: la sola impostazione del locale. */
export const CONFIG_BACKUP_KEYS = BACKUP_SECTIONS.filter((s) => s.group !== "Dati operativi" && s.group !== "Staff e storico").map((s) => s.key);
/** Il ripristino sostituisce questi dati: un file che ne omette uno cancellerebbe ciò che non contiene. */
export const RESTORE_REQUIRED_KEYS = ["identity", "service_settings", "rooms", "tables", "customers", "reservations", "service_notes"];
export const isRestorable = (keys: readonly string[]) => RESTORE_REQUIRED_KEYS.every((k) => keys.includes(k));

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Valida la struttura di un backup; restituisce un riepilogo o un messaggio d'errore. */
export function validateBackup(data: unknown): { ok: true; summary: BackupSummary } | { ok: false; error: string } {
  if (!isObj(data)) return { ok: false, error: "Il file non è un backup Segnatavolo valido." };
  const included = isObj(data["meta"]) ? data["meta"]["included_sections"] : undefined;
  if (Array.isArray(included) && !isRestorable(included.filter((k): k is string => typeof k === "string"))) {
    return { ok: false, error: "Backup parziale: contiene solo alcune sezioni e non può essere usato per ripristinare o importare un ristorante." };
  }
  for (const key of ["rooms", "tables", "reservations"]) {
    if (!Array.isArray(data[key])) return { ok: false, error: `Il backup non contiene l'elenco "${key}".` };
  }
  // I backup scaricati fino alla v0.8.72-alpha riportavano un numero al posto di ogni tavolo.
  if ((data["tables"] as unknown[]).some((t) => !isObj(t))) {
    return { ok: false, error: "Il file non contiene i dati dei tavoli: è stato creato con una versione precedente. Scarica un nuovo backup." };
  }
  const meta = isObj(data["meta"]) ? data["meta"] : {};
  const restaurant = isObj(data["restaurant"]) ? data["restaurant"] : {};
  return {
    ok: true,
    summary: {
      exportedAt: typeof meta["exported_at"] === "string" ? meta["exported_at"] : null,
      restaurantName: typeof restaurant["name"] === "string" ? restaurant["name"] : "",
      rooms: (data["rooms"] as unknown[]).length,
      tables: (data["tables"] as unknown[]).length,
      reservations: (data["reservations"] as unknown[]).length,
      customers: Array.isArray(data["customers"]) ? data["customers"].length : 0,
    },
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** backup-[nome-ristorante]-[YYYY-MM-DD-HHmm].json */
export function backupFileName(name: string, d = new Date()): string {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ristorante";
  return `backup-${slug}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
