import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { usePresentationStore } from '../state/presentation';
import { buildRooms } from '../domain/geometry';
import { daylightReport } from '../domain/daylight';
import { workTriangle } from '../domain/worktriangle';
import { acousticReport } from '../domain/acoustics';
import { qualityScore } from '../domain/score';
import { buildBeatClock, beatIndexAt, loopElapsed } from '../domain/beat-clock';
import type { PrintSystem } from '../domain/print-sheets';
import type { PresentationMode } from '../domain/url-state';

/**
 * Презентационная оболочка (§4, Ф7): плавающая стеклянная карточка над
 * сценой для режимов deck/story/kiosk/print/how. Контент — честные агрегаты
 * доменных модулей Ф4/Ф7; в edit-режиме не рендерится.
 */
interface PresentationOverlayProps {
  mode: PresentationMode;
  onPrint: (system: PrintSystem) => void;
  onOpenHelp: () => void;
}

const SLIDE_COUNT = 9;
const STORY_DWELL_MS = 6000;
const KIOSK_DWELL_MS = 8000;

const RUSSIAN_RATING: Record<string, string> = {
  none: 'нет остекления',
  low: 'мало',
  moderate: 'средне',
  high: 'хорошо',
  ok: 'в норме',
  tight: 'тесно',
  spread: 'растянут',
};

