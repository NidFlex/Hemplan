import { describe, expect, it } from 'vitest';
import { createStarterProject } from './seed';
import { buildFurniture } from './furniture3d';
import { buildCabinetParts, normalizeCabinetModule } from './cabinet';

const finite = (value: number) => Number.isFinite(value);

describe('3D-геометрия демо-проекта', () => {
  const project = createStarterProject();
  const floor = project.floors[0];

  it('каждый предмет демо рендерит непустые части без NaN', () => {
    expect(floor.items.length).toBeGreaterThan(0);
    for (const item of floor.items) {
      if (item.module) {
        const module = normalizeCabinetModule(item.module);
        expect(module, `модуль предмета ${item.id}`).not.toBeNull();
        const parts = buildCabinetParts(module!);
        expect(parts.length, `корпус ${item.id}`).toBeGreaterThan(0);
        for (const part of parts) {
          expect(finite(part.x) && finite(part.y) && finite(part.w) && finite(part.d) && finite(part.z0) && finite(part.z1)).toBe(true);
          expect(part.w).toBeGreaterThan(0);
          expect(part.d).toBeGreaterThan(0);
        }
      } else {
        const parts = buildFurniture(item);
        expect(parts.length, `мебель ${item.id}`).toBeGreaterThan(0);
        for (const part of parts) {
          expect(finite(part.x) && finite(part.y) && finite(part.z)).toBe(true);
        }
      }
    }
  });

  it('границы демо-пола корректны', () => {
    const xs = floor.walls.flatMap(wall => [wall.a.x, wall.b.x]);
    const ys = floor.walls.flatMap(wall => [wall.a.y, wall.b.y]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1);
  });
});