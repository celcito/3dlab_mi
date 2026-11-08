export type BodyShape = 'silhouette' | 'paddle' | 'medallion';

export type HoleType = 'external_ring' | 'through_hole' | 'none';

export type HolePosition = 'top' | 'bottom' | 'left' | 'right';

export type SlotOrientation = 'right' | 'bottom' | 'left' | 'top' | 'custom';

export type LayerMode = 'relief' | 'flush' | 'deboss'; // Relevo, Nivelado, Entalhe

export interface ColorLayer {
  id: string;
  name: string;
  color: string;
  mode: LayerMode;
  enabled: boolean;
  elementCount: number;
  paths?: string[]; // SVG path data or contour points
}

export interface ArtPreset {
  id: string;
  title: string;
  subtitle: string;
  category: 'nature' | 'photo' | 'popular' | 'all';
  previewSvg: string;
  layers: ColorLayer[];
}

export interface TechnicalSettings {
  bodyLength: number; // default 66mm
  bodyHeight: number; // default 6.5mm
  cornerRadius: number; // default 6mm
  bodyWidth?: number; // calculated or default ~32mm
}

export interface KeychainSettings {
  type: HoleType; // 'external_ring' | 'through_hole' | 'none'
  position: HolePosition; // 'top' | 'bottom' | 'left' | 'right'
  offsetX: number; // default 0.0mm
  offsetY: number; // default -3.5mm
  holeDiameter: number; // default 4.2mm
  outerDiameter: number; // default 9.0mm
  wallThickness: number; // default 2.4mm
  ringHeightZ: number; // default 3.8mm
  tableLockZ: boolean; // default true (Z = 0.0mm for bed adhesion)
}

export interface CanSlotSettings {
  angle: number; // 0 (bottom), 90 (right), 180 (top), 270 (left) or custom
  presetEdge: 'bottom' | 'top' | 'right' | 'left' | 'opposite_ring' | 'custom';
  width: number; // default 16mm
  depth: number; // default 23mm
  height: number; // default 4mm
  lipBevel: number; // default 1.6mm for latch hook
  chamferAngle: number; // default 45°
  chamferDepth: number; // default 2.2mm inward chamfer into the body piece
  chamferType?: 'inward_hook' | 'wedge_ramp' | 'double_bevel';
  oppositeToRing: boolean; // default true (abridor ao contrario da argola)
}

export interface BodySettings {
  shape: BodyShape; // 'silhouette' | 'paddle' | 'medallion'
  silhouetteOffset: number; // default +1.0mm (0.0mm follows exact contour)
  bodyColor: string; // default #67CE22
}

export interface ArtSettings {
  hasArt: boolean;
  activePresetId: string | null;
  customImage: string | null;
  customSvg: string | null;
  removeBackground: boolean;
  backgroundTolerance: number; // default 40
  discardLooseElements: boolean; // default true
  reliefHeight: number; // default 1.5mm
  smoothingQuality: 'high' | 'medium' | 'fast'; // Alta Definição
  layers: ColorLayer[];
}

export interface OpenerProject {
  name: string;
  body: BodySettings;
  technical: TechnicalSettings;
  keychain: KeychainSettings;
  slot: CanSlotSettings;
  art: ArtSettings;
}
