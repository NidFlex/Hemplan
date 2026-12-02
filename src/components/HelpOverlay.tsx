type Props = { onClose: () => void };

const hotkeys: Array<[string, string]> = [
  ['V / W / R', 'Выбор · Стена · Комната'],
  ['C / X / M', 'Контур · Снос · Рулетка'],
  ['1 / 2', '2D план · 3D вид'],
  ['Q / E', 'Поворот объекта ±15°'],
  ['Ctrl+D', 'Дубликат выделенного'],
  ['Del', 'Удалить выделенное'],
  ['Enter / Esc', 'Замкнуть контур · отмена / снять выделение'],
  ['Пробел + тяга', 'Панорама плана'],
  ['Колесо', 'Масштаб'],
];

const legend: Array<[string, string]> = [
  ['#5d8fff', 'Розетки 220 В'],
  ['#ffca64', 'Освещение'],
  ['#ff9e3d', 'Силовые 380 В'],
  ['#20e3d6', 'Слаботочка: интернет / ТВ'],
  ['#56c9d8', 'Водоснабжение ХВ/ГВ'],
  ['#8793a4', 'Канализация'],
  ['#a4d17c', 'Вентиляция'],
  ['#d7854c', 'Магистрали (пучки кабелей)'],
  ['#ff3d8a', 'Конфликты и «нет питания»'],
];

export default function HelpOverlay({ onClose }: Props) {
  return (
    <div className="help-backdrop" onClick={onClose}>
      <div className="help-modal" role="dialog" aria-label="Обучение Electroplan" onClick={event => event.stopPropagation()}>
        <header>
          <strong>Быстрый старт · Electroplan</strong>
          <button type="button" aria-label="Закрыть обучение" onClick={onClose}>×</button>
        </header>
        <div className="help-body">
          <section>
            <h3>1 · План и мебель</h3>
            <ol>
              <li><b>Каталог</b>: кликните объект, затем кликните по плану. Призрак под курсором покажет зелёной рамкой, где поставить можно, и магентовой — где нельзя.</li>
              <li><b>Выделение</b>: рядом с объектом откроется меню — размеры, дубликат, поворот, удаление. Угловые квадраты выделения тянут размер мышью.</li>
              <li><b>Контур</b> — своя призма произвольной формы (Enter замыкает). <b>Цепь стен</b> — несколько стен кликами.</li>
              <li>Панель справа — точные размеры, высота и поворот выделенного объекта.</li>
            </ol>
          </section>
          <section>
            <h3>2 · Инженерия</h3>
            <ol>
              <li><b>Авторазводка</b> соединит розетки и свет с коробками и щитом; <b>Магистрали</b> соберут общие пучки.</li>
              <li><b>Автокомплект ВК / ОВ</b> создаст точки воды из сантехники и узлы вентиляции из помещений.</li>
              <li>Инструмент <b>Трассы</b>: тяните участок или колено, клик рядом с трассой добавляет колено.</li>
              <li>Отчёты слева: электрика, щит, спецификация, смета, вода, вентиляция, аудит. Листы ЭМ/ВК/ОВ — PDF под планом.</li>
            </ol>
          </section>
          <section>
            <h3>3 · Горячие клавиши</h3>
            <table>
              <tbody>
                {hotkeys.map(([keys, action]) => (
                  <tr key={keys}><td><kbd>{keys}</kbd></td><td>{action}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h3>4 · Цвета систем</h3>
            <ul className="help-legend">
              {legend.map(([color, label]) => (
                <li key={label}><i style={{ background: color }} />{label}</li>
              ))}
            </ul>
          </section>
        </div>
        <footer>
          <button type="button" className="primary" onClick={onClose}>Понятно, начинаем</button>
        </footer>
      </div>
    </div>
  );
}