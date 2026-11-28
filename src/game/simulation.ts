import type {
  CoatStyle,
  CustomerProfile,
  CustomerTell,
  HatStyle,
  LogEntry,
  NightConfig,
  NightNumber,
  SaveState,
  TellId,
} from './types.js';

const SAVE_KEY = 'grave_shift_3d_save_v1';

export const NIGHT_CONFIGS: Record<NightNumber, NightConfig> = {
  1: {
    night: 1,
    dateLabel: 'THU OCT 27 1977',
    weather: 'rain',
    customerCount: 5,
    monsterCount: 1,
    actionTimeCostMin: 0,
    sheriffCallsMax: 3,
    sheriffResponseMin: 15,
    powerOutageChance: 0,
    redHerringRate: 0.2,
    radioBroadcast:
      'KXRN 1170: Rain across Harlan County tonight. Folks report odd visitors on Route 9 — check the overhead dome mirror and their hands before ringing anyone up.',
  },
  2: {
    night: 2,
    dateLabel: 'FRI OCT 28 1977',
    weather: 'clear',
    customerCount: 6,
    monsterCount: 2,
    actionTimeCostMin: 0,
    sheriffCallsMax: 3,
    sheriffResponseMin: 15,
    powerOutageChance: 0,
    redHerringRate: 0.35,
    radioBroadcast:
      'KXRN 1170: Clear skies tonight, but Deputy Vance warns some mimics look clean in person. Keep an eye on your counter CCTV monitors for static or double silhouettes.',
  },
  3: {
    night: 3,
    dateLabel: 'SAT OCT 29 1977',
    weather: 'rain',
    customerCount: 7,
    monsterCount: 2,
    actionTimeCostMin: 15,
    sheriffCallsMax: 3,
    sheriffResponseMin: 20,
    powerOutageChance: 0.15,
    redHerringRate: 0.5,
    radioBroadcast:
      'KXRN 1170: Heavy rain on Route 9. Ask visitors who is President or what year it is — mimics slip up on dates, though tired mill workers might just grumble.',
  },
  4: {
    night: 4,
    dateLabel: 'SUN OCT 30 1977',
    weather: 'rain',
    customerCount: 7,
    monsterCount: 2,
    actionTimeCostMin: 15,
    sheriffCallsMax: 3,
    sheriffResponseMin: 30,
    powerOutageChance: 0.35,
    redHerringRate: 0.55,
    radioBroadcast:
      'KXRN 1170: Grid brownouts expected along Route 9 tonight. Even regulars like Earl may not be themselves — trust the mirror, shadows, and cameras when the lights drop.',
  },
  5: {
    night: 5,
    dateLabel: 'MON OCT 31 1977 (HALLOWEEN)',
    weather: 'rain',
    customerCount: 6,
    monsterCount: 3,
    actionTimeCostMin: 15,
    sheriffCallsMax: 2,
    sheriffResponseMin: 60,
    powerOutageChance: 0.4,
    redHerringRate: 0.7,
    radioBroadcast:
      'KXRN 1170: Halloween night. If a well-dressed Gentleman asks to step behind the counter to warm up, DO NOT LET HIM. Sheriff response is delayed one hour.',
  },
};

const TELL_CATALOG: Record<TellId, CustomerTell> = {
  mirror_anomaly: {
    id: 'mirror_anomaly',
    category: 'observe',
    label: 'Mirror Anomaly',
    description: 'Missing or warped reflection in the overhead shoplift dome mirror.',
  },
  wrong_shadow: {
    id: 'wrong_shadow',
    category: 'observe',
    label: 'Missing/Wrong Shadow',
    description: 'No floor shadow beneath their boots despite the counter lamp.',
  },
  wet_footprints: {
    id: 'wet_footprints',
    category: 'observe',
    label: 'Unnatural Footprints',
    description: 'Dark, uneven wet prints trailing from the door.',
  },
  cold_breath: {
    id: 'cold_breath',
    category: 'observe',
    label: 'Freezing Breath',
    description: 'Heavy frost vapor billowing indoors in a heated store.',
  },
  extra_fingers: {
    id: 'extra_fingers',
    category: 'observe',
    label: 'Six Fingers',
    description: 'Too many elongated fingers gripping the bills on the counter.',
  },
  no_blink: {
    id: 'no_blink',
    category: 'observe',
    label: 'Unblinking Gaze',
    description: 'Wide, pale eyes that never blink.',
  },
  cam_static_distortion: {
    id: 'cam_static_distortion',
    category: 'cam',
    label: 'CCTV Static Tear',
    description: 'The CRT security monitor tears and distorts around their silhouette.',
  },
  cam_silhouette_shift: {
    id: 'cam_silhouette_shift',
    category: 'cam',
    label: 'CCTV Second Figure',
    description: 'A tall second shadow stands behind them only on the CRT monitor.',
  },
  wrong_currency: {
    id: 'wrong_currency',
    category: 'purchase',
    label: 'Wrong Bills',
    description: 'Crisp bills dated 1994 or smudged with dark ash.',
  },
  wrong_year: {
    id: 'wrong_year',
    category: 'talk',
    label: 'Wrong Year / President',
    description: 'Claims it is 1968 or names the wrong President.',
  },
  hollow_answer: {
    id: 'hollow_answer',
    category: 'talk',
    label: 'Rehearsed Answer',
    description: 'Gives a circular, hollow destination that makes no sense.',
  },
};