export default function PresentationOverlay({ mode, onPrint, onOpenHelp }: PresentationOverlayProps) {
  const project = useStore(state => state.project);
  const floorId = useStore(state => state.floorId);
  const slide = usePresentationStore(state => state.slide);
  const setSlide = usePresentationStore(state => state.setSlide);
  const [elapsed, setElapsed] = useState(0);

  const floor = useMemo(
    () => project?.floors.find(f => f.id === floorId) ?? project?.floors[0] ?? null,
    [project, floorId],
  );

  const analysis = useMemo(() => {
    if (!floor) return null;
    const { rooms } = buildRooms(floor);
    return {
      rooms,
      daylight: daylightReport(floor),
      triangle: workTriangle(floor),
      acoustic: acousticReport(floor),
      score: qualityScore(floor),
    };
  }, [floor]);

  useEffect(() => {
    if (mode !== 'story' && mode !== 'kiosk') return;
    const dwell = mode === 'kiosk' ? KIOSK_DWELL_MS : STORY_DWELL_MS;
    const clock = buildBeatClock(SLIDE_COUNT, dwell);
    const startedAt = Date.now();
    // Первый тик асинхронный (setTimeout 0) — без синхронного setState внутри effect.
    const tick = () => {
      const raw = Date.now() - startedAt;
      const value = mode === 'kiosk' ? loopElapsed(raw, clock.totalMs) : raw;
      setSlide(beatIndexAt(clock, value));
      setElapsed(value);
    };
    const id = window.setInterval(tick, 250);
    const first = window.setTimeout(tick, 0);
    return () => { window.clearInterval(id); window.clearTimeout(first); };
  }, [mode, setSlide]);

  const slides: Array<{ title: string; body: ReactNode }> = analysis
    ? [
        {
          title: 'Обзор',
          body: (
            <p>
              {project?.name ?? 'Проект'} · {analysis.rooms.length} помещений ·{' '}
              {analysis.rooms.reduce((sum, room) => sum + room.area, 0).toFixed(1)} м² суммарно.
              Остекление этажа: {analysis.daylight.floorGlassArea.toFixed(2)} м²
              ({Math.round(analysis.daylight.floorRatio * 100)}% площади).
            </p>
          ),
        },
        {
          title: 'Свет по помещениям',
          body: (
            <table className="deck-table">
              <thead>
                <tr><th>Помещение</th><th>Площадь</th><th>Остекление</th><th>Оценка</th></tr>
              </thead>
              <tbody>
                {analysis.daylight.rooms.map(room => (
                  <tr key={room.roomId}>
                    <td>{room.name}</td>
                    <td>{room.area.toFixed(1)} м²</td>
                    <td>{room.glassArea.toFixed(2)} м²</td>
                    <td>{RUSSIAN_RATING[room.rating] ?? room.rating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ),
        },
        {
          title: 'Рабочий треугольник',
          body: analysis.triangle.present ? (
            <p>
              Периметр {analysis.triangle.perimeter.toFixed(2)} м —{' '}
              {RUSSIAN_RATING[analysis.triangle.rating] ?? analysis.triangle.rating}.{' '}
              Точки: {analysis.triangle.points.map(p => `${p.role} (${p.x.toFixed(1)}; ${p.y.toFixed(1)})`).join(', ')}.
            </p>
          ) : (
            <p>Не хватает ролей: {analysis.triangle.missing.join(', ') || '—'}. Поставьте мойку, плиту и холодильник.</p>
          ),
        },
        {
          title: 'Акустика',
          body: (
            <p>
              Шумных помещений: {analysis.acoustic.noisyRooms.length}, тихих: {analysis.acoustic.quietRooms.length},
              конфликтов «шум↔тишина» со слабым соседством: {analysis.acoustic.conflicts}.
              {analysis.acoustic.conflicts > 0 && ' Разнесите источники шума от тихих зон по капитальным стенам.'}
            </p>
          ),
        },
        {
          title: 'Оценка планировки',
          body: (
            <>
              <p>
                Итого {analysis.score.total}/100 · свет {analysis.score.parts.daylight}/30 ·
                треугольник {analysis.score.parts.triangle}/20 · акустика {analysis.score.parts.acoustic}/25 ·
                простор {analysis.score.parts.spacing}/15.
              </p>
              {/* Дисклеймер (§5.8, §13.6): оценка — детерминированная формула, не проект */}
              <p className="deck-disclaimer">Оценочный расчёт. Не заменяет проект вентиляции и инсоляции.</p>
            </>
          ),
        },
        {
          title: 'Замечания',
          body: (
            <ul className="deck-notes">
              {analysis.score.notes.map((note, i) => <li key={i}>{note}</li>)}
            </ul>
          ),
        },
        {
          title: 'Печатный лист',
          body: (
            <div className="deck-nav">
              <button type="button" onClick={() => onPrint('elec')}>Электрика</button>
              <button type="button" onClick={() => onPrint('water')}>ВК</button>
              <button type="button" onClick={() => onPrint('vent')}>Вентиляция</button>
            </div>
          ),
        },
        {
          title: 'Как пользоваться',
          body: (
            <div className="deck-nav">
              <button type="button" onClick={onOpenHelp}>Открыть обучение</button>
            </div>
          ),
        },
      ]
    : [];

  const progress = mode === 'story' || mode === 'kiosk'
    ? Math.min(1, elapsed / (SLIDE_COUNT * (mode === 'kiosk' ? KIOSK_DWELL_MS : STORY_DWELL_MS)))
    : (slide + 1) / SLIDE_COUNT;

  return (
    <div className="presentation-layer">
      <div className="deck-card shell-glass-2" data-export-frame="deck-card">
        <header className="deck-head">
          <span className="eyebrow">
            {mode === 'story' ? 'ИСТОРИЯ' : mode === 'kiosk' ? 'КИОСК' : mode === 'print' ? 'ПЕЧАТЬ' : mode === 'how' ? 'КАК' : 'КОЛОДА'}
            {' '}· {String(slide).padStart(2, '0')}/08
          </span>
          <h2>{slides[slide]?.title ?? 'Слайд'}</h2>
        </header>
        <div className="deck-body">{slides[slide]?.body ?? <p>Откройте проект, чтобы собрать слайды.</p>}</div>
        <div className="deck-progress" aria-hidden="true"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        {mode === 'deck' && (
          <div className="deck-nav" role="group" aria-label="Навигация колоды">
            <button type="button" onClick={() => setSlide(slide - 1)} disabled={slide === 0}>←</button>
            <button type="button" onClick={() => setSlide(slide + 1)} disabled={slide === SLIDE_COUNT - 1}>→</button>
            <span className="deck-dots">
              {slides.map((_, i) => (
                <button key={i} type="button" className={i === slide ? 'on' : ''} onClick={() => setSlide(i)} aria-label={`Слайд ${i}`} />
              ))}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}