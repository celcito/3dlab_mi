import { ArtPreset } from '../types';

export const ART_PRESETS: ArtPreset[] = [
  {
    id: 'cactus',
    title: 'Cacto Fofinho com Flor',
    subtitle: 'Cacto simpático com vasinho rosa, florzinha no topo e detalhes de espinhos.',
    category: 'nature',
    previewSvg: `<svg viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg">
      <!-- Pot -->
      <path d="M 28 85 L 34 122 Q 50 126 66 122 L 72 85 Z" fill="#F472B6" stroke="#DB2777" stroke-width="2"/>
      <rect x="25" y="80" width="50" height="8" rx="3" fill="#FB7185" stroke="#E11D48" stroke-width="1.5"/>
      <!-- Cactus body -->
      <path d="M 38 80 C 38 45 42 22 50 22 C 58 22 62 45 62 80 Z" fill="#22C55E" stroke="#15803D" stroke-width="2"/>
      <!-- Left arm -->
      <path d="M 40 58 C 24 58 22 45 22 40 C 22 34 26 34 26 40 C 26 45 32 48 40 48" fill="none" stroke="#22C55E" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Right arm -->
      <path d="M 60 50 C 76 50 78 38 78 32 C 78 26 74 26 74 32 C 74 37 68 40 60 40" fill="none" stroke="#22C55E" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Flower -->
      <circle cx="50" cy="18" r="7" fill="#F43F5E"/>
      <circle cx="50" cy="18" r="3" fill="#FBBF24"/>
      <!-- Eyes & smile -->
      <circle cx="45" cy="52" r="2.5" fill="#1E293B"/>
      <circle cx="55" cy="52" r="2.5" fill="#1E293B"/>
      <path d="M 47 57 Q 50 60 53 57" fill="none" stroke="#1E293B" stroke-width="1.5" stroke-linecap="round"/>
      <!-- Cheeks -->
      <circle cx="42" cy="56" r="2" fill="#FDA4AF"/>
      <circle cx="58" cy="56" r="2" fill="#FDA4AF"/>
    </svg>`,
    layers: [
      {
        id: 'c1',
        name: 'Corpo do Cacto (Verde)',
        color: '#22C55E',
        mode: 'relief',
        enabled: true,
        elementCount: 12,
        paths: [
          'M 38 80 C 38 45 42 22 50 22 C 58 22 62 45 62 80 Z',
          'M 26 36 C 26 44 32 48 40 48 L 40 58 C 24 58 22 45 22 40 C 22 34 26 34 26 36 Z',
          'M 74 28 C 74 36 68 40 60 40 L 60 50 C 76 50 78 38 78 32 C 78 26 74 26 74 28 Z'
        ]
      },
      {
        id: 'c2',
        name: 'Vasinho Fofo (Rosa)',
        color: '#F472B6',
        mode: 'relief',
        enabled: true,
        elementCount: 8,
        paths: [
          'M 28 85 L 34 122 Q 50 126 66 122 L 72 85 Z',
          'M 25 80 L 75 80 L 75 88 L 25 88 Z'
        ]
      },
      {
        id: 'c3',
        name: 'Flor do Topo (Vermelho/Amarelo)',
        color: '#F43F5E',
        mode: 'relief',
        enabled: true,
        elementCount: 6,
        paths: [
          'M 50 11 A 7 7 0 1 0 50 25 A 7 7 0 1 0 50 11 Z'
        ]
      },
      {
        id: 'c4',
        name: 'Olhos & Detalhes (Grafite)',
        color: '#1E293B',
        mode: 'relief',
        enabled: true,
        elementCount: 15,
        paths: [
          'M 43 52 A 2.5 2.5 0 1 0 43 52.01',
          'M 57 52 A 2.5 2.5 0 1 0 57 52.01',
          'M 47 57 Q 50 60 53 57'
        ]
      }
    ]
  },
  {
    id: 'camera',
    title: 'Câmera do Fotógrafo',
    subtitle: 'Câmera fotográfica retrô com lente dourada, botão disparador e visor.',
    category: 'photo',
    previewSvg: `<svg viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg">
      <!-- Camera Body -->
      <rect x="15" y="30" width="90" height="58" rx="8" fill="#334155" stroke="#1E293B" stroke-width="2"/>
      <!-- Top Housing -->
      <path d="M 28 30 L 38 18 L 82 18 L 92 30 Z" fill="#475569"/>
      <!-- Shutter Button & Dial -->
      <rect x="32" y="12" width="12" height="6" rx="2" fill="#E2E8F0"/>
      <rect x="76" y="14" width="10" height="4" rx="1" fill="#F59E0B"/>
      <!-- Golden Lens Outer -->
      <circle cx="60" cy="58" r="22" fill="#D97706" stroke="#F59E0B" stroke-width="2"/>
      <circle cx="60" cy="58" r="16" fill="#1E293B"/>
      <!-- Glass Lens Reflection -->
      <circle cx="60" cy="58" r="11" fill="#0284C7"/>
      <path d="M 54 52 Q 62 48 66 54" fill="none" stroke="#BAE6FD" stroke-width="2.5" stroke-linecap="round"/>
      <!-- Viewfinder & Flash -->
      <rect x="78" y="36" width="12" height="8" rx="2" fill="#FEF08A"/>
      <circle cx="34" cy="40" r="4" fill="#E2E8F0"/>
    </svg>`,
    layers: [
      {
        id: 'cam1',
        name: 'Chassi da Câmera (Grafite)',
        color: '#334155',
        mode: 'relief',
        enabled: true,
        elementCount: 16,
        paths: [
          'M 23 30 L 97 30 A 8 8 0 0 1 105 38 L 105 80 A 8 8 0 0 1 97 88 L 23 88 A 8 8 0 0 1 15 80 L 15 38 A 8 8 0 0 1 23 30 Z',
          'M 28 30 L 38 18 L 82 18 L 92 30 Z'
        ]
      },
      {
        id: 'cam2',
        name: 'Anel da Lente (Dourado Retrô)',
        color: '#F59E0B',
        mode: 'relief',
        enabled: true,
        elementCount: 9,
        paths: [
          'M 60 36 A 22 22 0 1 0 60 80 A 22 22 0 1 0 60 36 Z',
          'M 76 14 L 86 14 L 86 18 L 76 18 Z'
        ]
      },
      {
        id: 'cam3',
        name: 'Reflexo de Vidro (Azul Safira)',
        color: '#0284C7',
        mode: 'relief',
        enabled: true,
        elementCount: 7,
        paths: [
          'M 60 47 A 11 11 0 1 0 60 69 A 11 11 0 1 0 60 47 Z'
        ]
      },
      {
        id: 'cam4',
        name: 'Disparador & Flash (Prata / Luz)',
        color: '#F8FAFC',
        mode: 'relief',
        enabled: true,
        elementCount: 9,
        paths: [
          'M 32 12 L 44 12 L 44 18 L 32 18 Z',
          'M 78 36 L 90 36 L 90 44 L 78 44 Z',
          'M 34 36 A 4 4 0 1 0 34 44 A 4 4 0 1 0 34 36 Z'
        ]
      }
    ]
  },
  {
    id: 'soda',
    title: 'Lata de Refri Retrô',
    subtitle: 'Garrafa vintage com tampa coroada e rótulo estilizado de abertura rápida.',
    category: 'popular',
    previewSvg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="25" y="25" width="50" height="85" rx="14" fill="#EF4444" stroke="#B91C1C" stroke-width="2"/>
      <path d="M 32 25 L 32 12 L 68 12 L 68 25" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2"/>
      <rect x="35" y="7" width="30" height="5" rx="2" fill="#CBD5E1"/>
      <path d="M 27 50 Q 50 65 73 50" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
      <path d="M 27 65 Q 50 80 73 65" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
      <circle cx="50" cy="95" r="7" fill="#FBBF24"/>
    </svg>`,
    layers: [
      {
        id: 'soda1',
        name: 'Corpo da Lata (Vermelho Cola)',
        color: '#EF4444',
        mode: 'relief',
        enabled: true,
        elementCount: 10,
        paths: ['M 39 25 L 61 25 A 14 14 0 0 1 75 39 L 75 96 A 14 14 0 0 1 61 110 L 39 110 A 14 14 0 0 1 25 96 L 25 39 A 14 14 0 0 1 39 25 Z']
      },
      {
        id: 'soda2',
        name: 'Ondas do Rótulo (Branco)',
        color: '#FFFFFF',
        mode: 'relief',
        enabled: true,
        elementCount: 14,
        paths: [
          'M 27 50 Q 50 65 73 50',
          'M 27 65 Q 50 80 73 65'
        ]
      },
      {
        id: 'soda3',
        name: 'Cúpula e Anel Metálico (Alumínio)',
        color: '#94A3B8',
        mode: 'relief',
        enabled: true,
        elementCount: 6,
        paths: ['M 32 12 L 68 12 L 68 25 L 32 25 Z']
      },
      {
        id: 'soda4',
        name: 'Selo Dourado',
        color: '#FBBF24',
        mode: 'relief',
        enabled: true,
        elementCount: 4,
        paths: ['M 50 88 A 7 7 0 1 0 50 102 A 7 7 0 1 0 50 88 Z']
      }
    ]
  },
  {
    id: 'paw',
    title: 'Patinha de Gato Kawaii',
    subtitle: 'Almofadinha de pata felina com relevo macio e contorno ergonômico.',
    category: 'nature',
    previewSvg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="44" fill="#3B82F6"/>
      <!-- Main pad -->
      <path d="M 32 64 C 32 50 42 42 50 42 C 58 42 68 50 68 64 C 68 76 58 80 50 80 C 42 80 32 76 32 64 Z" fill="#F472B6"/>
      <!-- Toe pads -->
      <ellipse cx="28" cy="40" rx="7" ry="10" transform="rotate(-20 28 40)" fill="#F472B6"/>
      <ellipse cx="43" cy="30" rx="7" ry="10" transform="rotate(-5 43 30)" fill="#F472B6"/>
      <ellipse cx="57" cy="30" rx="7" ry="10" transform="rotate(5 57 30)" fill="#F472B6"/>
      <ellipse cx="72" cy="40" rx="7" ry="10" transform="rotate(20 72 40)" fill="#F472B6"/>
    </svg>`,
    layers: [
      {
        id: 'paw1',
        name: 'Base da Pata (Azul Pastel)',
        color: '#3B82F6',
        mode: 'relief',
        enabled: true,
        elementCount: 8,
        paths: ['M 50 6 A 44 44 0 1 0 50 94 A 44 44 0 1 0 50 6 Z']
      },
      {
        id: 'paw2',
        name: 'Almofadinhas (Rosa Chiclete)',
        color: '#F472B6',
        mode: 'relief',
        enabled: true,
        elementCount: 12,
        paths: [
          'M 32 64 C 32 50 42 42 50 42 C 58 42 68 50 68 64 C 68 76 58 80 50 80 C 42 80 32 76 32 64 Z',
          'M 28 30 A 7 10 0 1 0 28 50 A 7 10 0 1 0 28 30 Z',
          'M 43 20 A 7 10 0 1 0 43 40 A 7 10 0 1 0 43 20 Z',
          'M 57 20 A 7 10 0 1 0 57 40 A 7 10 0 1 0 57 20 Z',
          'M 72 30 A 7 10 0 1 0 72 50 A 7 10 0 1 0 72 30 Z'
        ]
      }
    ]
  }
];

export const DEFAULT_BODY_COLOR = '#67CE22';
