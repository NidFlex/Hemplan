import { useMemo, useState } from 'react';
import { buildRooms } from '../domain/geometry';
import { projectTemplates } from '../domain/project-templates';
import {
  buildWizardProject,
  defaultWizardOptions,
  suggestRoomName,
  wizardBaseFloor,
  type WizardOptions,
} from '../domain/project-wizard';
import type { Project } from '../domain/types';

type Props = {
  onCreate: (project: Project) => void;
  onClose: () => void;
};

const steps = ['Шаблон', 'Габариты', 'Помещения', 'Инженерия', 'Готово'];

export default function NewProjectWizard({ onCreate, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [options, setOptions] = useState<WizardOptions>(defaultWizardOptions);
  const patch = (part: Partial<WizardOptions>) => setOptions(current => ({ ...current, ...part }));

  const { templateId, width, depth } = options;
  const floor = useMemo(
    () => wizardBaseFloor({ templateId, width, depth }),
    [templateId, width, depth],
  );
  const rooms = useMemo(() => buildRooms(floor).rooms, [floor]);
  const bounds = useMemo(() => {
    const xs = floor.walls.flatMap(wall => [wall.a.x, wall.b.x]);
    const ys = floor.walls.flatMap(wall => [wall.a.y, wall.b.y]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }, [floor]);
  const totalArea = rooms.reduce((sum, room) => sum + room.area, 0);

  function create() {
    onCreate(buildWizardProject(options));
  }

  return (
    <div className="wizard-backdrop" onClick={onClose}>
      <div className="wizard-modal" role="dialog" aria-label="Мастер нового проекта" onClick={event => event.stopPropagation()}>
        <header>
          <strong>Мастер нового проекта</strong>
          <button type="button" aria-label="Закрыть мастер" onClick={onClose}>×</button>
        </header>
        <ol className="wizard-steps">
          {steps.map((label, index) => (
            <li key={label} className={index === step ? 'current' : index < step ? 'done' : ''}>
              <i>{index + 1}</i>{label}
            </li>
          ))}
        </ol>
        <div className="wizard-body">
          <div className="wizard-fields">
            {step === 0 && (
              <div className="wizard-templates">
                {projectTemplates.map(template => (
                  <button
                    key={template.id}
                    type="button"
                    className={options.templateId === template.id ? 'active' : ''}
                    onClick={() => patch({ templateId: template.id, name: template.name })}
                  >
                    <strong>{template.name}</strong>
                    <span>{template.description}</span>
                  </button>
                ))}
              </div>
            )}
            {step === 1 && (
              options.templateId === 'blank' ? (
                <>
                  <label>Ширина контура (м)
                    <input type="number" step="0.5" min="3" max="20" value={options.width} onChange={event => patch({ width: Number(event.target.value) || 3 })} />
                  </label>
                  <label>Глубина контура (м)
                    <input type="number" step="0.5" min="3" max="20" value={options.depth} onChange={event => patch({ depth: Number(event.target.value) || 3 })} />
                  </label>
                  <p className="wizard-note">Внутренние стены и двери добавите инструментами «Стена», «Комната» и «Цепь стен» после создания.</p>
                </>
              ) : (
                <p className="wizard-note">Шаблон уже содержит планировку с дверями и окнами. Габариты заданы шаблоном; помещения можно переименовать на следующем шаге.</p>
              )
            )}
            {step === 2 && (
              <div className="wizard-rooms">
                {rooms.map((room, index) => (
                  <label key={room.key}>
                    <span>{room.area.toFixed(1)} м²</span>
                    <input
                      value={options.roomNames[room.key] ?? suggestRoomName(room, index, rooms)}
                      maxLength={40}
                      onChange={event => patch({ roomNames: { ...options.roomNames, [room.key]: event.target.value } })}
                    />
                  </label>
                ))}
                {rooms.length === 0 && <p className="wizard-note">Контур не замкнут — помещения не распознаны.</p>}
              </div>
            )}
            {step === 3 && (
              <>
                <label className="wizard-check">
                  <input type="checkbox" checked={options.electrical} onChange={event => patch({ electrical: event.target.checked })} />
                  Автоэлектрика: щит, коробки, свет и розетки по помещениям
                </label>
                <label className="wizard-check">
                  <input type="checkbox" checked={options.ventilation} onChange={event => patch({ ventilation: event.target.checked })} />
                  Автовентиляция: шахты и вытяжка по помещениям
                </label>
                <label>Плита
                  <select value={options.stove} onChange={event => patch({ stove: event.target.value as 'el' | 'gas' })}>
                    <option value="el">Электрическая</option>
                    <option value="gas">Газовая</option>
                  </select>
                </label>
                <p className="wizard-note">Воду добавите «Автокомплектом ВК» после расстановки сантехники.</p>
              </>
            )}
            {step === 4 && (
              <>
                <label>Название проекта
                  <input value={options.name} maxLength={80} onChange={event => patch({ name: event.target.value })} />
                </label>
                <ul className="wizard-summary">
                  <li>Помещений: <b>{rooms.length}</b> · площадь <b>{totalArea.toFixed(1)} м²</b></li>
                  <li>Электрика: <b>{options.electrical ? `${rooms.length * 3 + 1} узлов` : 'вручную'}</b></li>
                  <li>Вентиляция: <b>{options.ventilation ? 'авто' : 'вручную'}</b> · плита <b>{options.stove === 'el' ? 'электрическая' : 'газовая'}</b></li>
                </ul>
              </>
            )}
          </div>
          <svg className="wizard-preview" viewBox={`${bounds.x - 0.4} ${bounds.y - 0.4} ${bounds.w + 0.8} ${bounds.h + 0.8}`} role="img" aria-label="Предпросмотр планировки">
            {rooms.map(room => (
              <g key={room.key}>
                <rect x={room.bbox.x} y={room.bbox.y} width={room.bbox.w} height={room.bbox.h} fill="#16202e" stroke="#293749" strokeWidth="0.02" />
                <text x={room.centroid.x} y={room.centroid.y} textAnchor="middle" fill="#9aa8bb" fontSize="0.28">
                  {options.roomNames[room.key] ?? room.name}
                </text>
                <text x={room.centroid.x} y={room.centroid.y + 0.34} textAnchor="middle" fill="#5e7096" fontSize="0.2">
                  {room.area.toFixed(1)} м²
                </text>
              </g>
            ))}
            {floor.walls.map(wall => (
              <line key={wall.id} x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y} stroke="#8fa0bd" strokeWidth={wall.thickness} />
            ))}
            {floor.openings.map(opening => {
              const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
              if (!wall) return null;
              const dx = wall.b.x - wall.a.x;
              const dy = wall.b.y - wall.a.y;
              const length = Math.hypot(dx, dy) || 1;
              const cx = wall.a.x + dx / length * opening.offset;
              const cy = wall.a.y + dy / length * opening.offset;
              return <circle key={opening.id} cx={cx} cy={cy} r="0.12" fill="#57e6bf" />;
            })}
          </svg>
        </div>
        <footer>
          <button type="button" onClick={onClose}>Отмена</button>
          <div>
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)}>Назад</button>}
            {step < steps.length - 1
              ? <button type="button" className="primary" onClick={() => setStep(step + 1)}>Далее</button>
              : <button type="button" className="primary" onClick={create}>Создать проект</button>}
          </div>
        </footer>
      </div>
    </div>
  );
}