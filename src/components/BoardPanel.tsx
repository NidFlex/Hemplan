import { layoutElectricalBoard } from '../domain/board';
import type { ElectricalCalculation } from '../domain/electrical';

type Props = {
  calculation: ElectricalCalculation;
};

export default function BoardPanel({ calculation }: Props) {
  const layout = layoutElectricalBoard(calculation);

  return (
    <div className="board-panel">
      <section className="rooms-panel" aria-labelledby="board-title">
        <div className="panel-title">
          <span id="board-title">МОДУЛЬНАЯ СХЕМА ЩИТА · V43</span>
          <span>{layout.brand}</span>
        </div>
        <div className="board-summary">
          <div><span>КОРПУС</span><strong>{layout.enclosureName}</strong><small>{layout.enclosureModules} мод. · {layout.enclosureArticle}</small></div>
          <div><span>ЗАНЯТО</span><strong>{layout.requiredModules} мод.</strong><small>Ввод, защита и групповые аппараты</small></div>
          <div><span>РЕЗЕРВ КОРПУСА</span><strong>{layout.reserveModules} мод.</strong><small>{layout.rails.length} DIN-рейк · по 12 модулей</small></div>
        </div>
        <div className="board-rails">
          {layout.rails.map(rail => (
            <section className="board-rail-row" key={rail.number} aria-label={`DIN-рейка ${rail.number}`}>
              <span className="board-rail-label">DIN {rail.number}<small>{rail.usedModules}/12</small></span>
              <div className="board-rail">
                {rail.devices.map(device => (
                  <article
                    className={`board-device board-device-${device.kind}`}
                    key={device.id}
                    style={{ gridColumn: `span ${Math.min(device.modules, 12)}` }}
                    title={`${device.name} · ${device.article} · ${device.detail}`}
                    aria-label={`${device.label}, ${device.name}, ${device.modules} модулей`}
                  >
                    <strong>{device.label}</strong>
                    <small>{device.modules}м</small>
                  </article>
                ))}
                {Array.from({ length: rail.freeModules }, (_, index) => (
                  <div className="board-slot" key={`free-${index}`} aria-label="Свободное место на рейке" />
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="board-legend">
          <span><i className="board-legend-main" />Ввод и защита</span>
          <span><i className="board-legend-out" />Розетки</span>
          <span><i className="board-legend-light" />Освещение</span>
          <span><i className="board-legend-power" />Силовые</span>
          <span><i className="board-legend-wet" />Влажные помещения</span>
          <span><i className="board-legend-net" />Слаботочные</span>
        </div>
        <p className="electrical-disclaimer">Предварительная модульная компоновка по расчётным аппаратам v43; проверяйте совместимость конкретных устройств, селективность и требования производителя перед монтажом.</p>
      </section>
      <section className="rooms-panel board-device-list" aria-labelledby="board-devices-title">
        <div className="panel-title"><span id="board-devices-title">АППАРАТЫ И АРТИКУЛЫ</span><span>{layout.devices.length} позиций</span></div>
        <div className="electrical-table-wrap">
          <table className="electrical-table">
            <thead><tr><th>Обозначение</th><th>Аппарат</th><th>Назначение</th><th>Модули</th><th>Артикул</th></tr></thead>
            <tbody>
              {layout.devices.map(device => (
                <tr key={device.id}>
                  <th scope="row">{device.label}</th>
                  <td>{device.name}</td>
                  <td>{device.detail}</td>
                  <td>{device.modules}</td>
                  <td>{device.article}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
