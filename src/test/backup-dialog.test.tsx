import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ALL_BACKUP_KEYS, CONFIG_BACKUP_KEYS } from "@/lib/backup";

const rpc = vi.fn();
const download = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/backup", async (orig) => ({ ...(await orig<typeof import("@/lib/backup")>()), downloadJson: (...a: unknown[]) => download(...a) }));

import { BackupDialog } from "@/components/admin/BackupDialog";

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BackupDialog target={{ id: "r1", name: "Osteria Prova" }} onClose={() => {}} />
    </QueryClientProvider>,
  );
const exported = () => rpc.mock.calls.find((c) => c[0] === "export_restaurant_data")?.[1] as { _sections: string[] } | undefined;

describe("finestra backup a spunte", () => {
  beforeEach(() => {
    rpc.mockReset();
    download.mockReset();
    rpc.mockImplementation(async (name: string) => (name === "restaurant_backup_inventory" ? { data: { rooms: 5, invites: 0 }, error: null } : { data: { meta: {} }, error: null }));
  });

  it("parte con tutte le sezioni selezionate e mostra i conteggi", async () => {
    open();
    expect(screen.getAllByRole("checkbox")).toHaveLength(ALL_BACKUP_KEYS.length);
    for (const c of screen.getAllByRole("checkbox")) expect(c.getAttribute("aria-checked")).toBe("true");
    expect(await screen.findByText("5 elementi")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("ripristino");
  });

  it("esporta solo le sezioni rimaste spuntate", async () => {
    open();
    fireEvent.click(screen.getByRole("checkbox", { name: /Prenotazioni Storiche/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Rubrica clienti/ }));
    expect(screen.getByRole("status").textContent).toContain("Backup parziale");
    fireEvent.click(screen.getByRole("button", { name: "Scarica Backup (.json)" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    const sent = exported()?._sections ?? [];
    expect([...sent].sort()).toEqual(ALL_BACKUP_KEYS.filter((k) => k !== "reservations" && k !== "customers").sort());
  });

  it("Solo configurazione esclude i dati operativi; senza sezioni il download è bloccato", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Solo configurazione" }));
    fireEvent.click(screen.getByRole("button", { name: "Scarica Backup (.json)" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    expect([...(exported()?._sections ?? [])].sort()).toEqual([...CONFIG_BACKUP_KEYS].sort());
    fireEvent.click(screen.getByRole("button", { name: "Deseleziona tutto" }));
    expect((screen.getByRole("button", { name: "Scarica Backup (.json)" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
