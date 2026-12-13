# Live service rules

- Live stay timestamps are written only by authenticated live-event/walk-in RPCs; non-Live attendance/time edits invalidate samples, and stayStats never reads planned duration. Atomic live_transfer preserves party times and checks tenant, capacity, open rooms and third-party interval conflicts.
- Use nextArrivalOn for next-guest display in both Live views, independently of occupancy windows; this excludes seated guests and no-shows without changing walk-in safety checks.
