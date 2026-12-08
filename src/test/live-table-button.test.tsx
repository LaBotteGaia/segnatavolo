import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveTableButton } from '@/components/agenda/LiveTableButton';
beforeEach(() => { vi.stubGlobal("PointerEvent", MouseEvent); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('gesti tavolo Live completo', () => {
  const setup = () => { const tap = vi.fn(), hold = vi.fn(); render(<LiveTableButton onClick={tap} onHold={hold}>Tavolo 1</LiveTableButton>); return { tap, hold, button: screen.getByRole('button', { name: 'Tavolo 1' }) }; };
  it('un tocco breve conserva la funzione rapida', () => { vi.useFakeTimers(); const {tap,hold,button}=setup(); fireEvent.pointerDown(button,{button:0,clientX:10,clientY:10}); vi.advanceTimersByTime(100); fireEvent.pointerUp(button); fireEvent.click(button); expect(tap).toHaveBeenCalledTimes(1); expect(hold).not.toHaveBeenCalled(); });
  it('600 ms aprono il menu senza liberare o registrare un arrivo', () => { vi.useFakeTimers(); const {tap,hold,button}=setup(); fireEvent.pointerDown(button,{button:0,clientX:10,clientY:10}); vi.advanceTimersByTime(600); fireEvent.pointerUp(button); fireEvent.click(button); expect(hold).toHaveBeenCalledTimes(1); expect(tap).not.toHaveBeenCalled(); });
  it('lo scorrimento annulla la pressione e non libera il tavolo', () => { vi.useFakeTimers(); const {tap,hold,button}=setup(); fireEvent.pointerDown(button,{button:0,clientX:10,clientY:10}); fireEvent.pointerMove(button,{clientX:60,clientY:10}); vi.advanceTimersByTime(600); fireEvent.pointerUp(button); fireEvent.click(button); expect(hold).not.toHaveBeenCalled(); expect(tap).not.toHaveBeenCalled(); });
  it('annullamento pointer non attiva nessuna azione', () => { vi.useFakeTimers(); const {tap,hold,button}=setup(); fireEvent.pointerDown(button,{button:0}); fireEvent.pointerCancel(button); vi.advanceTimersByTime(600); fireEvent.click(button); expect(hold).not.toHaveBeenCalled(); expect(tap).not.toHaveBeenCalled(); });
});
