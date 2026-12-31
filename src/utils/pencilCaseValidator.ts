import { PencilCaseProject } from '../types/pencilCase';

export type PrintAlertSeverity = 'ok' | 'warn' | 'error';

export interface PrintAlert {
  id: string;
  severity: PrintAlertSeverity;
  title: string;
  detail: string;
  fixLabel?: string;
  applyFix?: (prev: PencilCaseProject) => PencilCaseProject;
}

const BED_LIMIT = 250; // mm

export function validatePencilCasePrintability(
  project: PencilCaseProject,
  actualLength = project.dimensions.length,
  actualWidth = project.dimensions.width
): PrintAlert[] {
  const alerts: PrintAlert[] = [];
  const d = project.dimensions;

  // 1. Build plate fit (single piece)
  const extraY = project.lidType === 'hinge' ? 14 : 0;
  const maxSingleX = actualLength + (project.lidType === 'slide' ? 4 : 0);
  const maxSingleY = actualWidth + extraY;

  if (maxSingleX > BED_LIMIT || maxSingleY > BED_LIMIT) {
    alerts.push({
      id: 'bed-overflow',
      severity: 'error',
      title: 'Excede a mesa 250×250mm',
      detail: `Peça com ${Math.round(maxSingleX)}×${Math.round(maxSingleY)}mm. Reduza comprimento ou largura para imprimir em uma única peça.`,
      fixLabel: 'Ajustar para 215mm',
      applyFix: (prev) => ({
        ...prev,
        dimensions: {
          ...prev.dimensions,
          length: Math.min(prev.dimensions.length, 215),
          width: Math.min(prev.dimensions.width, 92),
        },
      }),
    });
  } else if (actualWidth * 2 + 16 > BED_LIMIT && project.lidMode !== 'none') {
    alerts.push({
      id: 'bed-pair',
      severity: 'warn',
      title: 'Base + tampa lado a lado apertadas',
      detail: `Na mesa 250mm, prefira exportar "STL Base" e "STL Tampa" separados para imprimir com folga.`,
    });
  }

  // 2. Wall thickness
  if (d.wallThickness < 2.0) {
    alerts.push({
      id: 'thin-wall',
      severity: 'error',
      title: 'Parede muito fina',
      detail: `${d.wallThickness.toFixed(1)}mm pode quebrar no uso infantil. Recomendado ≥ 2.4mm.`,
      fixLabel: 'Usar 2.6mm',
      applyFix: (prev) => ({
        ...prev,
        dimensions: { ...prev.dimensions, wallThickness: 2.6 },
      }),
    });
  } else if (d.wallThickness < 2.4) {
    alerts.push({
      id: 'wall-ok-low',
      severity: 'warn',
      title: 'Parede abaixo do ideal infantil',
      detail: `${d.wallThickness.toFixed(1)}mm funciona, mas 2.6–3.2mm resiste melhor a quedas na mochila.`,
      fixLabel: 'Reforçar 2.8mm',
      applyFix: (prev) => ({
        ...prev,
        dimensions: { ...prev.dimensions, wallThickness: 2.8 },
      }),
    });
  }

  // 3. Floor thickness
  if (d.floorThickness < 2.0) {
    alerts.push({
      id: 'thin-floor',
      severity: 'warn',
      title: 'Fundo fino',
      detail: `${d.floorThickness.toFixed(1)}mm pode empenar em estojos longos. Ideal ≥ 2.4mm.`,
      fixLabel: 'Usar 2.6mm',
      applyFix: (prev) => ({
        ...prev,
        dimensions: { ...prev.dimensions, floorThickness: 2.6 },
      }),
    });
  }

  // 4. Clearance validation based on lidType
  if (project.lidType === 'hinge') {
    if (d.lidClearance < 0.25) {
      alerts.push({
        id: 'hinge-tight',
        severity: 'error',
        title: 'Folga apertada para dobradiça',
        detail: `Dobradiça print-in-place com ${d.lidClearance.toFixed(2)}mm tende a fundir. Use 0.35mm–0.45mm.`,
        fixLabel: 'Usar 0.35mm',
        applyFix: (prev) => ({
          ...prev,
          dimensions: { ...prev.dimensions, lidClearance: 0.35 },
        }),
      });
    }
    if (
      project.shapeMode !== 'rounded_rect' &&
      project.shapeMode !== 'pill' &&
      project.shapeMode !== 'name_contour'
    ) {
      alerts.push({
        id: 'hinge-shape',
        severity: 'warn',
        title: 'Dobradiça ideal em formato reto ou nome',
        detail: 'Em silhuetas SVG complexas, a barra traseira fica melhor no modo Retangular ou Formato do Nome.',
        fixLabel: 'Trocar p/ Retangular',
        applyFix: (prev) => ({
          ...prev,
          shapeMode: 'rounded_rect',
          cornerStyle: 'round',
        }),
      });
    }
  } else if (project.lidType === 'slide') {
    if (project.shapeMode === 'name_contour') {
      alerts.push({
        id: 'name-contour-no-slide',
        severity: 'error',
        title: 'Formato do Nome não usa Slide',
        detail: 'Estojos no contorno das letras funcionam apenas com tampa de Encaixe ou Dobradiça.',
        fixLabel: 'Usar Encaixe',
        applyFix: (prev) => ({
          ...prev,
          lidType: 'snap',
        }),
      });
    } else {
      if (d.lidClearance < 0.2) {
        alerts.push({
          id: 'slide-tight',
          severity: 'error',
          title: 'Folga Slide abaixo de 0.20mm (emperra)',
          detail: `Com ${d.lidClearance.toFixed(2)}mm a tampa pode travar nas canaletas. Use entre 0.20mm e 0.30mm.`,
          fixLabel: 'Usar 0.25mm',
          applyFix: (prev) => ({
            ...prev,
            dimensions: { ...prev.dimensions, lidClearance: 0.25 },
          }),
        });
      } else if (d.lidClearance > 0.3) {
        alerts.push({
          id: 'slide-loose',
          severity: 'warn',
          title: 'Folga Slide acima de 0.30mm',
          detail: `Com ${d.lidClearance.toFixed(2)}mm a tampa pode ficar frouxa no trilho. Faixa ideal: 0.20mm a 0.30mm.`,
          fixLabel: 'Usar 0.25mm',
          applyFix: (prev) => ({
            ...prev,
            dimensions: { ...prev.dimensions, lidClearance: 0.25 },
          }),
        });
      }
      if (project.shapeMode !== 'rounded_rect') {
        alerts.push({
          id: 'slide-shape',
          severity: 'warn',
          title: 'Tampa slide funciona apenas no Retangular',
          detail: 'Canaletas laterais paralelas exigem formato Retangular.',
          fixLabel: 'Trocar p/ Retangular',
          applyFix: (prev) => ({
            ...prev,
            shapeMode: 'rounded_rect',
          }),
        });
      }
    }
  } else {
    if (d.lidClearance < 0.2) {
      alerts.push({
        id: 'snap-tight',
        severity: 'warn',
        title: 'Encaixe muito justo',
        detail: `Folga ${d.lidClearance.toFixed(2)}mm pode dificultar abrir para crianças.`,
        fixLabel: 'Usar 0.30mm',
        applyFix: (prev) => ({
          ...prev,
          dimensions: { ...prev.dimensions, lidClearance: 0.3 },
        }),
      });
    } else if (d.lidClearance > 0.6) {
      alerts.push({
        id: 'snap-loose',
        severity: 'warn',
        title: 'Encaixe frouxo',
        detail: `Folga ${d.lidClearance.toFixed(2)}mm pode fazer a tampa soltar dentro da mochila.`,
        fixLabel: 'Usar 0.30mm',
        applyFix: (prev) => ({
          ...prev,
          dimensions: { ...prev.dimensions, lidClearance: 0.3 },
        }),
      });
    }
  }

  // 5. Divider spacing check
  if (d.compartments > 1 && d.dividerPositions.length > 0) {
    const innerLen = Math.max(40, actualLength - d.wallThickness * 2);
    const stops = [0, ...[...d.dividerPositions].sort((a, b) => a - b), 1];
    let minGapMm = Infinity;
    for (let i = 1; i < stops.length; i++) {
      minGapMm = Math.min(minGapMm, (stops[i] - stops[i - 1]) * innerLen);
    }
    if (minGapMm < 18) {
      alerts.push({
        id: 'tight-divider',
        severity: 'warn',
        title: 'Compartimento muito estreito',
        detail: `Menor nicho com ${Math.round(minGapMm)}mm — borracha ou apontador pode não caber.`,
      });
    }
  }

  // 6. Name relief readability
  if ((project.name.showOnLid || project.name.showOnBase) && project.name.reliefHeight < 1.0) {
    alerts.push({
      id: 'low-relief',
      severity: 'warn',
      title: 'Relevo do nome baixo',
      detail: `${project.name.reliefHeight.toFixed(1)}mm equivale a poucas camadas (0.2mm). Use ≥ 1.4mm.`,
      fixLabel: 'Usar 1.6mm',
      applyFix: (prev) => ({
        ...prev,
        name: { ...prev.name, reliefHeight: 1.6 },
      }),
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'all-good',
      severity: 'ok',
      title: 'Pronto para impressão 3D',
      detail: `Espessuras, folga (${d.lidClearance.toFixed(2)}mm) e dimensões cabem com segurança na mesa 250×250mm.`,
    });
  }

  return alerts;
}
