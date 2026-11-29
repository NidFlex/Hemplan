import type { Pt } from './types';

export type Camera3D = {
  rotation: number;
  tilt: number;
  zoom: number;
  center: Pt;
};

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
    depth: -rotatedY * Math.cos(tilt) + point.z * Math.sin(tilt),
  };
}
