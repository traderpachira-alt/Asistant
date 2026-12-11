export type ID = string;

export interface Base {
  id: ID;
  /** Son değişiklik zamanı (ms). Senkron birleştirmesinde büyük olan kazanır. */
  updatedAt: number;
}

export interface Client extends Base {
  name: string;
  phone?: string;
  email?: string;
  /** Varsayılan seans ücreti (₺) */
  fee: number;
  notes?: string;
  archived?: boolean;
  createdAt: number;
}

export type SessionStatus = 'planned' | 'done' | 'cancelled' | 'noshow';
export type SessionMode = 'yuzyuze' | 'online';

export interface Session extends Base {
  clientId: ID;
  /** Yerel saat: YYYY-MM-DDTHH:mm */
  start: string;
  /** dakika */
  duration: number;
  fee: number;
  status: SessionStatus;
  /** İptal / gelmedi durumunda ücret alınacak mı */
  charge?: boolean;
  mode?: SessionMode;
  notes?: string;
  seriesId?: ID;
}

export interface Series extends Base {
  clientId: ID;
  /** YYYY-MM-DD */
  startDate: string;
  /** HH:mm */
  time: string;
  duration: number;
  fee: number;
  intervalWeeks: number;
  /** YYYY-MM-DD (dahil). Yoksa süresiz. */
  endDate?: string;
  mode?: SessionMode;
}

export type PaymentMethod = 'nakit' | 'havale' | 'kart' | 'diger';

export interface Payment extends Base {
  clientId: ID;
  /** YYYY-MM-DD */
  date: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
}

export interface Settings {
  defaultDuration: number;
  defaultFee: number;
  /** Takvim (.ics) hatırlatması: seanstan kaç dk önce */
  reminderMinutes: number;
  /** Takvime aktarırken danışan adı nasıl yazılsın */
  calendarNames: 'initials' | 'full';
  updatedAt: number;
}

export interface DB {
  version: 1;
  clients: Record<ID, Client>;
  sessions: Record<ID, Session>;
  series: Record<ID, Series>;
  payments: Record<ID, Payment>;
  /** Silinen kayıtlar (mezar taşı): id -> silinme zamanı */
  deleted: Record<ID, number>;
  settings: Settings;
}

/** Sadece bu cihazda tutulan, senkronlanmayan ayarlar */
export interface LocalConfig {
  deviceId: string;
  pin?: { salt: string; hash: string; len?: number };
  /** Arka planda kaç dakika kalınca kilitlensin */
  lockAfterMin: number;
  sync?: {
    token: string;
    passphrase: string;
    gistId?: string;
    lastSyncAt?: number;
    lastError?: string;
  };
  installHintDismissed?: boolean;
}

export const emptyDB = (): DB => ({
  version: 1,
  clients: {},
  sessions: {},
  series: {},
  payments: {},
  deleted: {},
  settings: {
    defaultDuration: 50,
    defaultFee: 0,
    reminderMinutes: 60,
    calendarNames: 'initials',
    updatedAt: 0,
  },
});
