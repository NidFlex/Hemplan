import type { ProjectEstimate } from '../domain/commercial';

type Props = {
  estimate: ProjectEstimate;
};

function rubles(value: number) {
  return `${Math.round(value).toLocaleString('ru-RU')} ₽`;
}

export default function EstimatePanel({ estimate }: Props) {
  return (
    <section className="rooms-panel commercial-panel" aria-labelledby="estimate-title">
      <div className="panel-title">
        <span id="estimate-title">СМЕТА ПРОЕКТА</span>
        <span>Предварительная оценка · v43</span>
      </div>
      <div className="estimate-total">
        <span>ИТОГО С НДС</span>
        <strong>{rubles(estimate.total)}</strong>
        <small>Материалы {rubles(estimate.materialTotal)} · работы {rubles(estimate.installation)}</small>
      </div>
      <div className="electrical-table-wrap">
        <table className="electrical-table estimate-table">
          <thead><tr><th>Статья</th><th>Основание</th><th>Стоимость</th></tr></thead>
          <tbody>
            <tr><th scope="row">Материалы ЭМ</th><td>Кабель {estimate.cableLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м, аппараты, коробки</td><td>{rubles(estimate.electricalMaterials)}</td></tr>
            <tr><th scope="row">Материалы ВК</th><td>Трубы, краны и оборудование</td><td>{rubles(estimate.waterMaterials)}</td></tr>
            <tr><th scope="row">Материалы ОВ</th><td>Воздуховоды и оборудование</td><td>{rubles(estimate.ventilationMaterials)}</td></tr>
            <tr><th scope="row">Монтаж</th><td>Точки, приборы, трассы и мебель</td><td>{rubles(estimate.installation)}</td></tr>
            <tr><th scope="row">Накладные · {(estimate.overheadPercent * 100).toLocaleString('ru-RU')}%</th><td>От монтажных работ</td><td>{rubles(estimate.overhead)}</td></tr>
            <tr><th scope="row">Прибыль · {(estimate.profitPercent * 100).toLocaleString('ru-RU')}%</th><td>Материалы + работы + накладные</td><td>{rubles(estimate.profit)}</td></tr>
            <tr><th scope="row">НДС · {(estimate.vatPercent * 100).toLocaleString('ru-RU')}%</th><td>На итог до НДС</td><td>{rubles(estimate.vat)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="electrical-disclaimer">Расчёт использует исходные тарифы v43 и не является коммерческим предложением; актуальные цены и состав работ необходимо уточнить.</p>
    </section>
  );
}
