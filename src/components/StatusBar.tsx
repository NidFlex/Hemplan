import type { AuditFinding } from '../domain/audit';
import type { ElectricalCalculation } from '../domain/electrical';
import type { WaterCalculation } from '../domain/water';
import type { VentilationCalculation } from '../domain/ventilation';
import type { ProjectEstimate } from '../domain/commercial';

type Props = {
  auditFindings: AuditFinding[];
  electrical: ElectricalCalculation | null;
  water: WaterCalculation | null;
  ventilation: VentilationCalculation | null;
  estimate: ProjectEstimate | null;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveState: 'saving' | 'saved' | 'error';
};

export default function StatusBar({
  auditFindings,
  electrical,
  water,
  ventilation: ventilationReport,
  estimate,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  saveState,
}: Props) {
  const passedNorms = auditFindings.filter(f => f.status === 'pass').length;
  const totalNorms = auditFindings.length;
  const violations = auditFindings.filter(f => f.status === 'fail' || f.status === 'warn').length;

  const power = electrical ? (electrical.apartmentDemandPower / 1000).toFixed(1) : '0.0';
  const waterFlow = water ? (water.coldFlow + water.hotFlow).toFixed(1) : '0.0';
  const ventFlow = ventilationReport ? ventilationReport.totalExhaust.toString() : '0';
  const cost = estimate ? (estimate.total / 1000).toFixed(1) : '0.0';

  return (
    <footer className="status-bar" data-tour="status">
      <div className="status-metrics">
        <span className={`save-indicator ${saveState}`} title="Автосохранение проекта в браузере">
          <i />{saveState === 'saving' ? 'Сохранение…' : saveState === 'error' ? 'Не сохранено' : 'Сохранено'}
        </span>
        <span className="status-item">
          <span className="status-label">Нормы:</span>
          <span className="status-value">{passedNorms}/{totalNorms}</span>
        </span>
        <span className="status-item">
          <span className="status-label">Замечания:</span>
          <span className="status-value status-violations">{violations}</span>
        </span>
        <span className="status-separator">·</span>
        <span className="status-item">
          <span className="status-label">Мощность:</span>
          <span className="status-value">{power} кВт</span>
        </span>
        <span className="status-item">
          <span className="status-label">Вода:</span>
          <span className="status-value">{waterFlow} л/с</span>
        </span>
        <span className="status-item">
          <span className="status-label">Вентиляция:</span>
          <span className="status-value">{ventFlow} м³/ч</span>
        </span>
        <span className="status-separator">·</span>
        <span className="status-item">
          <span className="status-label">Смета:</span>
          <span className="status-value">{cost} тыс ₽</span>
        </span>
      </div>
      <div className="status-actions">
        <button
          type="button"
          className="status-button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Отменить (Ctrl+Z)"
        >
          ↺
        </button>
        <button
          type="button"
          className="status-button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Повторить (Ctrl+Shift+Z)"
        >
          ↻
        </button>
      </div>
    </footer>
  );
}