import {
  SceneSource,
  TextAnimationType,
  TextFontFamily,
  TextStyleVariant,
  TransitionType,
} from '../types/studio';

export interface TextTemplate {
  id: string;
  name: string;
  category: 'Bandeau' | 'Titre' | 'Alerte' | 'Défilant';
  description: string;
  sourceType: 'text' | 'lowerThird';
  defaults: {
    text: string;
    subText?: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    fontFamily: TextFontFamily;
    letterSpacing: number;
    textColor: string;
    bgColor: string;
    bgOpacity: number;
    accentColor: string;
    textAlign: 'left' | 'center' | 'right';
    styleVariant: TextStyleVariant;
    maskShape: SceneSource['maskShape'];
    borderColor: string;
    borderWidth: number;
    animation: TextAnimationType;
    animationSpeed: number;
  };
}

export const TEXT_TEMPLATES: TextTemplate[] = [
  {
    id: 'tpl-journal-tv',
    name: 'Journal TV',
    category: 'Bandeau',
    description: 'Bandeau d’information net avec liseré bleu et entrée latérale',
    sourceType: 'lowerThird',
    defaults: {
      text: 'Édition en direct',
      subText: 'Analyse · Actualités du jour',
      x: 0.04,
      y: 0.78,
      width: 0.42,
      height: 0.14,
      fontSize: 36,
      fontFamily: 'Manrope',
      letterSpacing: 0,
      textColor: '#F8FAFC',
      bgColor: '#0F131A',
      bgOpacity: 0.9,
      accentColor: '#3B82F6',
      textAlign: 'left',
      styleVariant: 'broadcast',
      maskShape: 'rounded',
      borderColor: '#3B82F6',
      borderWidth: 0,
      animation: 'slideLeft',
      animationSpeed: 0.9,
    },
  },
  {
    id: 'tpl-alerte-direct',
    name: 'Alerte Direct',
    category: 'Alerte',
    description: 'Bandeau rouge vif haute visibilité avec pulsation douce',
    sourceType: 'lowerThird',
    defaults: {
      text: 'DERNIÈRE MINUTE',
      subText: 'Connexion en direct avec notre invité',
      x: 0.04,
      y: 0.78,
      width: 0.46,
      height: 0.14,
      fontSize: 34,
      fontFamily: 'Manrope',
      letterSpacing: 2,
      textColor: '#FFFFFF',
      bgColor: '#1A0B0E',
      bgOpacity: 0.92,
      accentColor: '#E53935',
      textAlign: 'left',
      styleVariant: 'boxed',
      maskShape: 'rounded',
      borderColor: '#E53935',
      borderWidth: 2,
      animation: 'pop',
      animationSpeed: 0.65,
    },
  },
  {
    id: 'tpl-podcast-glass',
    name: 'Podcast Épuré',
    category: 'Bandeau',
    description: 'Cartouche translucide raffiné pour interviews et talk-shows',
    sourceType: 'lowerThird',
    defaults: {
      text: 'Camille Laurent',
      subText: 'Co-animatrice · Épisode 14',
      x: 0.05,
      y: 0.8,
      width: 0.36,
      height: 0.12,
      fontSize: 32,
      fontFamily: 'Plus Jakarta Sans',
      letterSpacing: 0.5,
      textColor: '#F8FAFC',
      bgColor: '#111827',
      bgOpacity: 0.68,
      accentColor: '#F59E0B',
      textAlign: 'left',
      styleVariant: 'glass',
      maskShape: 'rounded',
      borderColor: '#FFFFFF',
      borderWidth: 1,
      animation: 'slideUp',
      animationSpeed: 0.85,
    },
  },
  {
    id: 'tpl-capsule-mobile',
    name: 'Capsule Sociale',
    category: 'Bandeau',
    description: 'Badge compact arrondi idéal pour TikTok, Reels et Shorts',
    sourceType: 'lowerThird',
    defaults: {
      text: '@votre_chaine',
      subText: 'Posez vos questions dans le chat',
      x: 0.06,
      y: 0.72,
      width: 0.44,
      height: 0.13,
      fontSize: 34,
      fontFamily: 'Plus Jakarta Sans',
      letterSpacing: 0,
      textColor: '#FFFFFF',
      bgColor: '#0F172A',
      bgOpacity: 0.82,
      accentColor: '#10B981',
      textAlign: 'left',
      styleVariant: 'pill',
      maskShape: 'rounded',
      borderColor: '#10B981',
      borderWidth: 1,
      animation: 'fade',
      animationSpeed: 0.75,
    },
  },
  {
    id: 'tpl-titre-cinema',
    name: 'Titre Cinéma',
    category: 'Titre',
    description: 'Typographie serif élégante centrée avec fondu progressif',
    sourceType: 'text',
    defaults: {
      text: 'Chapitre I — Le grand lancement',
      x: 0.14,
      y: 0.38,
      width: 0.72,
      height: 0.16,
      fontSize: 66,
      fontFamily: 'Georgia',
      letterSpacing: 1.5,
      textColor: '#F8FAFC',
      bgColor: '#0D0F12',
      bgOpacity: 0,
      accentColor: '#E2E8F0',
      textAlign: 'center',
      styleVariant: 'cinema',
      maskShape: 'none',
      borderColor: '#E2E8F0',
      borderWidth: 0,
      animation: 'fade',
      animationSpeed: 1.1,
    },
  },
  {
    id: 'tpl-machine-ecrire',
    name: 'Machine à écrire',
    category: 'Titre',
    description: 'Révélation lettre par lettre façon reportage technique',
    sourceType: 'text',
    defaults: {
      text: 'Connexion studio établie · Bienvenue à tous',
      x: 0.12,
      y: 0.4,
      width: 0.76,
      height: 0.14,
      fontSize: 44,
      fontFamily: 'JetBrains Mono',
      letterSpacing: 0.5,
      textColor: '#E2E8F0',
      bgColor: '#090B0E',
      bgOpacity: 0.72,
      accentColor: '#3B82F6',
      textAlign: 'center',
      styleVariant: 'boxed',
      maskShape: 'rounded',
      borderColor: '#3B82F6',
      borderWidth: 1,
      animation: 'typewriter',
      animationSpeed: 2.2,
    },
  },
  {
    id: 'tpl-ticker-news',
    name: 'Bandeau défilant',
    category: 'Défilant',
    description: 'Message continu horizontal pour infos, liens ou sponsors',
    sourceType: 'text',
    defaults: {
      text: 'Bienvenue sur le direct · Abonnez-vous pour ne rien manquer · Prochain épisode ce vendredi à 20h · Posez vos questions en direct',
      x: 0,
      y: 0.91,
      width: 1,
      height: 0.075,
      fontSize: 30,
      fontFamily: 'Manrope',
      letterSpacing: 0.6,
      textColor: '#FFFFFF',
      bgColor: '#0F131A',
      bgOpacity: 0.92,
      accentColor: '#E53935',
      textAlign: 'left',
      styleVariant: 'ticker',
      maskShape: 'none',
      borderColor: '#E53935',
      borderWidth: 0,
      animation: 'marquee',
      animationSpeed: 10,
    },
  },
  {
    id: 'tpl-rappel-subtil',
    name: 'Rappel animé',
    category: 'Alerte',
    description: 'Incrustation compacte avec respiration douce pour CTA discret',
    sourceType: 'text',
    defaults: {
      text: 'Aimez et partagez le direct',
      x: 0.64,
      y: 0.06,
      width: 0.32,
      height: 0.085,
      fontSize: 28,
      fontFamily: 'Plus Jakarta Sans',
      letterSpacing: 0.3,
      textColor: '#FFFFFF',
      bgColor: '#E53935',
      bgOpacity: 0.9,
      accentColor: '#FFFFFF',
      textAlign: 'center',
      styleVariant: 'pill',
      maskShape: 'rounded',
      borderColor: '#FFFFFF',
      borderWidth: 0,
      animation: 'pulse',
      animationSpeed: 2.2,
    },
  },
];

