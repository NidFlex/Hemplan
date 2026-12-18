import { useEffect, useMemo, useState } from 'react';

type Step = { selector: string; title: string; text: string };

const steps: Step[] = [
  { selector: '[data-tour="tools"]', title: 'Инструменты по группам', text: 'Выбор и правка, рисование, инженерные трассы. На каждой кнопке — подсказка: что она делает и какая клавиша её включает.' },
  { selector: '[data-tour="auto"]', title: 'Автооперации инженерии', text: 'Авторазводка, сборка пучков, автокомплекты ВК и ОВ спрятаны в меню «Авто», чтобы панель оставалась спокойной.' },
  { selector: '[data-tour="catalog"]', title: 'Мебель и техника', text: 'Каталог: мебель, двери и окна, техника и инженерные точки. Клик по карточке, затем по плану: призрак зелёный — место свободное, магентовый — пересечение (поставить можно, конфликт подсветится).' },
  { selector: '[data-tour="plan"]', title: 'План этажа', text: 'Тяните объекты мышью или пальцем, угловые квадраты меняют размер, двойной клик открывает конструктор. Пустое место — панорама, колесо или пинч — масштаб.' },
  { selector: '[data-tour="legend"]', title: 'Легенда систем', text: 'Цвета всех систем: розетки, свет, силовые, слаботочка, вода, канализация, вентиляция, пучки. Те же цвета — в PDF-листах.' },
  { selector: '[data-tour="sheets"]', title: 'PDF-листы', text: 'Электрика (без мебели, с высотами установки розеток), вода и канализация, вентиляция — альбомные листы A3 с расчётами и легендой.' },
  { selector: '[data-tour="sections"]', title: 'Разделы и отчёты', text: 'Электрика, щит, спецификация, смета, вода, вентиляция, аудит — все отчёты считаются из одного документа проекта.' },
  { selector: '[data-tour="status"]', title: 'Статус, автосохранение и отмена', text: 'Нормы, нагрузки и смета внизу; проект автосохраняется в браузере. ↺/↻ или Ctrl+Z возвращают любое действие, уведомления тоже предлагают отмену.' },
];

type Props = { onClose: () => void };

export default function CoachTour({ onClose }: Props) {
  const available = useMemo(() => steps.filter(step => document.querySelector(step.selector)), []);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = available[index];

  useEffect(() => {
    if (available.length === 0) onClose();
  }, [available.length, onClose]);

  useEffect(() => {
    if (!step) return;
    const measure = () => {
      const element = document.querySelector(step.selector);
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function finish() {
    try {
      localStorage.setItem('electroplan.tourSeen', '1');
    } catch {
      // приватный режим — тур просто закрываем
    }
    onClose();
  }

  if (!step) return null;
  const pad = 5;
  const spot = rect ? {
    left: rect.left - pad,
    top: rect.top - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  } : null;
  const cardWidth = Math.min(320, window.innerWidth - 24);
  const below = rect ? rect.bottom + 14 : window.innerHeight / 2;
  const cardTop = rect && below + 190 > window.innerHeight ? Math.max(12, rect.top - 190 - 14) : below;
  const cardLeft = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12)) : 12;

  return (
    <div className="coach-tour" role="dialog" aria-label="Тур по интерфейсу">
      {spot && <div className="coach-spot" style={spot} />}
      <div className="coach-card shell-glass-2" style={{ top: cardTop, left: cardLeft, width: cardWidth }}>
        <span className="coach-count">Шаг {index + 1} из {available.length}</span>
        <strong>{step.title}</strong>
        <p>{step.text}</p>
        <div className="coach-actions">
          <button type="button" className="ghost" onClick={finish}>Пропустить</button>
          <div>
            {index > 0 && <button type="button" onClick={() => setIndex(index - 1)}>Назад</button>}
            {index < available.length - 1
              ? <button type="button" className="primary" onClick={() => setIndex(index + 1)}>Далее</button>
              : <button type="button" className="primary" onClick={finish}>Готово</button>}
          </div>
        </div>
      </div>
    </div>
  );
}