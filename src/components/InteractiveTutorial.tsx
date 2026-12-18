import { useEffect, useMemo, useState } from 'react';

export type TutorialState = {
  walls: number;
  doors: number;
  namedRooms: number;
  items: number;
  outlets: number;
  links: number;
  printOpen: boolean;
};

type Step = {
  target: string;
  title: string;
  text: string;
  done: (state: TutorialState) => boolean;
};

const steps: Step[] = [
  {
    target: '[data-tut="new"]',
    title: 'Шаг 1 · Новый проект',
    text: 'Нажми «＋ Новый проект» и выбери «Пустой контур» — начнём чертёж с чистого листа.',
    done: state => state.walls >= 4,
  },
  {
    target: '[data-tut="wall"]',
    title: 'Шаг 2 · Стена',
    text: 'Выбери инструмент «Стена» и протяни перегородку внутри контура — так делятся комнаты. Shift — любой угол.',
    done: state => state.walls >= 5,
  },
  {
    target: '[data-tour="plan"]',
    title: 'Шаг 3 · Дверь',
    text: 'Дважды кликни по стене — появится дверь с дугой открывания. Сторона и петли — в панели у объекта.',
    done: state => state.doors >= 1,
  },
  {
    target: '[data-tour="plan"]',
    title: 'Шаг 4 · Имя комнаты',
    text: 'Дважды кликни внутри комнаты и впиши имя («Кухня», «Спальня») — оно попадёт в экспликацию на листах.',
    done: state => state.namedRooms >= 1,
  },
  {
    target: '[data-tut="catalog"]',
    title: 'Шаг 5 · Мебель',
    text: 'Открой «Мебель и техника», выбери диван или кровать и кликни по плану. Призрак покажет зелёным свободное место.',
    done: state => state.items >= 1,
  },
  {
    target: '[data-tut="catalog"]',
    title: 'Шаг 6 · Розетка',
    text: 'В каталоге выбери розетку и поставь у стены — она примагнитится вплотную, высота h=300 подставится сама.',
    done: state => state.outlets >= 1,
  },
  {
    target: '[data-tut="auto"]',
    title: 'Шаг 7 · Авторазводка',
    text: 'Открой «Авто ▾» → «Авторазводка электрики»: провода от щита к розеткам и свету появятся сами.',
    done: state => state.links >= 1,
  },
  {
    target: '[data-tut="sheet"]',
    title: 'Шаг 8 · Первый лист',
    text: 'Нажми «Электрика · PDF» под планом — готовый лист с высотами, легендой, экспликацией и примечаниями.',
    done: state => state.printOpen,
  },
];

type Props = {
  state: TutorialState;
  onDisable: () => void;
};

export default function InteractiveTutorial({ state, onDisable }: Props) {
  const [index, setIndex] = useState(() => {
    try {
      return Math.min(steps.length, Math.max(0, Number(localStorage.getItem('electroplan.tutorialStep') ?? 0) || 0));
    } catch {
      return 0;
    }
  });
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[index];
  const doneNow = step ? step.done(state) : false;

  useEffect(() => {
    try {
      localStorage.setItem('electroplan.tutorialStep', String(index));
    } catch {
      // приватный режим
    }
  }, [index]);

  useEffect(() => {
    if (!doneNow) return;
    const timer = window.setTimeout(() => {
      setIndex(current => Math.min(steps.length, current + 1));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [doneNow]);

  useEffect(() => {
    if (!step) return;
    const measure = () => {
      const element = document.querySelector(step.target);
      setRect(element ? element.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  const spot = useMemo(() => rect ? {
    left: rect.left - 5,
    top: rect.top - 5,
    width: rect.width + 10,
    height: rect.height + 10,
  } : null, [rect]);

  if (!step) {
    return (
      <div className="coach-card tutorial-card" style={{ left: '50%', top: '40%', transform: 'translate(-50%, -50%)', width: 340 }}>
        <span className="coach-count">Обучение завершено</span>
        <strong>Готово! Ты создал первый чертёж 🎉</strong>
        <p>Стены, дверь, комната с именем, мебель, розетка, авторазводка и PDF-лист — теперь ты знаешь, за что отвечает каждый инструмент. Обучение можно включить снова кнопкой 🎓 в тулбаре.</p>
        <div className="coach-actions">
          <button type="button" className="primary" onClick={onDisable}>Завершить обучение</button>
        </div>
      </div>
    );
  }

  const cardWidth = Math.min(330, window.innerWidth - 24);
  const below = rect ? rect.bottom + 14 : window.innerHeight - 220;
  const cardTop = rect && below + 200 > window.innerHeight ? Math.max(12, rect.top - 200 - 14) : below;
  const cardLeft = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12)) : 12;

  return (
    <div className="coach-tour tutorial" role="dialog" aria-label="Пошаговое обучение">
      {spot && <div className="coach-spot" style={spot} />}
      <div className="coach-card tutorial-card shell-glass-2" style={{ top: cardTop, left: cardLeft, width: cardWidth }}>
        <span className="coach-count">{step.title} · {index + 1}/{steps.length}</span>
        <strong>{doneNow ? '✓ Получилось!' : step.title.split('·')[1]?.trim()}</strong>
        <p>{step.text}</p>
        <div className="tutorial-dots">
          {steps.map((candidate, dotIndex) => (
            <i key={candidate.title} className={dotIndex < index ? 'done' : dotIndex === index ? 'current' : ''} />
          ))}
        </div>
        <div className="coach-actions">
          <button type="button" className="ghost" onClick={onDisable}>Выключить обучение</button>
          <button type="button" onClick={() => setIndex(current => Math.min(steps.length, current + 1))}>Пропустить шаг</button>
        </div>
      </div>
    </div>
  );
}