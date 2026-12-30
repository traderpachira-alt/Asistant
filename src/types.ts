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
  /** Uygulamayı kullanmaya başlamadan önceden kalan borç (₺) */
  pastDebt?: number;
  pastDebtNote?: string;
  /** Ertele: bu tarihe kadar planlama listesinde gösterme (YYYY-MM-DD, hariç) */
  planSnoozeUntil?: string;
  notes?: string;
  archived?: boolean;
  createdAt: number;
}

export type SessionStatus = 'planned' | 'done' | 'cancelled' | 'noshow';
export type SessionMode = 'yuzyuze' | 'online';
export type AgeGroup = 'cocuk' | 'ergen' | 'yetiskin';

export const MODE_LABEL: Record<SessionMode, string> = { yuzyuze: 'Yüz yüze', online: 'Online' };
export const AGE_LABEL: Record<AgeGroup, string> = { cocuk: 'Çocuk', ergen: 'Ergen', yetiskin: 'Yetişkin' };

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
  /** Seans tipi: yüz yüze / online */
  mode?: SessionMode;
  /** Yüz yüze seansta ödenen oda kirası (₺). Danışanın borcuna eklenmez; kazançtan düşülür. */
  roomFee?: number;
  /** Yaş grubu */
  ageGroup?: AgeGroup;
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
  /** Haftalık serilerde aralık. Aylık serilerde 4 tutulur (eski sürümler için yaklaşık değer). */
  intervalWeeks: number;
  /** 'monthly': her ay, başlangıç tarihinin ayın kaçıncı günüyse o gün (29–31 kısa aylarda ayın son günü) */
  freq?: 'monthly';
  /** YYYY-MM-DD (dahil). Yoksa süresiz. */
  endDate?: string;
  mode?: SessionMode;
  /** Yüz yüze seanslarda oda kirası (₺) */
  roomFee?: number;
  ageGroup?: AgeGroup;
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
  /** Haftalık planlama günü (0=Pazar … 2=Salı … 6=Cumartesi) */
  planDay?: number;
  /** Haftalık planlama saati HH:mm */
  planTime?: string;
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
  sync?: {
    /** GitHub token (bağlantı kodu). Şifreleme anahtarı da bundan türetilir. */
    token: string;
    gistId?: string;
    lastSyncAt?: number;
    lastError?: string;
    /** Eski sürümden kalan parola: sadece eski veriyi açmak için */
    passphrase?: string;
    /** Değiştirilen eski token'lar: sadece eski veriyi açmak için */
    prevTokens?: string[];
  };
  installHintDismissed?: boolean;
  /** Seans planlarken iPhone Takvimi'ne de ekle (son seçim hatırlanır) */
  addToCalendar?: boolean;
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
