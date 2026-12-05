import type { ClosureRecord, CoreConnectionRecord, FOColor } from '../types/closure';
import { getConnectionIndicators } from './foColors';

export function formatTubeDisplayName(color: FOColor): string {
  if (color === 'Abu-abu') {
    return 'Abu-Abu';
  }
  return color;
}

interface TubeGroup {
  key: string;
  header: string;
  cores: CoreConnectionRecord[];
}

export function generateTechnicalTextReport(
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
): string {
  const timSerpoTrimmed = (closure.timSerpo || '').trim();
  const areaLine = closure.area.trim().toUpperCase();
  const locationLine = closure.location.trim();
  const coordTrimmed = closure.coordinate.trim();
  const tikorLine = coordTrimmed ? `Tikor: ${coordTrimmed}` : 'Tikor: Not entered';

  const sortedCores = [...cores].sort((a, b) => a.coreNumber - b.coreNumber);

  const groupMap = new Map<string, TubeGroup>();
  const sideALabel = closure.sideA.trim() || 'Side A';
  const sideBLabel = closure.sideB.trim() || 'Side B';

  for (const core of sortedCores) {
    const sameTube = core.tubeA === core.tubeB;
    const key = sameTube ? `SAME:${core.tubeA}` : `DIFF:${core.tubeA}->${core.tubeB}`;
    let group = groupMap.get(key);
    if (!group) {
      const header = sameTube
        ? `Tube ${formatTubeDisplayName(core.tubeA)}`
        : `Tube ${formatTubeDisplayName(core.tubeA)} (${sideALabel}) → Tube ${formatTubeDisplayName(core.tubeB)} (${sideBLabel})`;
      group = { key, header, cores: [] };
      groupMap.set(key, group);
    }
    group.cores.push(core);
  }

  const lines: string[] = timSerpoTrimmed
    ? [`TIM SERPO : ${timSerpoTrimmed.toUpperCase()}`, '', areaLine, '', locationLine, '', tikorLine]
    : [areaLine, '', locationLine, '', tikorLine];

  for (const group of groupMap.values()) {
    lines.push('');
    lines.push(group.header);
    for (const core of group.cores) {
      const indicators = getConnectionIndicators(core.connectionType);
      const sideAStr = indicators.sideA ? `${core.coreA} 🟢` : core.coreA;
      const sideBStr = indicators.sideB ? `${core.coreB} 🟢` : core.coreB;
      const desc = core.serviceDescription.trim();
      const pairId = (core.servicePairId || '').trim();
      const descCombined = desc && pairId ? `${desc} / ${pairId}` : desc || pairId;
      const descSuffix = descCombined ? ` (${descCombined})` : '';
      lines.push(`${core.coreNumber}. ${sideAStr} - ${sideBStr}${descSuffix}`);
    }
  }

  return lines.join('\n');
}
