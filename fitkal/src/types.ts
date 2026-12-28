export type ID = string;

export interface Base {
  id: ID;
  /** Son değişiklik zamanı (ms). Senkronda en yenisi kazanır. */
  updatedAt: number;
}

export type WorkoutType = 'yuzme' | 'fitness' | 'kosu' | 'yuruyus' | 'bisiklet' | 'diger';
export type Region = 'karin' | 'bacak' | 'kalca' | 'kol' | 'gogus' | 'sirt' | 'omuz' | 'kardiyo' | 'tumvucut';
export type SwimStyle = 'serbest' | 'kurbagalama' | 'sirtustu' | 'kelebek' | 'karisik';
/** 1 hafif, 2 orta, 3 zorlu */
export type Intensity = 1 | 2 | 3;

export interface Exercise {
  name: string;
  region?: Region;
  sets?: number;
  /** Tekrar sayısı ya da (unit 'sn' ise) saniye */
  reps?: number;
  kg?: number;
  unit?: 'sn' | 'dk';
}

export interface Workout extends Base {
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time?: string;
  type: WorkoutType;
  /** dakika */
  duration: number;
  /** Fitness: çalışılan bölgeler */
  regions?: Region[];
  exercises?: Exercise[];
  /** metre (yüzme, koşu, yürüyüş, bisiklet) */
  distance?: number;
  /** Yüzme */
  pool?: 25 | 50;
  laps?: number;
  styles?: SwimStyle[];
  intensity?: Intensity;
  note?: string;
}

/** Günlük kayıt: id = YYYY-MM-DD */
export interface DayLog extends Base {
  /** bardak */
  water?: number;
  /** saat */
  sleep?: number;
  steps?: number;
  /** kg */
  weight?: number;
  /** 1–5 */
  mood?: number;
  note?: string;
}

export interface Habit extends Base {
  name: string;
  emoji?: string;
  order: number;
  archived?: boolean;
  createdAt: number;
}

/** Alışkanlık işareti: id = habitId_YYYYMMDD */
export interface HabitCheck extends Base {
  habitId: ID;
  date: string;
  done: boolean;
}

export interface Settings {
  /** bardak */
  waterGoal: number;
  glassMl: number;
  sleepGoal: number;
  stepGoal: number;
  weeklyWorkoutGoal: number;
  weightGoal?: number;
  /** cm */
  height?: number;
  /** Antrenman hatırlatma günleri (0 = Pazar) */
  workoutDays: number[];
  workoutTime: string;
  eveningTime: string;
  updatedAt: number;
}

export interface DB {
  version: 1;
  workouts: Record<ID, Workout>;
  days: Record<string, DayLog>;
  habits: Record<ID, Habit>;
  checks: Record<ID, HabitCheck>;
  /** Silinen kayıtlar (mezar taşı): id -> silinme zamanı */
  deleted: Record<ID, number>;
  settings: Settings;
}

/** Sadece bu cihazda tutulan, senkronlanmayan ayarlar */
export interface LocalConfig {
  deviceId: string;
  sync?: {
    token: string;
    gistId?: string;
    lastSyncAt?: number;
    lastError?: string;
  };
  installHintDismissed?: boolean;
}

export const TYPE_LABEL: Record<WorkoutType, string> = {
  yuzme: 'Yüzme',
  fitness: 'Fitness',
  kosu: 'Koşu',
  yuruyus: 'Yürüyüş',
  bisiklet: 'Bisiklet',
  diger: 'Diğer',
};

export const TYPE_EMOJI: Record<WorkoutType, string> = {
  yuzme: '🏊',
  fitness: '🏋️',
  kosu: '🏃',
  yuruyus: '🚶',
  bisiklet: '🚴',
  diger: '✨',
};

export const TYPES: WorkoutType[] = ['yuzme', 'fitness', 'kosu', 'yuruyus', 'bisiklet', 'diger'];

export const REGION_LABEL: Record<Region, string> = {
  karin: 'Karın',
  bacak: 'Bacak',
  kalca: 'Kalça',
  kol: 'Kol',
  gogus: 'Göğüs',
  sirt: 'Sırt',
  omuz: 'Omuz',
  kardiyo: 'Kardiyo',
  tumvucut: 'Tüm vücut',
};

export const REGIONS: Region[] = ['karin', 'bacak', 'kalca', 'kol', 'gogus', 'sirt', 'omuz', 'kardiyo', 'tumvucut'];

export const STYLE_LABEL: Record<SwimStyle, string> = {
  serbest: 'Serbest',
  kurbagalama: 'Kurbağa',
  sirtustu: 'Sırtüstü',
  kelebek: 'Kelebek',
  karisik: 'Karışık',
};

export const INTENSITY_LABEL: Record<Intensity, string> = { 1: 'Hafif', 2: 'Orta', 3: 'Zorlu' };

export const MOODS = ['😣', '🙁', '😐', '🙂', '😄'];
export const MOOD_LABEL = ['Kötü', 'Durgun', 'İdare eder', 'İyi', 'Harika'];

/** Mesafe yazılan türler */
export const hasDistance = (t: WorkoutType) => t === 'yuzme' || t === 'kosu' || t === 'yuruyus' || t === 'bisiklet';

/** İlk açılışta önerilen alışkanlıklar. Sabit id: iki cihaz aynı kaydı üretir, senkronda çift olmaz. */
export const DEFAULT_HABITS: Omit<Habit, 'updatedAt' | 'createdAt'>[] = [
  { id: 'h-esneme', name: 'Esneme / mobilite', emoji: '🧘', order: 1 },
  { id: 'h-sekersiz', name: 'Şekersiz gün', emoji: '🍎', order: 2 },
  { id: 'h-sebze', name: '5 porsiyon sebze-meyve', emoji: '🥗', order: 3 },
  { id: 'h-ekran', name: 'Yatmadan önce ekransız', emoji: '📵', order: 4 },
];

export const defaultSettings = (): Settings => ({
  waterGoal: 8,
  glassMl: 250,
  sleepGoal: 8,
  stepGoal: 8000,
  weeklyWorkoutGoal: 3,
  workoutDays: [1, 3, 5],
  workoutTime: '18:00',
  eveningTime: '21:30',
  updatedAt: 0,
});

export const emptyDB = (): DB => ({
  version: 1,
  workouts: {},
  days: {},
  habits: {},
  checks: {},
  deleted: {},
  settings: defaultSettings(),
});
