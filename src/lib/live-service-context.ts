import type { Shift } from "./data";

export type SelectedService = { date: string; shift: Shift } | null;

/** Solo il servizio reale può registrare arrivi, uscite e passanti. */
export function liveServiceContext(today: string, currentShift: Shift, minutes: number, selected: SelectedService) {
  const date = selected?.date ?? today;
  const shift = selected?.shift ?? currentShift;
  const isNow = date === today && shift === currentShift;
  return { date, shift, isNow, nowMin: isNow ? minutes : null };
}