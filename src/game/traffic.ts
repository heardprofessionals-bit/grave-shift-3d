import type { CarVariant, GasStationScene } from '../engine/gasStation.js';

export type SlotTrafficPhase =
  | 'empty'
  | 'driving_in'
  | 'door_opening_in'
  | 'parked_inside'
  | 'door_closing_in'
  | 'boarding_open'
  | 'boarding_close'
  | 'waiting_to_exit'
  | 'driving_out';

export interface SlotTrafficState {
  slot: number;
  spotX: number;
  phase: SlotTrafficPhase;
  timer: number;
  takesGas: boolean;
  onReadyForStore?: () => void;
}

/**
 * Coordinates vehicle entry, pump usage, stall reservation, door-to-driver
 * synchronization, and exit ordering so cars never overlap or block each other.
 */
export class TrafficManager {
  // Reserve front-to-back (rightmost stall first) so earlier customers exit cleanly.
  private readonly gasStation: GasStationScene;
  private readonly spawnOrder = [1, 0, 2];
  private readonly slots: SlotTrafficState[] = [];
  private entryCooldown = 0;
  private exitCooldown = 0;

  constructor(gasStation: GasStationScene) {
    this.gasStation = gasStation;
    for (let i = 0; i < gasStation.carSpots.length; i++) {
      this.slots.push({
        slot: i,
        spotX: gasStation.carSpots[i]!.x,
        phase: 'empty',
        timer: 0,
        takesGas: false,
      });
    }
  }

  reset(): void {
    this.entryCooldown = 0;
    this.exitCooldown = 0;
    for (const s of this.slots) {
      s.phase = 'empty';
      s.timer = 0;
      s.takesGas = false;
      s.onReadyForStore = undefined;
    }
  }

  /**
   * Returns the next slot index that is safe to spawn a car into, or null if
   * the approach lane or downstream stalls would cause a conflict.
   */
  acquireNextEntrySlot(): number | null {
    if (this.entryCooldown > 0) return null;

    for (const slotIdx of this.spawnOrder) {
      const candidate = this.slots[slotIdx];
      if (!candidate || candidate.phase !== 'empty') continue;

      // Ensure no car in a more-left stall (smaller x) is occupying the approach path.
      const blockedByLeftCar = this.slots.some(
        (other) =>
          other.slot !== slotIdx &&
          other.phase !== 'empty' &&
          other.phase !== 'driving_out' &&
          other.spotX < candidate.spotX,
      );
      if (blockedByLeftCar) continue;

      return slotIdx;
    }

    return null;
  }

  startEntry(
    slot: number,
    variant: CarVariant,
    color: string,
    preferGas: boolean,
    onReadyForStore: () => void,
  ): void {
    const st = this.slots[slot];
    if (!st) return;

    // Only allow fueling at the pump if this stall is ahead of pumpTargetX (-2.2)
    // and no other car is currently fueling.
    const pumpBusy = this.slots.some((other) => other.takesGas && other.phase === 'driving_in');
    const canFuelCleanly = st.spotX > -2.2 && !pumpBusy;
    const takesGas = preferGas && canFuelCleanly;

    st.phase = 'driving_in';
    st.timer = 0;
    st.takesGas = takesGas;
    st.onReadyForStore = onReadyForStore;
    this.entryCooldown = 1.8;

    this.gasStation.setCarDriverVisible(slot, true);
    this.gasStation.startCarDriveIn(slot, variant, color, takesGas, () => {
      st.takesGas = false;
      st.phase = 'door_opening_in';
      st.timer = 0.45;
      this.gasStation.setCarDoorOpen(slot, true);
    });
  }

  requestExit(slot: number): void {
    const st = this.slots[slot];
    if (!st) return;
    st.phase = 'boarding_open';
    st.timer = 0.45;
    this.gasStation.setCarDoorOpen(slot, true);
  }

  update(dt: number, onSlotCleared: (slot: number) => void): void {
    this.entryCooldown = Math.max(0, this.entryCooldown - dt);
    this.exitCooldown = Math.max(0, this.exitCooldown - dt);

    for (const st of this.slots) {
      if (st.phase === 'door_opening_in') {
        st.timer -= dt;
        if (st.timer <= 0) {
          this.gasStation.setCarDriverVisible(st.slot, false);
          st.phase = 'door_closing_in';
          st.timer = 0.95;
          const cb = st.onReadyForStore;
          st.onReadyForStore = undefined;
          cb?.();
        }
      } else if (st.phase === 'door_closing_in') {
        st.timer -= dt;
        if (st.timer <= 0) {
          this.gasStation.setCarDoorOpen(st.slot, false);
          st.phase = 'parked_inside';
        }
      } else if (st.phase === 'boarding_open') {
        st.timer -= dt;
        if (st.timer <= 0) {
          this.gasStation.setCarDriverVisible(st.slot, true);
          this.gasStation.setCarDoorOpen(st.slot, false);
          st.phase = 'boarding_close';
          st.timer = 0.45;
        }
      } else if (st.phase === 'boarding_close') {
        st.timer -= dt;
        if (st.timer <= 0) {
          st.phase = 'waiting_to_exit';
        }
      } else if (st.phase === 'waiting_to_exit') {
        if (this.exitCooldown > 0) continue;

        // Wait until no car in a more-right stall (larger x) is still parked or boarding.
        const blockedAhead = this.slots.some(
          (other) =>
            other.slot !== st.slot &&
            other.spotX > st.spotX &&
            other.phase !== 'empty' &&
            other.phase !== 'driving_out',
        );
        if (blockedAhead) continue;

        st.phase = 'driving_out';
        this.exitCooldown = 1.25;
        this.gasStation.startCarDriveOut(st.slot, () => {
          st.phase = 'empty';
          st.timer = 0;
          st.takesGas = false;
          onSlotCleared(st.slot);
        });
      }
    }
  }
}
