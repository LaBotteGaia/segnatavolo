import { cn } from "@/lib/utils";
import { PASSWORD_RULE_TEXT, passwordStrength } from "@/lib/password-strength";

const TONE = ["bg-destructive", "bg-destructive", "bg-warning", "bg-free", "bg-free"] as const;

/** Regola della password e barra di robustezza aggiornata a ogni tasto. */
export function PasswordStrengthMeter({ password, avoid, id }: { password: string; avoid?: string[]; id?: string }) {
  const s = passwordStrength(password, avoid);
  return (
    <div id={id} className="mt-2 space-y-1.5">
      <div role="progressbar" aria-label="Robustezza della password" aria-valuemin={0} aria-valuemax={4} aria-valuenow={s.score} aria-valuetext={s.label || "Non inserita"} className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={cn("h-1.5 rounded-full transition-colors", n <= s.score ? TONE[s.score] : "bg-foreground/15")} />
        ))}
      </div>
      <p aria-live="polite" className="min-h-4 text-xs font-semibold">
        {s.label && <>Robustezza: {s.label}<span className="font-normal text-muted-foreground"> · {s.hint}</span></>}
      </p>
      <p className="text-xs text-muted-foreground">{PASSWORD_RULE_TEXT}</p>
    </div>
  );
}
