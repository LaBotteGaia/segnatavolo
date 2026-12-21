import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { ALL_BACKUP_KEYS, BACKUP_GROUPS, BACKUP_SECTIONS, CONFIG_BACKUP_KEYS, backupFileName, downloadJson, isRestorable } from "@/lib/backup";

type Target = { id: string; name: string };

/** Scelta delle sezioni da inserire nel backup .json di un ristorante (solo Super Admin). */
export function BackupDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>(ALL_BACKUP_KEYS);
  const [busy, setBusy] = useState(false);
  const targetId = target?.id ?? null;

  useEffect(() => { if (targetId) setPicked(ALL_BACKUP_KEYS); }, [targetId]);

  const { data: counts } = useQuery({
    queryKey: ["admin-backup-inventory", targetId],
    enabled: !!targetId,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.rpc("restaurant_backup_inventory", { _restaurant_id: targetId ?? "" });
      if (error) throw error;
      const out: Record<string, number> = {};
      if (data && typeof data === "object" && !Array.isArray(data)) {
        for (const [k, v] of Object.entries(data)) if (typeof v === "number") out[k] = v;
      }
      return out;
    },
  });

  const toggle = (key: string, on: boolean) => setPicked((p) => (on ? [...p.filter((k) => k !== key), key] : p.filter((k) => k !== key)));

  const run = async () => {
    if (!target || picked.length === 0) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("export_restaurant_data", { _restaurant_id: target.id, _sections: picked });
    setBusy(false);
    if (error || !data) { toast.error(`Backup non riuscito: ${error?.message ?? "nessun dato"}`); return; }
    downloadJson(data, backupFileName(target.name));
    toast.success("Backup scaricato");
    onClose();
  };

  const restorable = isRestorable(picked);

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>💾 Backup — {target?.name}</DialogTitle>
          <DialogDescription>Scegli cosa inserire nel file .json. Password, token e chiavi non vengono mai esportati.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setPicked(ALL_BACKUP_KEYS)}>Seleziona tutto</Button>
          <Button size="sm" variant="outline" onClick={() => setPicked(CONFIG_BACKUP_KEYS)}>Solo configurazione</Button>
          <Button size="sm" variant="outline" onClick={() => setPicked([])}>Deseleziona tutto</Button>
        </div>
        <div className="space-y-4">
          {BACKUP_GROUPS.map((group) => (
            <fieldset key={group} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{group}</legend>
              {BACKUP_SECTIONS.filter((s) => s.group === group).map((s) => {
                const id = `backup-${s.key}`;
                const n = counts?.[s.key];
                return (
                  <div key={s.key} className="flex items-start gap-3">
                    <Checkbox id={id} className="mt-0.5" checked={picked.includes(s.key)} onCheckedChange={(v) => toggle(s.key, v === true)} />
                    <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
                      <span className="font-semibold">{s.label}</span>
                      {s.counted && n !== undefined && (
                        <span className="ml-2 text-xs text-muted-foreground">{n === 0 ? "nessun dato" : `${n} ${n === 1 ? "elemento" : "elementi"}`}</span>
                      )}
                      <span className="block text-xs text-muted-foreground">{s.hint}</span>
                    </label>
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>
        <p role="status" className="rounded-md bg-muted p-3 text-sm">
          {picked.length === 0
            ? "Seleziona almeno una sezione."
            : restorable
              ? "Questo file potrà essere usato anche per il ripristino."
              : "Backup parziale: utile come archivio, non utilizzabile per il ripristino."}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Annulla</Button>
          <Button disabled={picked.length === 0 || busy} onClick={run}>
            {busy && <Loader2 className="size-4 animate-spin" />} Scarica Backup (.json)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
