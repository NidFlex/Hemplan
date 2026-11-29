import type { ElectricalCalculation } from './electrical';

export type BoardDeviceKind = 'main' | 'surge' | 'relay' | 'out' | 'light' | 'power' | 'wet' | 'net' | 'other';

export type BoardDevice = {
  id: string;
  label: string;
  name: string;
  article: string;
  modules: number;
  kind: BoardDeviceKind;
  detail: string;
};

export type BoardRail = {
  number: number;
  devices: BoardDevice[];
  usedModules: number;
  freeModules: number;
};

export type ElectricalBoardLayout = {
  brand: string;
  enclosureName: string;
  enclosureArticle: string;
  enclosureModules: number;
  requiredModules: number;
  reserveModules: number;
  devices: BoardDevice[];
  rails: BoardRail[];
};

function circuitKind(kind: string): BoardDeviceKind {
  if (kind === 'out') return 'out';
  if (kind === 'light') return 'light';
  if (kind === 'power') return 'power';
  if (kind === 'wet') return 'wet';
  if (kind === 'net') return 'net';
  return 'other';
}

export function layoutElectricalBoard(
  calculation: ElectricalCalculation,
  modulesPerRail = 12,
): ElectricalBoardLayout {
  if (!Number.isInteger(modulesPerRail) || modulesPerRail < 1) {
    throw new RangeError('DIN rail capacity must be a positive integer');
  }
  const { manufacturer } = calculation;
  const devices: BoardDevice[] = [
    {
      id: 'main-breaker',
      label: manufacturer.main.name.split(' ')[0],
      name: manufacturer.main.name,
      article: manufacturer.main.article,
      modules: manufacturer.main.modules,
      kind: 'main',
      detail: `Ввод ${calculation.mainBreakerCurrent} А`,
    },
    {
      id: 'surge-protector',
      label: 'УЗИП',
      name: manufacturer.surgeProtector.name,
      article: manufacturer.surgeProtector.article,
      modules: manufacturer.surgeProtector.modules,
      kind: 'surge',
      detail: 'Защита от импульсных перенапряжений · тип 2',
    },
    {
      id: 'voltage-relay',
      label: 'U',
      name: manufacturer.voltageRelay.name,
      article: manufacturer.voltageRelay.article,
      modules: manufacturer.voltageRelay.modules,
      kind: 'relay',
      detail: 'Реле контроля напряжения',
    },
    ...calculation.circuits.flatMap(result => {
      if (!result.breaker || result.breakerModules <= 0) return [];
      const breaker = result.breaker;
      return [{
        id: `circuit-${result.circuit.id}`,
        label: result.circuit.tag,
        name: breaker.name,
        article: breaker.article,
        modules: result.breakerModules,
        kind: circuitKind(result.circuit.kind),
        detail: `${result.circuit.name} · ${result.circuit.amp} А${result.circuit.rcd ? ` · УЗО ${result.circuit.leakMA} мА` : ''}`,
      }];
    }),
  ];

  const rails: BoardRail[] = [];
  let currentDevices: BoardDevice[] = [];
  let usedModules = 0;
  for (const device of devices) {
    if (!Number.isInteger(device.modules) || device.modules < 0) {
      throw new RangeError(`Invalid module count for board device "${device.id}"`);
    }
    if (currentDevices.length > 0 && usedModules + device.modules > modulesPerRail) {
      rails.push({
        number: rails.length + 1,
        devices: currentDevices,
        usedModules,
        freeModules: modulesPerRail - usedModules,
      });
      currentDevices = [];
      usedModules = 0;
    }
    currentDevices.push(device);
    usedModules += device.modules;
  }
  if (currentDevices.length) {
    rails.push({
      number: rails.length + 1,
      devices: currentDevices,
      usedModules,
      freeModules: modulesPerRail - usedModules,
    });
  }

  return {
    brand: manufacturer.name,
    enclosureName: calculation.enclosure.name,
    enclosureArticle: calculation.enclosure.article,
    enclosureModules: calculation.enclosureSize,
    requiredModules: calculation.requiredModules,
    reserveModules: calculation.enclosureSize - calculation.requiredModules,
    devices,
    rails,
  };
}
