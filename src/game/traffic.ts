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
  pumpIndex: number | null;
  onReadyForStore?: () => void;
}

type GasStationWithPumps = GasStationScene & {
  pumpSpots?: { x: number; z: number }[];
};

/**
 * Coordinates vehicle entry, multi-pump fueling, stall reservation, door-to-driver
 * synchronization, and exit ordering so cars never overlap or deadlock.
 */
export class TrafficManager {
  private readonly gasStation: GasStationWithPumps;
  private readonly slots: SlotTrafficState[] = [];
  private readonly pumpCount: number;
  private readonly pumpOwners: (number | null)[];
  private entryCooldown = 0;
  private exitCooldown = 0;

  constructor(gasStation: GasStationScene) {
    this.gasStation = gasStation as GasStationWithPumps;
    const rawPumps = this.gasStation.pumpSpots;
    this.pumpCount = rawPumps && rawPumps.length > 0 ? rawPumps.length : Math.max(2, gasStation.carSpots.length);
    this.pumpOwners = new Array<number | null>(this.pumpCount).fill(null);

    for (let i = 0; i < gasStation.carSpots.length; i++) {
      this.slots.push({
        slot: i,
        spotX: gasStation.carSpots[i]!.x,
        phase: 'empty',
        timer: 0,
        takesGas: false,
        pumpIndex: null,
      });
    }
  }

  reset(): void {
    this.entryCooldown = 0;
    this.exitCooldown = 0;
    this.pumpOwners.fill(null);
    for (const s of this.slots) {
      s.phase = 'empty';
      s.timer = 0;
      s.takesGas = false;
      s.pumpIndex = null;
      s.onReadyForStore = undefined;
    }
  }

  /**
   * Returns an open slot index that is safe to spawn a car into, or null if
   * entry cooldown is active or all stalls are occupied.
   */
  acquireNextEntrySlot(): number | null {
    if (this.entryCooldown > 0) return null;

    const openSlots = this.slots.filter((s) => s.phase === 'empty');
    if (openSlots.length === 0) return null;

    const pick = openSlots[Math.floor(Math.random() * openSlots.length)]!;
    return pick.slot;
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

    // Support multiple concurrent gas pumps (gasStation.pumpSpots or carSpots fallback).
    const freePumpIdx = this.pumpOwners.findIndex((owner) => owner === null);
    const takesGas = preferGas && freePumpIdx !== -1;

    st.phase = 'driving_in';
    st.timer = 0;
    st.takesGas = takesGas;
    st.pumpIndex = takesGas ? freePumpIdx : null;
    if (takesGas) {
      this.pumpOwners[freePumpIdx] = slot;
    }
    st.onReadyForStore = onReadyForStore;
    this.entryCooldown = 1.6;

    this.gasStation.setCarDriverVisible(slot, true);
    this.gasStation.startCarDriveIn(slot, variant, color, takesGas, () => {
      if (st.pumpIndex !== null) {
        this.pumpOwners[st.pumpIndex] = null;
        st.pumpIndex = null;
      }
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
