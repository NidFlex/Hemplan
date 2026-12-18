import { finishMaterials, type FinishAssignments, type FinishPlan, type FinishSurface } from '../domain/materials';

type Props = {
  plan: FinishPlan;
  assignments: FinishAssignments;
  onAssign: (surface: FinishSurface, materialId: string) => void;
};

function rubles(value: number) {
  return `${Math.round(value).toLocaleString('ru-RU')} ₽`;
}

function units(value: number) {
  return value.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
}

function unitLabel(unit: string) {
  return unit === 'm2' ? 'м²' : unit === 'm' ? 'м' : unit === 'pcs' ? 'шт' : 'уп';
}

export default function FinishPanel({ plan, assignments, onAssign }: Props) {
  const wallOptions = finishMaterials.filter(material => material.surfaces.includes('wall'));
  const floorOptions = finishMaterials.filter(material => material.surfaces.includes('floor'));
  const wallValue =
    assignments.wall && wallOptions.some(material => material.id === assignments.wall)
      ? assignments.wall
      : 'paint-wall';
  const floorValue =
    assignments.floor && floorOptions.some(material => material.id === assignments.floor)
      ? assignments.floor
      : 'laminate-32';

  return (
    <section className="rooms-panel commercial-panel" aria-labelledby="finish-title">
      <div className="panel-title">
        <span id="finish-title">ОТДЕЛКА · МАТЕРИАЛЫ И ЦЕНЫ</span>
        <span>Расход по нормам · цены — сид на 15.12.2026</span>
      </div>
      <div className="finish-picker">
        <label>
          <span>Покрытие стен</span>
          <select value={wallValue} onChange={event => onAssign('wall', event.target.value)}>
            {wallOptions.map(material => (
              <option key={material.id} value={material.id}>
                {material.name} · {material.pricePerUnit.toLocaleString('ru-RU')} ₽/{unitLabel(material.unit)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Покрытие пола</span>
          <select value={floorValue} onChange={event => onAssign('floor', event.target.value)}>
            {floorOptions.map(material => (
              <option key={material.id} value={material.id}>
                {material.name} · {material.pricePerUnit.toLocaleString('ru-RU')} ₽/{unitLabel(material.unit)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {plan.rows.length === 0 ? (
        <p className="empty-rooms">На этом этаже пока нет стен и помещений для расчёта отделки.</p>
      ) : (
        <>
          <div className="estimate-total">
            <span>ИТОГО ПО ОТДЕЛКЕ</span>
            <strong>{rubles(plan.total)}</strong>
            <small>
              Стены {units(plan.wallArea)} м² · пол {units(plan.floorArea)} м²
            </small>
          </div>
          <div className="electrical-table-wrap">
            <table className="electrical-table estimate-table">
              <thead>
                <tr>
                  <th>Материал</th>
                  <th>Поверхность</th>
                  <th>Площадь</th>
                  <th>Кол-во с запасом</th>
                  <th>Цена</th>
                  <th>Стоимость</th>
                </tr>
              </thead>
              <tbody>
                {plan.rows.map(row => (
                  <tr key={row.material.id}>
                    <th scope="row">{row.material.name}</th>
                    <td>
                      {row.surface === 'wall' ? 'Стены' : 'Пол'} · запас{' '}
                      {Math.round(row.material.wastage * 100)}%
                    </td>
                    <td>{units(row.area)} м²</td>
                    <td>{units(row.quantity)} м²</td>
                    <td>{row.material.pricePerUnit.toLocaleString('ru-RU')} ₽/м²</td>
                    <td>{rubles(row.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="electrical-disclaimer">
            Предварительный расчёт по нормам расхода (запас на резку и подгонку). Выбор
            покрытия сохраняется в проекте и экспортируется в JSON вместе с ним. Цены —
            ориентировочный сид каталога на 15.12.2026.
          </p>
        </>
      )}
    </section>
  );
}