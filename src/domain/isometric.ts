import type { Pt } from './types';

export type Camera3D = {
  rotation: number;
  tilt: number;
  zoom: number;
  center: Pt;
};

export type WalkCamera = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
};

export type CameraSpace = { right: number; up: number; forward: number };

export function toCameraSpace(point: Pt & { z: number }, camera: WalkCamera): CameraSpace {
  const yaw = camera.yaw * Math.PI / 180;
  const pitch = camera.pitch * Math.PI / 180;
  const dx = point.x - camera.x;
  const dy = point.y - camera.y;
  const dz = point.z - camera.z;
  const horizontal = dx * Math.sin(yaw) + dy * Math.cos(yaw);
  const right = dx * Math.cos(yaw) - dy * Math.sin(yaw);
  return {
    right,
    up: horizontal * Math.sin(pitch) + dz * Math.cos(pitch),
    forward: horizontal * Math.cos(pitch) - dz * Math.sin(pitch),
  };
}

export function projectCameraSpace(
  space: CameraSpace,
  viewport: { width: number; height: number; scale: number },
): Pt & { depth: number } {
  const focal = viewport.height / (2 * Math.tan((60 * Math.PI / 180) / 2));
  const forward = Math.max(0.05, space.forward);
  return {
    x: viewport.width / 2 + (space.right / forward) * focal,
    y: viewport.height / 2 - (space.up / forward) * focal,
    depth: -space.forward,
  };
}

// Отсечение многоугольника по ближней плоскости (forward >= near),
// чтобы геометрия за камерой не «выворачивалась» на экран.
export function clipNearPlane(spaces: CameraSpace[], near = 0.05): CameraSpace[] {
  const out: CameraSpace[] = [];
  for (let index = 0; index < spaces.length; index++) {
    const current = spaces[index];
    const next = spaces[(index + 1) % spaces.length];
    const currentIn = current.forward >= near;
    const nextIn = next.forward >= near;
    if (currentIn) out.push(current);
    if (currentIn !== nextIn) {
      const t = (near - current.forward) / (next.forward - current.forward);
      out.push({
        right: current.right + (next.right - current.right) * t,
        up: current.up + (next.up - current.up) * t,
        forward: near,
      });
    }
  }
  return out;
}

export type ProjectedPoint = Pt & { depth: number };

export function projectPoint3D(
  point: Pt & { z: number },
  camera: Camera3D,
  viewport: { width: number; height: number; scale: number },
): ProjectedPoint {
  const rotation = camera.rotation * Math.PI / 180;
  const tilt = camera.tilt * Math.PI / 180;
  const dx = point.x - camera.center.x;
  const dy = point.y - camera.center.y;
  const rotatedX = dx * Math.cos(rotation) - dy * Math.sin(rotation);
  const rotatedY = dx * Math.sin(rotation) + dy * Math.cos(rotation);
  return {
    x: viewport.width / 2 + rotatedX * viewport.scale,
    y: viewport.height * 0.52 + (rotatedY * Math.sin(tilt) - point.z * Math.cos(tilt)) * viewport.scale,
    // Глубина растёт к камере (низ экрана = ближе) и вверх по z:
    // painter's algorithm рисует дальнее первым, ближнее поверх.
    depth: rotatedY * Math.cos(tilt) + point.z * Math.sin(tilt),
  };
}
