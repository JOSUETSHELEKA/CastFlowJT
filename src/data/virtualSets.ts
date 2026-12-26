import { Scene, SceneSource } from '../types/studio';
import { SCENE_BG_MOBILE, SCENE_BG_STARTING, SCENE_BG_TALK } from './presets';
import VIRTUAL_SET_NEWS from '../assets/images/virtual_set_news_1798270426547.jpg';
import VIRTUAL_SET_CHURCH from '../assets/images/virtual_set_church_1798270425457.jpg';
import VIRTUAL_SET_PODCAST from '../assets/images/virtual_set_podcast_1798270426639.jpg';
import VIRTUAL_SET_CONFERENCE from '../assets/images/virtual_set_conference_1798270425406.jpg';

export {
  VIRTUAL_SET_NEWS,
  VIRTUAL_SET_CHURCH,
  VIRTUAL_SET_PODCAST,
  VIRTUAL_SET_CONFERENCE,
};

export interface VirtualSetPreset {
  id: string;
  name: string;
  category: 'Journal TV' | 'Église' | 'Talk-show' | 'Conférence' | 'Studio';
  description: string;
  imageUrl?: string;
  gradientCss?: string;
  fallbackColor: string;
  accentColor: string;
  defaultChroma: boolean;
  cameraSlot: { x: number; y: number; width: number; height: number; mask: 'none' | 'rounded' | 'circle' };
  bannerTitle: string;
  bannerSubtitle: string;
}

export const VIRTUAL_SETS: VirtualSetPreset[] = [
  {
    id: 'vs-news',
    name: 'Journal TV Moderne',
    category: 'Journal TV',
    description: 'Plateau JT bleu ardoise avec pupitre central et mur LED lumineux',
    imageUrl: VIRTUAL_SET_NEWS,
    fallbackColor: '#0E1C2E',
    accentColor: '#3B82F6',
    defaultChroma: true,
    cameraSlot: { x: 0.28, y: 0.14, width: 0.44, height: 0.72, mask: 'none' },
    bannerTitle: 'Édition en direct',
    bannerSubtitle: 'Actualités · Studio CastFlowJT',
  },
  {
    id: 'vs-church',
    name: 'Sanctuaire & Culte',
    category: 'Église',
    description: 'Auditorium contemporain en bois clair avec éclairage chaud et écran mural',
    imageUrl: VIRTUAL_SET_CHURCH,
    fallbackColor: '#1E1811',
    accentColor: '#F59E0B',
    defaultChroma: true,
    cameraSlot: { x: 0.3, y: 0.18, width: 0.4, height: 0.68, mask: 'none' },
    bannerTitle: 'Culte en direct',
    bannerSubtitle: 'Louange · Parole · Communion',
  },
  {
    id: 'vs-podcast',
    name: 'Salon Podcast & Talk-show',
    category: 'Talk-show',
    description: 'Studio chaleureux en noyer sombre avec lampes ambrées et table courbe',
    imageUrl: VIRTUAL_SET_PODCAST,
    fallbackColor: '#1A130E',
    accentColor: '#D97706',
    defaultChroma: true,
    cameraSlot: { x: 0.26, y: 0.12, width: 0.48, height: 0.76, mask: 'none' },
    bannerTitle: 'Le Grand Entretien',
    bannerSubtitle: 'Talk-show · Invité en direct',
  },
  {
    id: 'vs-conference',
    name: 'Scène Conférence & Keynote',
    category: 'Conférence',
    description: 'Auditorium architectural sombre avec lignes lumineuses bleues',
    imageUrl: VIRTUAL_SET_CONFERENCE,
    fallbackColor: '#0C121B',
    accentColor: '#60A5FA',
    defaultChroma: true,
    cameraSlot: { x: 0.31, y: 0.16, width: 0.38, height: 0.72, mask: 'none' },
    bannerTitle: 'Conférence annuelle',
    bannerSubtitle: 'Présentation · Direct HD',
  },
  {
    id: 'vs-studio-talk',
    name: 'Studio Émission Classique',
    category: 'Talk-show',
    description: 'Plateau sombre minimaliste idéal pour écran partagé ou présentateur seul',
    imageUrl: SCENE_BG_TALK,
    fallbackColor: '#11151B',
    accentColor: '#3B82F6',
    defaultChroma: false,
    cameraSlot: { x: 0.14, y: 0.1, width: 0.72, height: 0.76, mask: 'rounded' },
    bannerTitle: 'En direct du studio',
    bannerSubtitle: 'CastFlowJT',
  },
  {
    id: 'vs-opening',
    name: 'Plateau Ouverture',
    category: 'Studio',
    description: 'Décor atmosphérique pour générique, intro ou temps d’attente',
    imageUrl: SCENE_BG_STARTING,
    fallbackColor: '#0D1117',
    accentColor: '#38BDF8',
    defaultChroma: false,
    cameraSlot: { x: 0.3, y: 0.18, width: 0.4, height: 0.6, mask: 'rounded' },
    bannerTitle: 'Le direct commence bientôt',
    bannerSubtitle: 'Merci de patienter quelques instants',
  },
  {
    id: 'vs-mobile-vert',
    name: 'Studio Vertical Mobile',
    category: 'Studio',
    description: 'Fond contrasté conçu pour TikTok Live, Shorts et Reels',
    imageUrl: SCENE_BG_MOBILE,
    fallbackColor: '#111827',
    accentColor: '#E11D48',
    defaultChroma: false,
    cameraSlot: { x: 0.1, y: 0.12, width: 0.8, height: 0.62, mask: 'rounded' },
    bannerTitle: 'Direct Mobile',
    bannerSubtitle: 'Posez vos questions en direct',
  },
  {
    id: 'vs-debate-grid',
    name: 'Plateau Débat Ardoise',
    category: 'Journal TV',
    description: 'Fond ardoise géométrique épuré (très faible consommation CPU/GPU)',
    gradientCss: 'linear-gradient(135deg, #090D16 0%, #142033 50%, #0A101C 100%)',
    fallbackColor: '#0E1726',
    accentColor: '#3B82F6',
    defaultChroma: false,
    cameraSlot: { x: 0.08, y: 0.14, width: 0.4, height: 0.68, mask: 'rounded' },
    bannerTitle: 'Débat en direct',
    bannerSubtitle: 'Points de vue & analyses',
  },
];