const HUMAN_NAMES = [
  'Dale Hawkins',
  'Marge Miller',
  'Ray Boone',
  'Tommy Vance',
  'Betty Jo',
  'Clyde Porter',
  'Billy Hayes',
];

const ARCHETYPES: {
  archetype: string;
  hat: HatStyle;
  coat: CoatStyle;
  hasGlasses: boolean;
  coatColor: string;
}[] = [
  { archetype: 'Long-Haul Trucker', hat: 'trucker', coat: 'flannel', hasGlasses: false, coatColor: '#7a3b2e' },
  { archetype: 'Night Mill Worker', hat: 'beanie', coat: 'jacket', hasGlasses: false, coatColor: '#3a4a5e' },
  { archetype: 'Rainy Motorist', hat: 'fedora', coat: 'trench', hasGlasses: true, coatColor: '#5c5346' },
  { archetype: 'Local Drifter', hat: 'none', coat: 'jacket', hasGlasses: false, coatColor: '#3f4a3c' },
  { archetype: 'Halloween Trick-or-Treater', hat: 'mask', coat: 'jacket', hasGlasses: false, coatColor: '#6b3e6e' },
];

const ITEMS: { name: string; price: number }[] = [
  { name: 'Black Coffee & Pack of Matches', price: 0.85 },
  { name: 'MoonPie & RC Cola', price: 1.15 },
  { name: 'Road Map (Kentucky) & Gum', price: 1.5 },
  { name: 'Flashlight Batteries (2-Pack)', price: 2.1 },
  { name: 'Bologna Sandwich & Soda', price: 1.85 },
];

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { unlockedNight: 1, totalPay: 0 };
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const night = Math.min(5, Math.max(1, Number(parsed.unlockedNight ?? 1))) as NightNumber;
    return { unlockedNight: night, totalPay: Number(parsed.totalPay ?? 0) };
  } catch {
    return { unlockedNight: 1, totalPay: 0 };
  }
}

