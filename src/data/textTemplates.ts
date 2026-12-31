import {
  SceneSource,
  TextAnimationType,
  TextFontFamily,
  TextStyleVariant,
  TransitionType,
} from '../types/studio';

export type TextTemplateCategory =
  | 'Bandeau'
  | 'Titre'
  | 'Intro'
  | 'Culte'
  | 'Journal TV'
  | 'Musique'
  | 'Podcast'
  | 'Sport'
  | 'Événement'
  | 'Alerte'
  | 'Défilant';

export const TEMPLATE_CATEGORIES: ('Tous' | TextTemplateCategory)[] = [
  'Tous',
  'Intro',
  'Bandeau',
  'Titre',
  'Culte',
  'Journal TV',
  'Musique',
  'Podcast',
  'Sport',
  'Événement',
  'Alerte',
  'Défilant',
];

export interface TextTemplate {
  id: string;
  name: string;
  category: TextTemplateCategory;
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

interface PaletteSpec {
  id: string;
  label: string;
  textColor: string;
  bgColor: string;
  accentColor: string;
  borderColor: string;
  bgOpacity: number;
  font: TextFontFamily;
}

const PALETTES: PaletteSpec[] = [
  { id: 'jt-blue', label: 'Bleu JT', textColor: '#F8FAFC', bgColor: '#0B1220', accentColor: '#3B82F6', borderColor: '#3B82F6', bgOpacity: 0.9, font: 'Manrope' },
  { id: 'gold-royal', label: 'Or Royal', textColor: '#FFFBEB', bgColor: '#140F06', accentColor: '#F59E0B', borderColor: '#F59E0B', bgOpacity: 0.92, font: 'Georgia' },
  { id: 'crimson', label: 'Rouge Direct', textColor: '#FFFFFF', bgColor: '#1A0A0D', accentColor: '#E53935', borderColor: '#E53935', bgOpacity: 0.92, font: 'Manrope' },
  { id: 'emerald', label: 'Émeraude', textColor: '#ECFDF5', bgColor: '#061510', accentColor: '#10B981', borderColor: '#10B981', bgOpacity: 0.88, font: 'Plus Jakarta Sans' },
  { id: 'violet', label: 'Violet Louange', textColor: '#F5F3FF', bgColor: '#120B21', accentColor: '#8B5CF6', borderColor: '#8B5CF6', bgOpacity: 0.88, font: 'Plus Jakarta Sans' },
  { id: 'cyan', label: 'Cyan Tech', textColor: '#ECFEFF', bgColor: '#071419', accentColor: '#06B6D4', borderColor: '#06B6D4', bgOpacity: 0.9, font: 'JetBrains Mono' },
  { id: 'slate', label: 'Ardoise Sobre', textColor: '#F8FAFC', bgColor: '#111827', accentColor: '#94A3B8', borderColor: '#475569', bgOpacity: 0.82, font: 'Manrope' },
  { id: 'rose', label: 'Rose Scène', textColor: '#FFF1F2', bgColor: '#1C0A12', accentColor: '#F43F5E', borderColor: '#F43F5E', bgOpacity: 0.88, font: 'Plus Jakarta Sans' },
  { id: 'amber-dark', label: 'Ambre Ciné', textColor: '#FEF3C7', bgColor: '#0D0B07', accentColor: '#D97706', borderColor: '#D97706', bgOpacity: 0.86, font: 'Georgia' },
  { id: 'ice', label: 'Blanc Pur', textColor: '#0F172A', bgColor: '#F8FAFC', accentColor: '#2563EB', borderColor: '#2563EB', bgOpacity: 0.94, font: 'Manrope' },
  { id: 'indigo', label: 'Indigo Nuit', textColor: '#EEF2FF', bgColor: '#0A0D1E', accentColor: '#6366F1', borderColor: '#6366F1', bgOpacity: 0.9, font: 'Plus Jakarta Sans' },
  { id: 'bronze', label: 'Bronze Sanctuaire', textColor: '#FFF7ED', bgColor: '#19100A', accentColor: '#EA580C', borderColor: '#EA580C', bgOpacity: 0.88, font: 'Georgia' },
];

const CORE_TEMPLATES: TextTemplate[] = [
  {
    id: 'tpl-journal-tv',
    name: 'Journal TV — Édition 2026',
    category: 'Journal TV',
    description: 'Bandeau JT STUDIO 2026 net avec liseré bleu et entrée latérale',
    sourceType: 'lowerThird',
    defaults: {
      text: 'JT STUDIO 2026 — EN DIRECT',
      subText: 'Édition spéciale · Actualités du jour',
      x: 0.04,
      y: 0.78,
      width: 0.48,
      height: 0.14,
      fontSize: 36,
      fontFamily: 'Manrope',
      letterSpacing: 0.5,
      textColor: '#F8FAFC',
      bgColor: '#0B1220',
      bgOpacity: 0.92,
      accentColor: '#3B82F6',
      textAlign: 'left',
      styleVariant: 'broadcast',
      maskShape: 'rounded',
      borderColor: '#3B82F6',
      borderWidth: 0,
      animation: 'slideLeft',
      animationSpeed: 0.85,
    },
  },
  {
    id: 'tpl-alerte-direct',
    name: 'Alerte Direct Rouge',
    category: 'Alerte',
    description: 'Bandeau rouge vif haute visibilité avec animation vive',
    sourceType: 'lowerThird',
    defaults: {
      text: 'DERNIÈRE MINUTE',
      subText: 'Connexion en direct avec notre envoyé spécial',
      x: 0.04,
      y: 0.78,
      width: 0.48,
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
    name: 'Podcast Translucide',
    category: 'Podcast',
    description: 'Cartouche vitré raffiné pour interviews et talk-shows',
    sourceType: 'lowerThird',
    defaults: {
      text: 'Nom de l’invité',
      subText: 'Rôle · Épisode en direct',
      x: 0.05,
      y: 0.8,
      width: 0.38,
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
    id: 'tpl-ticker-news',
    name: 'Bandeau Défilant Infos',
    category: 'Défilant',
    description: 'Message continu horizontal pour infos, liens ou versets',
    sourceType: 'text',
    defaults: {
      text: 'Bienvenue sur JT STUDIO 2026 · Posez vos questions en direct · Abonnez-vous et partagez l’émission',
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
];

interface FamilyBlueprint {
  category: TextTemplateCategory;
  sourceType: 'text' | 'lowerThird';
  variants: Array<{
    key: string;
    name: string;
    text: string;
    subText?: string;
    styleVariant: TextStyleVariant;
    animation: TextAnimationType;
    x: number;
    y: number;
    w: number;
    h: number;
    fontSize: number;
    align: 'left' | 'center' | 'right';
    borderWidth: number;
    letterSpacing: number;
    maskShape: SceneSource['maskShape'];
  }>;
  paletteIndices: number[];
}

const BLUEPRINTS: FamilyBlueprint[] = [
  // INTRO — 28 editable intro templates
  {
    category: 'Intro',
    sourceType: 'text',
    paletteIndices: [0, 1, 2, 4, 5, 8, 10],
    variants: [
      { key: 'intro-culte', name: 'Intro Culte Dominical', text: 'BIENVENUE AU CULTE', subText: 'Louange · Parole · Communion', styleVariant: 'cinema', animation: 'fade', x: 0.08, y: 0.3, w: 0.84, h: 0.32, fontSize: 64, align: 'center', borderWidth: 0, letterSpacing: 2, maskShape: 'rounded' },
      { key: 'intro-jt', name: 'Intro Journal & Émission', text: 'JT STUDIO 2026', subText: 'Notre émission commence dans quelques instants', styleVariant: 'broadcast', animation: 'slideUp', x: 0.1, y: 0.32, w: 0.8, h: 0.28, fontSize: 68, align: 'center', borderWidth: 2, letterSpacing: 3, maskShape: 'rounded' },
      { key: 'intro-countdown', name: 'Intro Début Imminent', text: 'NOUS COMMENÇONS BIENTÔT', subText: 'Restez connectés · Invitez un ami', styleVariant: 'glass', animation: 'pulse', x: 0.12, y: 0.34, w: 0.76, h: 0.26, fontSize: 52, align: 'center', borderWidth: 2, letterSpacing: 1.5, maskShape: 'rounded' },
      { key: 'intro-radio', name: 'Intro Radio 24h/24', text: 'RADIO EN DIRECT 24H/24', subText: 'Musique, Parole & Émissions non-stop', styleVariant: 'boxed', animation: 'pop', x: 0.1, y: 0.34, w: 0.8, h: 0.26, fontSize: 58, align: 'center', borderWidth: 2, letterSpacing: 2, maskShape: 'rounded' },
    ],
  },
  // BANDEAU — 36 templates
  {
    category: 'Bandeau',
    sourceType: 'lowerThird',
    paletteIndices: [0, 1, 2, 3, 4, 5, 6, 7, 9],
    variants: [
      { key: 'b-class', name: 'Bandeau Classique', text: 'Nom du présentateur', subText: 'Titre / Fonction en direct', styleVariant: 'broadcast', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.44, h: 0.14, fontSize: 34, align: 'left', borderWidth: 0, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'b-glass', name: 'Bandeau Verre', text: 'Invité spécial', subText: 'En direct sur le plateau', styleVariant: 'glass', animation: 'slideUp', x: 0.04, y: 0.79, w: 0.42, h: 0.13, fontSize: 32, align: 'left', borderWidth: 1, letterSpacing: 0.3, maskShape: 'rounded' },
      { key: 'b-pill', name: 'Bandeau Capsule', text: 'Thème du jour', subText: 'Envoyez vos commentaires', styleVariant: 'pill', animation: 'pop', x: 0.05, y: 0.79, w: 0.42, h: 0.12, fontSize: 30, align: 'left', borderWidth: 1, letterSpacing: 0.5, maskShape: 'rounded' },
      { key: 'b-right', name: 'Bandeau Droite', text: 'Correspondant local', subText: 'Liaison vidéo HD', styleVariant: 'boxed', animation: 'slideLeft', x: 0.52, y: 0.78, w: 0.44, h: 0.13, fontSize: 32, align: 'right', borderWidth: 2, letterSpacing: 0.5, maskShape: 'rounded' },
    ],
  },
  // TITRE — 32 templates
  {
    category: 'Titre',
    sourceType: 'text',
    paletteIndices: [0, 1, 3, 4, 6, 8, 9, 10],
    variants: [
      { key: 't-cine', name: 'Titre Cinéma', text: 'Chapitre I — Nouvelle Saison', styleVariant: 'cinema', animation: 'fade', x: 0.1, y: 0.38, w: 0.8, h: 0.18, fontSize: 64, align: 'center', borderWidth: 0, letterSpacing: 2, maskShape: 'none' },
      { key: 't-type', name: 'Titre Machine à écrire', text: 'MESSAGE EN DIRECT', styleVariant: 'boxed', animation: 'typewriter', x: 0.12, y: 0.4, w: 0.76, h: 0.15, fontSize: 48, align: 'center', borderWidth: 1, letterSpacing: 1, maskShape: 'rounded' },
      { key: 't-top', name: 'Titre En-tête', text: 'ÉDITION SPÉCIALE 2026', styleVariant: 'glass', animation: 'slideUp', x: 0.15, y: 0.05, w: 0.7, h: 0.11, fontSize: 40, align: 'center', borderWidth: 1, letterSpacing: 1.5, maskShape: 'rounded' },
      { key: 't-clean', name: 'Titre Épuré', text: 'Point clé à retenir', styleVariant: 'clean', animation: 'fade', x: 0.1, y: 0.42, w: 0.8, h: 0.14, fontSize: 56, align: 'center', borderWidth: 0, letterSpacing: 0.6, maskShape: 'none' },
    ],
  },
  // CULTE — 32 templates
  {
    category: 'Culte',
    sourceType: 'lowerThird',
    paletteIndices: [1, 4, 8, 11, 0, 3, 10, 6],
    variants: [
      { key: 'c-pred', name: 'Prédication / Orateur', text: 'Pasteur / Orateur', subText: 'Thème du message · Culte en direct', styleVariant: 'broadcast', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.5, h: 0.14, fontSize: 34, align: 'left', borderWidth: 1, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'c-louange', name: 'Moment de Louange', text: 'LOUANGE & ADORATION', subText: 'Chorale & Équipe de louange', styleVariant: 'glass', animation: 'fade', x: 0.2, y: 0.76, w: 0.6, h: 0.14, fontSize: 36, align: 'center', borderWidth: 1, letterSpacing: 1.5, maskShape: 'rounded' },
      { key: 'c-offrande', name: 'Dîmes & Offrandes', text: 'DÎMES & OFFRANDES', subText: 'Merci pour votre générosité', styleVariant: 'boxed', animation: 'slideUp', x: 0.05, y: 0.78, w: 0.46, h: 0.14, fontSize: 32, align: 'left', borderWidth: 2, letterSpacing: 0.8, maskShape: 'rounded' },
      { key: 'c-priere', name: 'Intention de Prière', text: 'TEMPS DE PRIÈRE', subText: 'Envoyez vos requêtes en commentaire', styleVariant: 'pill', animation: 'pulse', x: 0.25, y: 0.06, w: 0.5, h: 0.1, fontSize: 28, align: 'center', borderWidth: 1, letterSpacing: 1.2, maskShape: 'rounded' },
    ],
  },
  // JOURNAL TV — 24 templates
  {
    category: 'Journal TV',
    sourceType: 'lowerThird',
    paletteIndices: [0, 2, 5, 6, 9, 10],
    variants: [
      { key: 'jt-flash', name: 'Flash Info', text: 'FLASH INFO', subText: 'Les faits essentiels de la journée', styleVariant: 'broadcast', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.5, h: 0.14, fontSize: 36, align: 'left', borderWidth: 2, letterSpacing: 1, maskShape: 'rounded' },
      { key: 'jt-meteo', name: 'Point Météo / Lieu', text: 'EN DIRECT DE LA VILLE', subText: 'Reportage spécial sur le terrain', styleVariant: 'boxed', animation: 'slideUp', x: 0.04, y: 0.06, w: 0.36, h: 0.11, fontSize: 26, align: 'left', borderWidth: 1, letterSpacing: 0.8, maskShape: 'rounded' },
      { key: 'jt-debat', name: 'Sujet Débat', text: 'QUESTION DU JOUR', subText: 'Donnez votre avis dans le chat', styleVariant: 'glass', animation: 'fade', x: 0.04, y: 0.78, w: 0.56, h: 0.14, fontSize: 34, align: 'left', borderWidth: 1, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'jt-replay', name: 'Badge Rediffusion', text: 'REDIFFUSION', subText: 'Émission archivée · Programme 24/7', styleVariant: 'pill', animation: 'none', x: 0.74, y: 0.05, w: 0.22, h: 0.09, fontSize: 24, align: 'center', borderWidth: 1, letterSpacing: 1, maskShape: 'rounded' },
    ],
  },
  // MUSIQUE — 24 templates
  {
    category: 'Musique',
    sourceType: 'lowerThird',
    paletteIndices: [4, 7, 1, 5, 10, 2],
    variants: [
      { key: 'm-track', name: 'Titre en cours', text: 'Titre du chant / morceau', subText: 'Artiste · Album 2026', styleVariant: 'glass', animation: 'slideLeft', x: 0.04, y: 0.79, w: 0.44, h: 0.13, fontSize: 32, align: 'left', borderWidth: 1, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'm-lyrics', name: 'Ligne de Paroles', text: 'Saisissez ici les paroles du cantique', styleVariant: 'cinema', animation: 'fade', x: 0.06, y: 0.82, w: 0.88, h: 0.12, fontSize: 38, align: 'center', borderWidth: 0, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'm-concert', name: 'Affiche Concert', text: 'CONCERT LIVE', subText: 'En direct sur toutes nos plateformes', styleVariant: 'boxed', animation: 'pop', x: 0.18, y: 0.36, w: 0.64, h: 0.22, fontSize: 54, align: 'center', borderWidth: 2, letterSpacing: 2, maskShape: 'rounded' },
      { key: 'm-radio', name: 'Capsule Radio Song', text: '♫ EN ONDE MAINTENANT', subText: 'Radio JT STUDIO 2026 · 24h/24', styleVariant: 'pill', animation: 'slideUp', x: 0.04, y: 0.05, w: 0.38, h: 0.1, fontSize: 24, align: 'left', borderWidth: 1, letterSpacing: 0.6, maskShape: 'rounded' },
    ],
  },
  // PODCAST — 20 templates
  {
    category: 'Podcast',
    sourceType: 'lowerThird',
    paletteIndices: [1, 3, 6, 7, 10],
    variants: [
      { key: 'p-host', name: 'Hôte Podcast', text: 'Animateur / Hôte', subText: 'Podcast · Saison 2026', styleVariant: 'glass', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.4, h: 0.13, fontSize: 32, align: 'left', borderWidth: 1, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'p-topic', name: 'Chapitre Podcast', text: 'SUJET #1', subText: 'Discussion ouverte avec nos invités', styleVariant: 'boxed', animation: 'slideUp', x: 0.04, y: 0.06, w: 0.42, h: 0.12, fontSize: 28, align: 'left', borderWidth: 2, letterSpacing: 0.5, maskShape: 'rounded' },
      { key: 'p-social', name: 'Réseaux Podcast', text: '@jtstudio2026', subText: 'Suivez & partagez l’épisode', styleVariant: 'pill', animation: 'fade', x: 0.6, y: 0.8, w: 0.35, h: 0.11, fontSize: 26, align: 'center', borderWidth: 1, letterSpacing: 0.5, maskShape: 'rounded' },
      { key: 'p-qa', name: 'Question Auditeur', text: 'QUESTION DU PUBLIC', subText: 'Lue en direct à l’antenne', styleVariant: 'broadcast', animation: 'pop', x: 0.08, y: 0.76, w: 0.6, h: 0.15, fontSize: 32, align: 'left', borderWidth: 1, letterSpacing: 0.4, maskShape: 'rounded' },
    ],
  },
  // SPORT — 20 templates
  {
    category: 'Sport',
    sourceType: 'lowerThird',
    paletteIndices: [2, 3, 0, 5, 1],
    variants: [
      { key: 's-score', name: 'Score Match', text: 'ÉQUIPE A  2 — 1  ÉQUIPE B', subText: '2e Mi-temps · Direct HD', styleVariant: 'boxed', animation: 'slideUp', x: 0.04, y: 0.05, w: 0.42, h: 0.11, fontSize: 28, align: 'center', borderWidth: 2, letterSpacing: 1, maskShape: 'rounded' },
      { key: 's-player', name: 'Fiche Joueur', text: 'NOM DU JOUEUR #10', subText: 'Attaquant · Statistiques du match', styleVariant: 'broadcast', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.44, h: 0.14, fontSize: 32, align: 'left', borderWidth: 1, letterSpacing: 0.6, maskShape: 'rounded' },
      { key: 's-goal', name: 'Moment Fort / But', text: 'ACTION DÉCISIVE !', subText: 'Revivez le temps fort en direct', styleVariant: 'pill', animation: 'pop', x: 0.25, y: 0.14, w: 0.5, h: 0.12, fontSize: 40, align: 'center', borderWidth: 2, letterSpacing: 1.5, maskShape: 'rounded' },
      { key: 's-final', name: 'Score Final', text: 'SCORE FINAL', subText: 'Merci d’avoir suivi la rencontre', styleVariant: 'glass', animation: 'fade', x: 0.22, y: 0.36, w: 0.56, h: 0.22, fontSize: 50, align: 'center', borderWidth: 2, letterSpacing: 2, maskShape: 'rounded' },
    ],
  },
  // ÉVÉNEMENT — 20 templates
  {
    category: 'Événement',
    sourceType: 'lowerThird',
    paletteIndices: [1, 7, 8, 9, 11],
    variants: [
      { key: 'e-wedding', name: 'Mariage & Cérémonie', text: 'CÉLÉBRATION EN DIRECT', subText: 'Merci de partager ce moment avec nous', styleVariant: 'cinema', animation: 'fade', x: 0.14, y: 0.76, w: 0.72, h: 0.15, fontSize: 36, align: 'center', borderWidth: 1, letterSpacing: 1.2, maskShape: 'rounded' },
      { key: 'e-conf', name: 'Conférence / Séminaire', text: 'Intervenant principal', subText: 'Session plénière · Visioconférence', styleVariant: 'broadcast', animation: 'slideLeft', x: 0.04, y: 0.78, w: 0.48, h: 0.14, fontSize: 32, align: 'left', borderWidth: 0, letterSpacing: 0.4, maskShape: 'rounded' },
      { key: 'e-gala', name: 'Soirée de Gala', text: 'SOIRÉE SPÉCIALE 2026', subText: 'Édition prestigieuse', styleVariant: 'glass', animation: 'slideUp', x: 0.18, y: 0.36, w: 0.64, h: 0.22, fontSize: 48, align: 'center', borderWidth: 2, letterSpacing: 1.8, maskShape: 'rounded' },
      { key: 'e-date', name: 'Rappel Date & Heure', text: 'PROCHAIN RENDEZ-VOUS', subText: 'Dimanche à 10h00 · En direct', styleVariant: 'boxed', animation: 'pop', x: 0.58, y: 0.06, w: 0.38, h: 0.12, fontSize: 24, align: 'center', borderWidth: 1, letterSpacing: 0.8, maskShape: 'rounded' },
    ],
  },
  // ALERTE — 16 templates
  {
    category: 'Alerte',
    sourceType: 'text',
    paletteIndices: [2, 1, 7, 5],
    variants: [
      { key: 'a-urgent', name: 'Alerte Urgente', text: 'INFORMATION IMPORTANTE', subText: 'Restez attentifs à l’annonce', styleVariant: 'boxed', animation: 'pulse', x: 0.15, y: 0.06, w: 0.7, h: 0.12, fontSize: 32, align: 'center', borderWidth: 2, letterSpacing: 1.5, maskShape: 'rounded' },
      { key: 'a-cta', name: 'Appel à l’action', text: 'ABONNEZ-VOUS & PARTAGEZ', styleVariant: 'pill', animation: 'pulse', x: 0.62, y: 0.06, w: 0.34, h: 0.09, fontSize: 24, align: 'center', borderWidth: 1, letterSpacing: 0.6, maskShape: 'rounded' },
      { key: 'a-live', name: 'Badge EN DIRECT', text: '● EN DIRECT', styleVariant: 'pill', animation: 'pulse', x: 0.03, y: 0.04, w: 0.16, h: 0.075, fontSize: 24, align: 'center', borderWidth: 0, letterSpacing: 1, maskShape: 'rounded' },
      { key: 'a-wa', name: 'Contact WhatsApp', text: 'Écrivez-nous sur WhatsApp', subText: 'Vos témoignages et questions passent à l’antenne', styleVariant: 'glass', animation: 'slideUp', x: 0.04, y: 0.79, w: 0.44, h: 0.13, fontSize: 28, align: 'left', borderWidth: 1, letterSpacing: 0.3, maskShape: 'rounded' },
    ],
  },
  // DÉFILANT — 16 templates
  {
    category: 'Défilant',
    sourceType: 'text',
    paletteIndices: [0, 1, 2, 3, 4, 5, 6, 10],
    variants: [
      { key: 'd-news', name: 'Défilant Actualités', text: 'JT STUDIO 2026 EN DIRECT · Retrouvez toute notre programmation 24h/24 sur 7 jours · Participez dans les commentaires', styleVariant: 'ticker', animation: 'marquee', x: 0, y: 0.91, w: 1, h: 0.075, fontSize: 28, align: 'left', borderWidth: 0, letterSpacing: 0.6, maskShape: 'none' },
      { key: 'd-top', name: 'Défilant Haut', text: 'BIENVENUE · Écoutez notre Web Radio 24h/24 · Envoyez vos messages pour les faire défiler à l’antenne', styleVariant: 'ticker', animation: 'marquee', x: 0, y: 0.0, w: 1, h: 0.068, fontSize: 26, align: 'left', borderWidth: 0, letterSpacing: 0.5, maskShape: 'none' },
    ],
  },
];

function generateLibraryTemplates(): TextTemplate[] {
  const list: TextTemplate[] = [...CORE_TEMPLATES];
  for (const bp of BLUEPRINTS) {
    for (const v of bp.variants) {
      for (const pIdx of bp.paletteIndices) {
        const pal = PALETTES[pIdx];
        list.push({
          id: `tpl-${v.key}-${pal.id}`,
          name: `${v.name} · ${pal.label}`,
          category: bp.category,
          description: `Modèle ${bp.category.toLowerCase()} modifiable (${pal.label}) avec animation ${v.animation}`,
          sourceType: bp.sourceType,
          defaults: {
            text: v.text,
            subText: v.subText,
            x: v.x,
            y: v.y,
            width: v.w,
            height: v.h,
            fontSize: v.fontSize,
            fontFamily: pal.font,
            letterSpacing: v.letterSpacing,
            textColor: pal.textColor,
            bgColor: pal.bgColor,
            bgOpacity: pal.bgOpacity,
            accentColor: pal.accentColor,
            textAlign: v.align,
            styleVariant: v.styleVariant,
            maskShape: v.maskShape,
            borderColor: pal.borderColor,
            borderWidth: v.borderWidth,
            animation: v.animation,
            animationSpeed: v.animation === 'marquee' ? 10 : 0.9,
          },
        });
      }
    }
  }
  return list;
}

// 268+ distinct, editable title & intro templates ready for JT STUDIO 2026
export const TEXT_TEMPLATES: TextTemplate[] = generateLibraryTemplates();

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