export function buildVirtualSetScene(
  preset: VirtualSetPreset,
  includeChromaKey: boolean
): Scene {
  const ts = Date.now();
  const sources: SceneSource[] = [
    preset.imageUrl
      ? {
          id: `src-${ts}-vs-bg`,
          name: `Décor · ${preset.name}`,
          type: 'image',
          visible: true,
          locked: true,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          opacity: 1,
          flipX: false,
          maskShape: 'none',
          fitMode: 'cover',
          borderColor: preset.accentColor,
          borderWidth: 0,
          imageUrl: preset.imageUrl,
        }
      : {
          id: `src-${ts}-vs-bg`,
          name: `Décor · ${preset.name}`,
          type: 'color',
          visible: true,
          locked: true,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          opacity: 1,
          flipX: false,
          maskShape: 'none',
          borderColor: preset.accentColor,
          borderWidth: 0,
          color: preset.fallbackColor,
        },
    {
      id: `src-${ts}-vs-cam`,
      name: includeChromaKey ? 'Présentateur (Fond vert)' : 'Caméra principale',
      type: 'camera',
      visible: true,
      locked: false,
      x: preset.cameraSlot.x,
      y: preset.cameraSlot.y,
      width: preset.cameraSlot.width,
      height: preset.cameraSlot.height,
      opacity: 1,
      flipX: true,
      maskShape: preset.cameraSlot.mask,
      fitMode: 'cover',
      borderColor: preset.accentColor,
      borderWidth: includeChromaKey ? 0 : 2,
      facingMode: 'user',
      chromaKey: includeChromaKey
        ? {
            enabled: true,
            mode: 'chroma',
            color: '#00C853',
            similarity: 0.36,
            smoothness: 0.14,
            spill: 0.35,
          }
        : undefined,
    },
    {
      id: `src-${ts}-vs-banner`,
      name: `Bandeau · ${preset.name}`,
      type: 'lowerThird',
      visible: true,
      locked: false,
      x: 0.04,
      y: 0.81,
      width: 0.4,
      height: 0.13,
      opacity: 1,
      flipX: false,
      maskShape: 'rounded',
      borderColor: preset.accentColor,
      borderWidth: 0,
      text: preset.bannerTitle,
      subText: preset.bannerSubtitle,
      fontSize: 32,
      fontFamily: 'Manrope',
      textColor: '#F8FAFC',
      bgColor: '#0B1018',
      bgOpacity: 0.88,
      accentColor: preset.accentColor,
      styleVariant: 'broadcast',
      animation: 'slideLeft',
      animationSpeed: 0.8,
    },
  ];

  return {
    id: `scene-vs-${preset.id}-${ts}`,
    name: preset.name,
    sources,
  };
}