export const ANIMATION_OPTIONS: {
  id: TextAnimationType;
  label: string;
  desc: string;
}[] = [
  { id: 'none', label: 'Statique', desc: 'Aucune animation' },
  { id: 'fade', label: 'Fondu', desc: 'Apparition en douceur' },
  { id: 'slideLeft', label: 'Glissement', desc: 'Entrée depuis la gauche' },
  { id: 'slideUp', label: 'Montée', desc: 'Entrée depuis le bas' },
  { id: 'pop', label: 'Rebond', desc: 'Effet d’échelle vif' },
  { id: 'typewriter', label: 'Frappe', desc: 'Lettre par lettre' },
  { id: 'marquee', label: 'Défilant', desc: 'Bandeau continu' },
  { id: 'pulse', label: 'Respiration', desc: 'Pulsation subtile continue' },
];

export const FONT_OPTIONS: { id: TextFontFamily; label: string }[] = [
  { id: 'Manrope', label: 'Manrope (Moderne)' },
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta (Épuré)' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono (Technique)' },
  { id: 'Georgia', label: 'Georgia (Cinéma / Serif)' },
];

export const STYLE_VARIANT_OPTIONS: {
  id: TextStyleVariant;
  label: string;
}[] = [
  { id: 'clean', label: 'Épuré' },
  { id: 'broadcast', label: 'Journal TV' },
  { id: 'boxed', label: 'Encadré' },
  { id: 'glass', label: 'Translucide' },
  { id: 'pill', label: 'Capsule' },
  { id: 'ticker', label: 'Bandeau' },
  { id: 'cinema', label: 'Cinéma' },
];