export function writeSave(save: SaveState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatClock(minutesFrom10PM: number): string {
  const clamped = Math.max(0, Math.min(480, Math.floor(minutesFrom10PM)));
  const totalMinutes = 22 * 60 + clamped;
  const hour24 = Math.floor(totalMinutes / 60) % 24;
  const min = totalMinutes % 60;
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${ampm}`;
}

export function generateNightCustomers(night: NightNumber): CustomerProfile[] {
  const cfg = NIGHT_CONFIGS[night];
  const list: CustomerProfile[] = [];

  const monsterIndices = new Set<number>();
  while (monsterIndices.size < cfg.monsterCount) {
    const idx = Math.floor(Math.random() * cfg.customerCount);
    // On Night 5, reserve the final slot for The Gentleman boss
    if (night === 5 && idx === cfg.customerCount - 1) continue;
    monsterIndices.add(idx);
  }

  for (let i = 0; i < cfg.customerCount; i++) {
    const isBoss = night === 5 && i === cfg.customerCount - 1;
    const isMonster = isBoss || monsterIndices.has(i);
    const isRegularEarl = night === 4 && i === 2;
    const isRedHerring = !isMonster && Math.random() < cfg.redHerringRate;

    const arch = ARCHETYPES[(i + night) % ARCHETYPES.length]!;
    const item = ITEMS[(i * 2 + night) % ITEMS.length]!;

    const tells: CustomerTell[] = [];
    if (isMonster) {
      const obsPool: TellId[] = [
        'mirror_anomaly',
        'wrong_shadow',
        'wet_footprints',
        'cold_breath',
        'extra_fingers',
        'no_blink',
      ];
      const camPool: TellId[] = ['cam_static_distortion', 'cam_silhouette_shift'];
      const talkPool: TellId[] = ['wrong_year', 'hollow_answer'];

      const pickObs = obsPool[Math.floor(Math.random() * obsPool.length)]!;
      tells.push(TELL_CATALOG[pickObs]);

      if (night === 1) {
        const pickObs2 = obsPool[(obsPool.indexOf(pickObs) + 2) % obsPool.length]!;
        tells.push(TELL_CATALOG[pickObs2]);
      } else {
        const pickCam = camPool[Math.floor(Math.random() * camPool.length)]!;
        tells.push(TELL_CATALOG[pickCam]);
      }

      if (night >= 3 || isBoss) {
        const pickTalk = talkPool[Math.floor(Math.random() * talkPool.length)]!;
        tells.push(TELL_CATALOG[pickTalk]);
      }
      if (night >= 2 && Math.random() < 0.45) {
        tells.push(TELL_CATALOG.wrong_currency);
      }
    }

    const name = isBoss
      ? 'The Gentleman'
      : isRegularEarl
        ? 'Earl (Regular)'
        : HUMAN_NAMES[(i + night) % HUMAN_NAMES.length]!;

    const hasWrongYear = tells.some((t) => t.id === 'wrong_year');
    const hasHollow = tells.some((t) => t.id === 'hollow_answer');
    const hasWrongCash = tells.some((t) => t.id === 'wrong_currency');

    list.push({
      id: `n${night}-c${i}`,
      name,
      archetype: isBoss ? 'Midnight Caller' : isRegularEarl ? 'Gas-N-Go Regular' : arch.archetype,
      isMonster,
      isBoss,
      isRegularEarl,
      isRedHerring,
      hat: isBoss ? 'fedora' : arch.hat,
      coat: isBoss ? 'suit' : arch.coat,
      hasGlasses: isBoss ? true : arch.hasGlasses,
      coatColor: isBoss ? '#161920' : arch.coatColor,
      skinColor: isMonster ? '#c9c2b2' : '#d8b498',
      itemName: item.name,
      itemPrice: item.price,
      cashNote: hasWrongCash
        ? 'Crisp $5 bill — the serial date reads 1994 and the ink smears damp.'
        : isRedHerring
          ? 'Crumpled $2 bill and loose nickels, smelling faintly of diesel.'
          : 'Worn 1974 $5 bill, dry and folded neatly.',
      tells,
      greeting: isBoss
        ? 'Good evening. Terrible rain out there. Might I step behind the counter to warm my hands by your lamp?'
        : isRegularEarl
          ? 'Evenin’ kid. Same coffee as always. Lights flickering again?'
          : isRedHerring
            ? 'Whew… long haul down Route 9. Just ring me up quick, alright?'
            : 'Evening. Just grabbing this and getting back on the road.',
      dialogue: {
        smallTalk: hasHollow
          ? 'I have been standing by the pumps for hours waiting for the sun to come back.'
          : isRedHerring
            ? 'Back hurts, boss is riding me, and my thermos cracked at mile 40.'
            : 'Just trying to make Pikeville before the fog settles in the hollow.',
        destination: hasHollow
          ? 'Down the road. Past the trees. Where the porch lights stay off.'
          : 'Heading south toward Harlan town, about twenty minutes out.',
        currentYear: hasWrongYear
          ? 'It’s 1968, isn’t it? President Johnson’s on the radio.'
          : isRedHerring
            ? 'Lord… 1977, Jimmy Carter, and I’m still broke.'
            : '1977. Carter’s in the White House.',
        behindCounterRequest: isBoss
          ? 'Come now, don’t be rude. Unlatch the counter gate and let me in.'
          : undefined,
      },
    });
  }

  return list;
}

export class GraveShiftSession {
  night: NightNumber;
  config: NightConfig;
  clockMin = 0; // 0 = 10:00 PM, 480 = 6:00 AM
  san = 100;
  rep = 75;
  law = 80;
  pay = 0;
  sheriffCallsLeft: number;
  customers: CustomerProfile[];
  customerIndex = 0;
  powerOutage = false;
  logbook: LogEntry[] = [];
  ended = false;

  constructor(night: NightNumber) {
    this.night = night;
    this.config = NIGHT_CONFIGS[night];
    this.sheriffCallsLeft = this.config.sheriffCallsMax;
    this.customers = generateNightCustomers(night);
    this.addLog(`Shift started: ${this.config.dateLabel}.`);
    this.addLog(this.config.radioBroadcast);
  }

  get currentCustomer(): CustomerProfile | null {
    return this.customers[this.customerIndex] ?? null;
  }

  addLog(text: string): void {
    this.logbook.unshift({
      timeLabel: formatClock(this.clockMin),
      text,
    });
  }

  advanceClock(minutes: number): void {
    this.clockMin = Math.min(480, this.clockMin + minutes);
    this.pay = Math.round((this.clockMin / 60) * 2.3 * 100) / 100;
  }

  applyActionCost(): void {
    if (this.config.actionTimeCostMin > 0) {
      this.advanceClock(this.config.actionTimeCostMin);
    }
  }

  resolveCustomer(action: 'serve' | 'refuse' | 'sheriff'): {
    outcomeText: string;
    shiftFailed: boolean;
    failReason?: string;
    shiftWon: boolean;
  } {
    const c = this.currentCustomer;
    if (!c) {
      return { outcomeText: '', shiftFailed: false, shiftWon: true };
    }

    if (action === 'sheriff') {
      if (this.sheriffCallsLeft <= 0) {
        return {
          outcomeText: 'No sheriff calls remaining tonight!',
          shiftFailed: false,
          shiftWon: false,
        };
      }
      this.sheriffCallsLeft--;
      this.advanceClock(this.config.sheriffResponseMin);

      if (c.isMonster) {
        this.law = Math.min(100, this.law + 10);
        this.rep = Math.min(100, this.rep + 5);
        this.addLog(`Sheriff intercepted ${c.name} (confirmed mimic).`);
        return this.advanceToNextCustomer(
          `Deputy Vance hauled ${c.name} out in cuffs. Confirmed mimic.`,
        );
      } else {
        this.law = Math.max(0, this.law - 25);
        this.rep = Math.max(0, this.rep - 10);
        this.addLog(`False sheriff call on ${c.name} (human). LAW dropped.`);
        if (this.law <= 0) {
          this.ended = true;
          return {
            outcomeText: 'Sheriff Vance hung up for good.',
            shiftFailed: true,
            failReason: 'Sheriff Trust (LAW) reached 0. You were fired on the spot.',
            shiftWon: false,
          };
        }
        return this.advanceToNextCustomer(
          `False alarm! ${c.name} was human. Deputy Vance is furious (-25 LAW).`,
        );
      }
    }

    if (action === 'serve') {
      if (c.isBoss) {
        this.ended = true;
        return {
          outcomeText: 'You let The Gentleman behind the counter.',
          shiftFailed: true,
          failReason: 'You served The Gentleman on Halloween night. The tape cuts to static.',
          shiftWon: false,
        };
      }
      if (c.isMonster) {
        this.san = Math.max(0, this.san - 35);
        this.rep = Math.max(0, this.rep - 15);
        this.addLog(`Served ${c.name} — IT WAS A MIMIC! (-35 SAN, -15 REP)`);
        if (this.san <= 0) {
          this.ended = true;
          return {
            outcomeText: 'Your mind snapped.',
            shiftFailed: true,
            failReason: 'Sanity (SAN) reached 0 after serving a mimic.',
            shiftWon: false,
          };
        }
        return this.advanceToNextCustomer(
          `Something was wrong with ${c.name}'s smile as they left… (-35 SAN)`,
        );
      } else {
        this.pay = Math.round((this.pay + 0.5) * 100) / 100;
        this.rep = Math.min(100, this.rep + 6);
        this.addLog(`Served ${c.name} ($${c.itemPrice.toFixed(2)}).`);
        return this.advanceToNextCustomer(`Rang up ${c.name} cleanly (+6 REP).`);
      }
    }

    // Refuse
    if (c.isMonster) {
      this.san = Math.min(100, this.san + 5);
      this.addLog(`Refused ${c.name} (mimic turned away).`);
      return this.advanceToNextCustomer(`${c.name} glared from the glass door and vanished.`);
    } else {
      this.rep = Math.max(0, this.rep - 18);
      this.addLog(`Refused ${c.name} — they were human! (-18 REP)`);
      if (this.rep <= 0) {
        this.ended = true;
        return {
          outcomeText: 'Store reputation collapsed.',
          shiftFailed: true,
          failReason: 'Reputation (REP) reached 0. Manager Henderson fired you.',
          shiftWon: false,
        };
      }
      return this.advanceToNextCustomer(`Turned away ${c.name} — a real customer (-18 REP).`);
    }
  }

  private advanceToNextCustomer(outcomeText: string): {
    outcomeText: string;
    shiftFailed: boolean;
    failReason?: string;
    shiftWon: boolean;
  } {
    this.customerIndex++;
    // Advance clock toward 6:00 AM proportionally across customers
    const targetMin = Math.round((this.customerIndex / this.customers.length) * 480);
    if (targetMin > this.clockMin) {
      this.advanceClock(targetMin - this.clockMin);
    }

    // Power outage check on Nights 3–5
    this.powerOutage =
      this.customerIndex < this.customers.length && Math.random() < this.config.powerOutageChance;
    if (this.powerOutage) {
      this.addLog('POWER OUTAGE: Store fluorescents died!');
    }

    const shiftWon = this.customerIndex >= this.customers.length || this.clockMin >= 480;
    if (shiftWon) {
      this.ended = true;
      this.clockMin = 480;
      this.pay = Math.max(this.pay, 18.4);
    }

    return { outcomeText, shiftFailed: false, shiftWon };
  }
}
