import type { Exercise, Region } from '../types';

type Item = Exercise & { region: Region };

const e = (name: string, region: Region, sets = 3, reps = 12, unit?: 'sn' | 'dk'): Item => ({ name, region, sets, reps, unit });

/** Hazır hareket listesi (bölgeye göre). Kullanıcının daha önce yazdıkları da öneriye eklenir. */
export const CATALOG: Item[] = [
  e('Mekik (crunch)', 'karin', 3, 15),
  e('Plank', 'karin', 3, 30, 'sn'),
  e('Yan plank', 'karin', 3, 20, 'sn'),
  e('Bacak kaldırma', 'karin', 3, 12),
  e('Bisiklet mekik', 'karin', 3, 20),
  e('Russian twist', 'karin', 3, 20),
  e('Mountain climber', 'karin', 3, 30, 'sn'),
  e('Squat', 'bacak'),
  e('Lunge', 'bacak', 3, 10),
  e('Leg press', 'bacak'),
  e('Leg extension', 'bacak'),
  e('Leg curl', 'bacak'),
  e('Bulgarian split squat', 'bacak', 3, 8),
  e('Baldır kaldırma (calf raise)', 'bacak', 3, 15),
  e('Kalça köprüsü (glute bridge)', 'kalca', 3, 15),
  e('Hip thrust', 'kalca'),
  e('Donkey kick', 'kalca', 3, 15),
  e('Abductor (bacak açma)', 'kalca', 3, 15),
  e('Sumo squat', 'kalca'),
  e('Biceps curl', 'kol'),
  e('Hammer curl', 'kol'),
  e('Triceps pushdown', 'kol'),
  e('Triceps dips', 'kol', 3, 10),
  e('Overhead triceps extension', 'kol'),
  e('Şınav', 'gogus', 3, 10),
  e('Bench press', 'gogus', 3, 10),
  e('Dumbbell press', 'gogus', 3, 10),
  e('Dumbbell fly', 'gogus'),
  e('Chest press makinesi', 'gogus'),
  e('Lat pulldown', 'sirt'),
  e('Seated row (kürek çekme)', 'sirt'),
  e('Dumbbell row', 'sirt', 3, 10),
  e('Sırt ekstansiyonu', 'sirt', 3, 15),
  e('Superman', 'sirt', 3, 15),
  e('Shoulder press', 'omuz', 3, 10),
  e('Yana açış (lateral raise)', 'omuz'),
  e('Öne kaldırma (front raise)', 'omuz'),
  e('Face pull', 'omuz', 3, 15),
  e('Koşu bandı', 'kardiyo', 1, 15, 'dk'),
  e('Eliptik', 'kardiyo', 1, 15, 'dk'),
  e('Kondisyon bisikleti', 'kardiyo', 1, 15, 'dk'),
  e('İp atlama', 'kardiyo', 3, 60, 'sn'),
  e('Jumping jack', 'kardiyo', 3, 30, 'sn'),
  e('Burpee', 'tumvucut', 3, 10),
  e('Deadlift', 'tumvucut', 3, 8),
  e('Kettlebell swing', 'tumvucut', 3, 15),
  e('Thruster', 'tumvucut', 3, 10),
];

export const UNIT_LABEL = { sn: 'sn', dk: 'dk' } as const;

/** "3 × 12 · 20 kg", "3 × 30 sn" */
export function exerciseSummary(x: Exercise): string {
  const parts: string[] = [];
  if (x.sets && x.reps) parts.push(`${x.sets} × ${x.reps}${x.unit ? ' ' + UNIT_LABEL[x.unit] : ''}`);
  else if (x.reps) parts.push(`${x.reps}${x.unit ? ' ' + UNIT_LABEL[x.unit] : ''}`);
  if (x.kg) parts.push(`${String(x.kg).replace('.', ',')} kg`);
  return parts.join(' · ');
}
