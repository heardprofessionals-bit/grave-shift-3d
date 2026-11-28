export type NightNumber = 1 | 2 | 3 | 4 | 5;

export type TellCategory = 'observe' | 'cam' | 'purchase' | 'talk';

export type TellId =
  | 'mirror_anomaly'
  | 'wrong_shadow'
  | 'wet_footprints'
  | 'cold_breath'
  | 'extra_fingers'
  | 'no_blink'
  | 'cam_static_distortion'
  | 'cam_silhouette_shift'
  | 'wrong_currency'
  | 'wrong_year'
  | 'hollow_answer';

export interface CustomerTell {
  id: TellId;
  category: TellCategory;
  label: string;
  description: string;
}

export type HatStyle = 'none' | 'trucker' | 'fedora' | 'beanie' | 'mask';
export type CoatStyle = 'flannel' | 'jacket' | 'trench' | 'suit';

export interface CustomerProfile {
  id: string;
  name: string;
  archetype: string;
  isMonster: boolean;
  isBoss: boolean;
  isRegularEarl: boolean;
  isRedHerring: boolean;
  hat: HatStyle;
  coat: CoatStyle;
  hasGlasses: boolean;
  coatColor: string;
  skinColor: string;
  itemName: string;
  itemPrice: number;
  cashNote: string;
  tells: CustomerTell[];
  greeting: string;
  dialogue: {
    smallTalk: string;
    destination: string;
    currentYear: string;
    behindCounterRequest?: string;
  };
}

export interface NightConfig {
  night: NightNumber;
  dateLabel: string;
  weather: 'rain' | 'clear';
  customerCount: number;
  monsterCount: number;
  actionTimeCostMin: number;
  sheriffCallsMax: number;
  sheriffResponseMin: number;
  powerOutageChance: number;
  redHerringRate: number;
  radioBroadcast: string;
}

export interface SaveState {
  unlockedNight: NightNumber;
  totalPay: number;
}

export interface LogEntry {
  timeLabel: string;
  text: string;
}
