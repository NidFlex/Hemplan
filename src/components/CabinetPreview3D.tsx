import { useEffect, useRef, useState } from 'react';
import {
  buildCabinetParts,
  cabinetFootprint,
  cabinetTotalHeight,
  type CabinetModule,
} from '../domain/cabinet';

type Props = { module: CabinetModule };
type Camera = { rot: number; tilt: number; zoom: number };
type Projected = { x: number; y: number; depth: number };
type Face = { points: Projected[]; depth: number; fill: string; stroke: string };
type Gesture = { x: number; y: number; camera: Camera };

function shade(color: string, factor: number) {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  const red = Math.min(255, Math.round(((value >> 16) & 255) * factor));
  const green = Math.min(255, Math.round(((value >> 8) & 255) * factor));
  const blue = Math.min(255, Math.round((value & 255) * factor));
  return `rgb(${red} ${green} ${blue})`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function CabinetPreview3D({ module }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const [camera, setCamera] = useState<Camera>({ rot: 32, tilt: 58, zoom: 1 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const ratio = clamp(window.devicePixelRatio || 1, 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const glow = context.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.45, width * 0.7);
      glow.addColorStop(0, 'rgba(61,123,255,.16)');
      glow.addColorStop(1, 'rgba(61,123,255,0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      const angle = camera.rot * Math.PI / 180;
      const tilt = camera.tilt * Math.PI / 180;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const ce = Math.cos(tilt);
      const se = Math.sin(tilt);
      const span = Math.max(module.W, module.D, cabinetTotalHeight(module)) * 1.7;
      const scale = Math.min(width, height) / span * camera.zoom;
      const project = (x: number, y: number, z: number): Projected => {
        const dx = x - module.W / 2;
        const dy = y - module.D / 2;
        const rx = dx * ca - dy * sa;
        const ry = dx * sa + dy * ca;
        return {
          x: width / 2 + rx * scale,
          y: height * 0.5 + (ry * se - z * ce) * scale,
          depth: -ry * ce + z * se,
        };
      };

      const faces: Face[] = [];
      const litFactor = (nx: number, ny: number) => {
        const length = Math.max(0.001, Math.hypot(nx, ny));
        return 0.5 + 0.36 * clamp(nx / length * 0.55 + ny / length * 0.83, -1, 1);
      };
      const addTopFace = (upper: Projected[], color: string, bias: number) => {
        faces.push({
          points: upper,
          depth: upper.reduce((sum, point) => sum + point.depth, 0) / upper.length + bias,
          fill: shade(color, 1.18),
          stroke: shade(color, 0.78),
        });
      };
      const addBox = (
        x: number, y: number, w: number, d: number,
        z0: number, z1: number, color: string, bias = 0,
      ) => {
        const corners = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
        const lower = corners.map(([cx, cy]) => project(cx, cy, z0));
        const upper = corners.map(([cx, cy]) => project(cx, cy, z1));
        const edges = [[0, 1], [1, 2], [2, 3], [3, 0]];
        for (const [i, j] of edges) {
          const points = [lower[i], lower[j], upper[j], upper[i]];
          const lit = litFactor(corners[j][0] - corners[i][0], corners[j][1] - corners[i][1]);
          faces.push({
            points,
            depth: points.reduce((sum, point) => sum + point.depth, 0) / 4 + bias,
            fill: shade(color, lit),
            stroke: shade(color, lit * 0.66),
          });
        }
        addTopFace(upper, color, bias);
      };
      const addExtrusion = (
        polygon: Array<{ x: number; y: number }>,
        z0: number, z1: number, color: string, bias = 0,
      ) => {
        if (z1 - z0 <= 0.0005) return;
        const lower = polygon.map(point => project(point.x, point.y, z0));
        const upper = polygon.map(point => project(point.x, point.y, z1));
        for (let index = 0; index < polygon.length; index++) {
          const next = (index + 1) % polygon.length;
          const points = [lower[index], lower[next], upper[next], upper[index]];
          const lit = litFactor(polygon[next].x - polygon[index].x, polygon[next].y - polygon[index].y);
          faces.push({
            points,
            depth: points.reduce((sum, point) => sum + point.depth, 0) / 4 + bias,
            fill: shade(color, lit),
            stroke: shade(color, lit * 0.66),
          });
        }
        addTopFace(upper, color, bias);
      };

      const footprint = cabinetFootprint(module);
      const base = footprint ?? [
        { x: 0, y: 0 },
        { x: module.W, y: 0 },
        { x: module.W, y: module.D },
        { x: 0, y: module.D },
      ];
      faces.push({
        points: base.map(point => project(point.x, point.y, 0)),
        depth: -9,
        fill: '#172233',
        stroke: '#34445a',
      });

      const parts = buildCabinetParts(module);
      if (footprint) {
        const plinth = parts.find(part => part.kind === 'plinth');
        if (plinth) addExtrusion(footprint, plinth.z0, plinth.z1, plinth.color);
        addExtrusion(footprint, module.e + module.p, module.e + module.p + module.H, module.bc);
        for (const part of parts) {
          if (!['door', 'drawer', 'sliding-door', 'handle'].includes(part.kind)) continue;
          addBox(part.x, part.y, part.w, part.d, part.z0, Math.max(part.z0 + 0.008, part.z1), part.color, 0.004);
        }
        const countertop = parts.find(part => part.kind === 'countertop');
        if (countertop) {
          const topPolygon = footprint.map(point => ({ x: point.x - module.ov, y: point.y - module.ov }));
          addExtrusion(topPolygon, countertop.z0, countertop.z1, countertop.color, 0.005);
        }
      } else {
        for (const part of parts) {
          addBox(
            part.x, part.y, part.w, part.d,
            part.z0, Math.max(part.z0 + 0.008, part.z1),
            part.color, part.kind === 'countertop' ? 0.003 : 0,
          );
        }
      }

      faces.sort((left, right) => left.depth - right.depth);
      for (const face of faces) {
        context.beginPath();
        face.points.forEach((point, index) => {
          if (index === 0) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
        });
        context.closePath();
        context.fillStyle = face.fill;
        context.fill();
        context.strokeStyle = face.stroke;
        context.lineWidth = 0.7;
        context.stroke();
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setCamera(current => ({
        ...current,
        zoom: clamp(current.zoom * Math.exp(-event.deltaY * 0.0016), 0.4, 3),
      }));
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      observer.disconnect();
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, [module, camera]);

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = { x: event.clientX, y: event.clientY, camera };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const rot = (((gesture.camera.rot + (event.clientX - gesture.x) * 0.5) % 360) + 360) % 360;
    setCamera({
      rot,
      tilt: clamp(gesture.camera.tilt + (event.clientY - gesture.y) * 0.2, 16, 90),
      zoom: gesture.camera.zoom,
    });
  }

  return (
    <div className="cabinet-preview3d">
      <canvas
        ref={canvasRef}
        className="cabinet-preview-canvas"
        role="img"
        aria-label={`3D-модуль ${module.name}: тяните для поворота, колесо для масштаба`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => { gestureRef.current = null; }}
        onPointerCancel={() => { gestureRef.current = null; }}
        onContextMenu={event => event.preventDefault()}
      />
      <div className="cabinet-preview-hint">Тяните — поворот · колесо — масштаб</div>
    </div>
  );
}