export const TRANSITION_OPTIONS: {
  id: TransitionType;
  label: string;
  short: string;
}[] = [
  { id: 'cut', label: 'Coupure (Cut)', short: 'Cut' },
  { id: 'fade', label: 'Fondu enchaîné', short: 'Fondu' },
  { id: 'fadeBlack', label: 'Fondu au noir', short: 'Noir' },
  { id: 'fadeWhite', label: 'Flash blanc', short: 'Blanc' },
  { id: 'slide', label: 'Glissement gauche', short: 'Gliss. G' },
  { id: 'slideRight', label: 'Glissement droite', short: 'Gliss. D' },
  { id: 'slideUp', label: 'Glissement haut', short: 'Gliss. H' },
  { id: 'slideDown', label: 'Glissement bas', short: 'Gliss. B' },
  { id: 'wipe', label: 'Volet gauche', short: 'Volet G' },
  { id: 'wipeRight', label: 'Volet droite', short: 'Volet D' },
  { id: 'wipeUp', label: 'Volet haut', short: 'Volet H' },
  { id: 'circleWipe', label: 'Iris circulaire', short: 'Iris' },
  { id: 'diamondWipe', label: 'Volet losange', short: 'Losange' },
  { id: 'barnDoor', label: 'Portes de scène', short: 'Portes' },
  { id: 'zoom', label: 'Zoom avant', short: 'Zoom +' },
  { id: 'zoomOut', label: 'Zoom arrière', short: 'Zoom -' },
  { id: 'blurFade', label: 'Flou enchaîné', short: 'Flou' },
  { id: 'flip', label: 'Retournement 3D', short: 'Flip' },
];

export function buildSourceFromTemplate(
  tpl: TextTemplate,
  existingId?: string
): SceneSource {
  return {
    id: existingId || `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: tpl.name,
    type: tpl.sourceType,
    visible: true,
    locked: false,
    x: tpl.defaults.x,
    y: tpl.defaults.y,
    width: tpl.defaults.width,
    height: tpl.defaults.height,
    opacity: 1,
    flipX: false,
    maskShape: tpl.defaults.maskShape,
    borderColor: tpl.defaults.borderColor,
    borderWidth: tpl.defaults.borderWidth,
    text: tpl.defaults.text,
    subText: tpl.defaults.subText,
    fontSize: tpl.defaults.fontSize,
    fontFamily: tpl.defaults.fontFamily,
    letterSpacing: tpl.defaults.letterSpacing,
    textColor: tpl.defaults.textColor,
    bgColor: tpl.defaults.bgColor,
    bgOpacity: tpl.defaults.bgOpacity,
    accentColor: tpl.defaults.accentColor,
    textAlign: tpl.defaults.textAlign,
    styleVariant: tpl.defaults.styleVariant,
    animation: tpl.defaults.animation,
    animationSpeed: tpl.defaults.animationSpeed,
    templateId: tpl.id,
    animationTrigger: performance.now(),
  };
}
