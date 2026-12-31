import { ScriptureLayoutMode } from '../types/studio';

export interface ScriptureLayoutPreset {
  id: ScriptureLayoutMode;
  label: string;
  shortDesc: string;
}

export const SCRIPTURE_LAYOUTS: ScriptureLayoutPreset[] = [
  { id: 'lowerThird', label: 'Bandeau bas', shortDesc: 'Classique sur vidéo' },
  { id: 'fullscreen', label: 'Plein écran', shortDesc: 'Fond sombre centré' },
  { id: 'glass', label: 'Carte vitrée', shortDesc: 'Translucide centrée' },
  { id: 'splitLeft', label: 'Demi-écran gauche', shortDesc: 'Caméra à droite' },
  { id: 'splitRight', label: 'Demi-écran droit', shortDesc: 'Caméra à gauche' },
  { id: 'topBanner', label: 'Bandeau haut', shortDesc: 'En haut de l’image' },
  { id: 'bottomBar', label: 'Barre cinéma', shortDesc: 'Minimaliste pleine largeur' },
  { id: 'centerCard', label: 'Carte encadrée', shortDesc: 'Bordure accentuée' },
  { id: 'sideColumn', label: 'Colonne droite', shortDesc: 'Panneau vertical' },
  { id: 'tickerScroll', label: 'Bande défilante', shortDesc: 'Texte continu en bas' },
  { id: 'worshipGradient', label: 'Louange dégradée', shortDesc: 'Ambiance concert violet' },
  { id: 'goldClassic', label: 'Classique doré', shortDesc: 'Style solennel église' },
];
