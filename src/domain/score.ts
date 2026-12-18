import { daylightReport } from './daylight';
import { workTriangle } from './worktriangle';
import { acousticReport } from './acoustics';
import type { Floor } from './types';

/**
 * Сводная оценка качества планировки (§4, Ф4): 0–100 баллов из четырёх
 * детерминированных компонент. Это честная UX-оценка для подсказок и
 * слайдов DECK, а не нормативный аудит и не «ИИ-оценка»: все веса
 * открыты и перечислены в notes.
 */
export type QualityScore = {
  total: number;
  parts: {
    daylight: number;
    triangle: number;
    acoustic: number;
    spacing: number;
  };
  notes: string[];
};

const MAX_DAYLIGHT = 30;
const MAX_TRIANGLE = 20;
const MAX_ACOUSTIC = 25;
const MAX_SPACING = 15;

export function qualityScore(floor: Pick<Floor, 'walls' | 'openings' | 'items' | 'roomNames'>): QualityScore {
  const daylight = daylightReport(floor);
  const triangle = workTriangle(floor);
  const acoustic = acousticReport(floor);
  const rooms = daylight.rooms;

  const daylightPart = Math.round(MAX_DAYLIGHT * Math.min(1, daylight.floorRatio / 0.15));

  const trianglePart = !triangle.present
    ? Math.round(MAX_TRIANGLE * 0.6)
    : triangle.rating === 'ok'
      ? MAX_TRIANGLE
      : Math.round(MAX_TRIANGLE * 0.4);

  const weakConflicts = acoustic.conflicts;
  const acousticPart = Math.max(0, MAX_ACOUSTIC - 8 * weakConflicts);

  const smallRooms = rooms.filter(room => room.area > 0 && room.area < 2.5).length;
  const spacingPart = Math.max(0, MAX_SPACING - 5 * smallRooms);

  const notes: string[] = [];
  notes.push('Компоненты: daylight ≤30, triangle ≤20, acoustic ≤25, spacing ≤15; веса открыты.');
  if (!triangle.present) notes.push('Кухонный треугольник не собран — балл нейтральный, не максимальный.');
  if (weakConflicts > 0) notes.push(`Шум/тишина конфликты: ${weakConflicts} — штраф 8 баллов за каждый.`);
  if (smallRooms > 0) notes.push(`Помещений меньше 2.5 м²: ${smallRooms} — штраф 5 баллов за каждое.`);
  notes.push('Оценка — аппроксимация для UI, не замена нормативных расчётов.');

  return {
    total: Math.min(100, daylightPart + trianglePart + acousticPart + spacingPart),
    parts: { daylight: daylightPart, triangle: trianglePart, acoustic: acousticPart, spacing: spacingPart },
    notes,
  };
}