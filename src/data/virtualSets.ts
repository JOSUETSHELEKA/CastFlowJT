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

export type VirtualSetCategory =
  | 'Journal TV'
  | 'Église'
  | 'Talk-show'
  | 'Conférence'
  | 'Studio'
  | 'Nature & Ciel'
  | 'Lumière & Or'
  | 'Minimaliste';

export interface VirtualSetPreset {
  id: string;
  name: string;
  category: VirtualSetCategory;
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

type BgMotif = 'beams' | 'bokeh' | 'grid' | 'arcs' | 'horizon' | 'stained' | 'waves' | 'minimal';

function makeStudioBgSvg(
  c1: string,
  c2: string,
  c3: string,
  accent: string,
  motif: BgMotif,
  seed: number
): string {
  const id = `g${seed}`;
  let art = '';
  if (motif === 'beams') {
    art = `<polygon points="180,0 440,0 640,720 40,720" fill="${accent}" opacity="0.10"/>
<polygon points="740,0 1020,0 1240,720 560,720" fill="${accent}" opacity="0.09"/>
<polygon points="480,0 780,0 900,720 360,720" fill="#ffffff" opacity="0.05"/>
<ellipse cx="640" cy="680" rx="540" ry="110" fill="${accent}" opacity="0.16"/>`;
  } else if (motif === 'bokeh') {
    const pts = [
      [140, 180, 90], [320, 520, 130], [540, 160, 75], [760, 420, 150],
      [980, 190, 100], [1140, 520, 110], [220, 390, 55], [640, 340, 180],
      [880, 610, 65], [440, 260, 42], [1050, 340, 50], [120, 620, 80],
    ];
    art = pts
      .map(([x, y, r], i) => {
        const shiftX = (x + seed * 17 * (i + 1)) % 1240;
        const fill = i % 3 === 0 ? '#ffffff' : accent;
        const op = i % 2 === 0 ? '0.13' : '0.07';
        return `<circle cx="${shiftX}" cy="${y}" r="${r}" fill="${fill}" opacity="${op}"/>`;
      })
      .join('');
  } else if (motif === 'grid') {
    const lines: string[] = [];
    for (let x = 0; x <= 1280; x += 64) {
      lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="720" stroke="${accent}" stroke-opacity="0.10" stroke-width="1"/>`);
    }
    for (let y = 0; y <= 720; y += 64) {
      lines.push(`<line x1="0" y1="${y}" x2="1280" y2="${y}" stroke="${accent}" stroke-opacity="0.10" stroke-width="1"/>`);
    }
    art = `${lines.join('')}
<line x1="0" y1="540" x2="1280" y2="540" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/>
<ellipse cx="640" cy="540" rx="520" ry="120" fill="${accent}" opacity="0.15"/>`;
  } else if (motif === 'arcs') {
    art = `<circle cx="640" cy="860" r="560" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="4"/>
<circle cx="640" cy="860" r="460" fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="2"/>
<circle cx="640" cy="860" r="680" fill="none" stroke="#ffffff" stroke-opacity="0.08" stroke-width="2"/>
<path d="M0,130 Q640,260 1280,110 L1280,0 L0,0 Z" fill="${accent}" opacity="0.09"/>
<ellipse cx="640" cy="360" rx="390" ry="190" fill="${accent}" opacity="0.08"/>`;
  } else if (motif === 'horizon') {
    art = `<circle cx="${360 + (seed % 5) * 140}" cy="290" r="130" fill="#ffffff" opacity="0.20"/>
<circle cx="${360 + (seed % 5) * 140}" cy="290" r="260" fill="${accent}" opacity="0.18"/>
<path d="M0,450 Q260,360 540,435 T1040,410 T1280,440 L1280,720 L0,720 Z" fill="${c3}" opacity="0.65"/>
<path d="M0,515 Q340,460 720,520 T1280,490 L1280,720 L0,720 Z" fill="${c1}" opacity="0.72"/>
<rect x="0" y="545" width="1280" height="175" fill="${c1}" opacity="0.35"/>`;
  } else if (motif === 'stained') {
    art = `<polygon points="640,0 820,720 460,720" fill="${accent}" opacity="0.12"/>
<polygon points="0,0 260,720 0,720" fill="${accent}" opacity="0.10"/>
<polygon points="1280,0 1020,720 1280,720" fill="${accent}" opacity="0.10"/>
<line x1="640" y1="60" x2="640" y2="540" stroke="#ffffff" stroke-opacity="0.22" stroke-width="10"/>
<line x1="480" y1="210" x2="800" y2="210" stroke="#ffffff" stroke-opacity="0.22" stroke-width="10"/>
<circle cx="640" cy="210" r="220" fill="${accent}" opacity="0.12"/>`;
  } else if (motif === 'waves') {
    art = `<path d="M0,410 C320,280 580,530 940,360 C1100,290 1200,330 1280,300 L1280,720 L0,720 Z" fill="${accent}" opacity="0.14"/>
<path d="M0,490 C280,380 620,610 980,440 C1120,380 1220,410 1280,390 L1280,720 L0,720 Z" fill="${accent}" opacity="0.18"/>
<path d="M0,565 C360,480 760,660 1280,510 L1280,720 L0,720 Z" fill="#000000" opacity="0.22"/>`;
  } else {
    art = `<rect x="48" y="48" width="1184" height="624" rx="20" fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="2"/>
<circle cx="1020" cy="180" r="290" fill="${accent}" opacity="0.10"/>
<circle cx="220" cy="590" r="240" fill="#ffffff" opacity="0.05"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
<defs>
<linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="${c1}"/>
<stop offset="52%" stop-color="${c2}"/>
<stop offset="100%" stop-color="${c3}"/>
</linearGradient>
<radialGradient id="${id}r" cx="50%" cy="35%" r="65%">
<stop offset="0%" stop-color="${accent}" stop-opacity="0.20"/>
<stop offset="100%" stop-color="#000000" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="1280" height="720" fill="url(#${id})"/>
<rect width="1280" height="720" fill="url(#${id}r)"/>
${art}
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface ExtraBgSpec {
  id: string;
  name: string;
  category: VirtualSetCategory;
  desc: string;
  c1: string;
  c2: string;
  c3: string;
  accent: string;
  motif: BgMotif;
  chroma?: boolean;
  bannerTitle?: string;
}

const EXTRA_BACKGROUNDS: ExtraBgSpec[] = [
  // Église & Culte
  { id: 'bg-sanctuary-dawn', name: 'Aube du Sanctuaire', category: 'Église', desc: 'Rayons dorés apaisants pour louange matinale et méditation', c1: '#140E06', c2: '#3B240E', c3: '#0C0804', accent: '#F59E0B', motif: 'stained', bannerTitle: 'Culte du Matin' },
  { id: 'bg-worship-royal', name: 'Adoration Bleu Royal', category: 'Église', desc: 'Profond bleu nuit avec bokeh lumineux pour temps d’adoration', c1: '#050B1D', c2: '#122963', c3: '#040814', accent: '#60A5FA', motif: 'bokeh', bannerTitle: 'Moment d’Adoration' },
  { id: 'bg-grace-violet', name: 'Louange Pourpre & Or', category: 'Église', desc: 'Décor de scène violet avec éclats doux pour chorales', c1: '#120521', c2: '#311254', c3: '#0A0414', accent: '#C084FC', motif: 'beams', bannerTitle: 'Louange en Direct' },
  { id: 'bg-cross-emerald', name: 'Espérance Émeraude', category: 'Église', desc: 'Ambiance verte lumineuse et sobre pour prédications', c1: '#04120D', c2: '#0B3325', c3: '#030B08', accent: '#34D399', motif: 'stained', bannerTitle: 'Parole du Jour' },
  { id: 'bg-prayer-indigo', name: 'Intercession Nocturne', category: 'Église', desc: 'Halos indigo calmes pour soirées de prière', c1: '#07081C', c2: '#191D4D', c3: '#050614', accent: '#818CF8', motif: 'bokeh', bannerTitle: 'Veillée de Prière' },
  { id: 'bg-choir-crimson', name: 'Célébration Rubis', category: 'Église', desc: 'Projecteurs rouges veloutés pour concerts gospel et fêtes', c1: '#1C050B', c2: '#4A0F1D', c3: '#0E0306', accent: '#FB7185', motif: 'beams', bannerTitle: 'Grande Célébration' },
  // Journal TV
  { id: 'bg-news-midnight', name: 'JT Minuit Cyan', category: 'Journal TV', desc: 'Grille broadcast bleu nuit avec ligne d’horizon cyan', c1: '#040914', c2: '#0D213B', c3: '#050B16', accent: '#06B6D4', motif: 'grid', chroma: true, bannerTitle: 'Journal de Minuit' },
  { id: 'bg-news-redline', name: 'Flash Info Rouge', category: 'Journal TV', desc: 'Décor alerte info dynamique pour éditions spéciales', c1: '#140507', c2: '#330B11', c3: '#0B0406', accent: '#EF4444', motif: 'arcs', chroma: true, bannerTitle: 'Flash Info' },
  { id: 'bg-news-silver', name: 'Studio Actu Argent', category: 'Journal TV', desc: 'Fond clair gris acier professionnel pour interviews', c1: '#CBD5E1', c2: '#E2E8F0', c3: '#94A3B8', accent: '#2563EB', motif: 'grid', bannerTitle: 'Le Point Info' },
  { id: 'bg-news-globe', name: 'Plateau Monde 24/7', category: 'Journal TV', desc: 'Arcs bleu cobalt pour chaîne d’information continue', c1: '#040A1A', c2: '#0A245E', c3: '#030815', accent: '#38BDF8', motif: 'arcs', chroma: true, bannerTitle: 'Info Continue 24/7' },
  { id: 'bg-news-finance', name: 'Économie & Marchés', category: 'Journal TV', desc: 'Grille émeraude et anthracite pour chroniques économiques', c1: '#060F12', c2: '#0E2A2D', c3: '#050A0C', accent: '#10B981', motif: 'grid', chroma: true, bannerTitle: 'Focus Économie' },
  // Talk-show & Podcast
  { id: 'bg-talk-warm', name: 'Salon Ambre & Café', category: 'Talk-show', desc: 'Ambiance chaleureuse noisette pour entretiens intimes', c1: '#18100A', c2: '#3B2313', c3: '#0E0905', accent: '#F59E0B', motif: 'bokeh', bannerTitle: 'Rencontre' },
  { id: 'bg-talk-neon', name: 'Late Show Néon', category: 'Talk-show', desc: 'Faisceaux magenta et cyan pour émissions dynamiques', c1: '#0B071C', c2: '#2B0D44', c3: '#071B2E', accent: '#EC4899', motif: 'beams', bannerTitle: 'Late Show' },
  { id: 'bg-talk-teal', name: 'Interview Turquoise', category: 'Talk-show', desc: 'Vagues douces bleu-vert très reposantes pour podcasts', c1: '#041418', c2: '#0C353D', c3: '#030C0F', accent: '#2DD4BF', motif: 'waves', bannerTitle: 'Le Podcast' },
  { id: 'bg-talk-plum', name: 'Plateau Femmes & Culture', category: 'Talk-show', desc: 'Décor prune soyeux avec lumière rose doré', c1: '#1B0917', c2: '#421638', c3: '#0F050D', accent: '#F472B6', motif: 'arcs', bannerTitle: 'Paroles & Culture' },
  { id: 'bg-talk-sand', name: 'Salon Lumière Douce', category: 'Talk-show', desc: 'Fond crème lumineux pour talk-shows de jour', c1: '#E7E0D6', c2: '#F5F0E8', c3: '#D1C4B2', accent: '#B45309', motif: 'minimal', bannerTitle: 'Bonjour Direct' },
  // Conférence
  { id: 'bg-conf-keynote', name: 'Keynote Bleu Électrique', category: 'Conférence', desc: 'Faisceaux architecturaux haute netteté pour présentations', c1: '#060B18', c2: '#0D2654', c3: '#040812', accent: '#3B82F6', motif: 'beams', chroma: true, bannerTitle: 'Keynote 2026' },
  { id: 'bg-conf-summit', name: 'Sommet Tech Émeraude', category: 'Conférence', desc: 'Grille moderne cyan-vert pour webinaires et formations', c1: '#061316', c2: '#0A2E33', c3: '#040C0F', accent: '#14B8A6', motif: 'grid', bannerTitle: 'Formation en Direct' },
  { id: 'bg-conf-forum', name: 'Auditorium Ardoise', category: 'Conférence', desc: 'Fond sobre pour tables rondes et partages d’écran', c1: '#0B1018', c2: '#1C2536', c3: '#070A10', accent: '#94A3B8', motif: 'arcs', bannerTitle: 'Forum Live' },
  { id: 'bg-conf-medical', name: 'Conférence Santé Claire', category: 'Conférence', desc: 'Fond bleu pâle propre pour santé, éducation et science', c1: '#E0F2FE', c2: '#F0F9FF', c3: '#BAE6FD', accent: '#0284C7', motif: 'waves', bannerTitle: 'Webinaire Santé' },
  // Studio
  { id: 'bg-studio-carbon', name: 'Studio Carbone Pro', category: 'Studio', desc: 'Noir mat structuré avec micro-cadre bleu subtil', c1: '#090B0E', c2: '#151922', c3: '#060709', accent: '#3B82F6', motif: 'minimal', chroma: true, bannerTitle: 'JT STUDIO 2026' },
  { id: 'bg-studio-cobalt', name: 'Studio Cobalt Vagues', category: 'Studio', desc: 'Vagues graphiques bleu profond pour transitions propres', c1: '#051024', c2: '#0E2E68', c3: '#040B19', accent: '#60A5FA', motif: 'waves', bannerTitle: 'Direct Studio' },
  { id: 'bg-studio-sunset', name: 'Studio Couchant Corail', category: 'Studio', desc: 'Dégradé chaleureux corail-indigo pour magazines', c1: '#1E0B1A', c2: '#5B1F3A', c3: '#9A3412', accent: '#FB923C', motif: 'waves', bannerTitle: 'Magazine' },
  { id: 'bg-studio-radio-wave', name: 'Studio Onde Radio', category: 'Studio', desc: 'Décor audio lumineux rose et violet pour émissions radio', c1: '#0F071E', c2: '#2A1048', c3: '#190A24', accent: '#F43F5E', motif: 'arcs', bannerTitle: 'Radio 24h/24' },
  { id: 'bg-studio-cyber', name: 'Studio Futuriste Cyan', category: 'Studio', desc: 'Lignes cyber lumineuses pour gaming, tech et live jeunes', c1: '#040D14', c2: '#092B38', c3: '#03080D', accent: '#22D3EE', motif: 'grid', bannerTitle: 'Live Tech' },
  // Nature & Ciel
  { id: 'bg-nat-sky', name: 'Ciel Azur & Soleil', category: 'Nature & Ciel', desc: 'Horizon bleu lumineux pour chants, météo et intros joyeuses', c1: '#0369A1', c2: '#38BDF8', c3: '#0284C7', accent: '#FEF08A', motif: 'horizon', bannerTitle: 'Paix & Espérance' },
  { id: 'bg-nat-sunrise', name: 'Lever de Soleil Doré', category: 'Nature & Ciel', desc: 'Ciel matinal orangé et rose pour prières du matin', c1: '#431407', c2: '#C2410C', c3: '#F59E0B', accent: '#FDE68A', motif: 'horizon', bannerTitle: 'Nouveau Jour' },
  { id: 'bg-nat-dusk', name: 'Crépuscule Violet', category: 'Nature & Ciel', desc: 'Horizon crépusculaire poétique pour cantiques calmes', c1: '#1E1B4B', c2: '#581C87', c3: '#BE185D', accent: '#FBCFE8', motif: 'horizon', bannerTitle: 'Louange du Soir' },
  { id: 'bg-nat-forest', name: 'Forêt Émeraude', category: 'Nature & Ciel', desc: 'Tons verts apaisants évoquant calme et nature', c1: '#052E16', c2: '#14532D', c3: '#064E3B', accent: '#86EFAC', motif: 'horizon', bannerTitle: 'Méditation' },
  { id: 'bg-nat-ocean', name: 'Océan Profond', category: 'Nature & Ciel', desc: 'Vagues bleu océan pour fond de versets bibliques', c1: '#082F49', c2: '#0C4A6E', c3: '#0284C7', accent: '#7DD3FC', motif: 'waves', bannerTitle: 'Eau Vive' },
  { id: 'bg-nat-aurora', name: 'Aurore Boréale', category: 'Nature & Ciel', desc: 'Rubans lumineux vert et indigo sur ciel nocturne', c1: '#020617', c2: '#0F2E3D', c3: '#064E3B', accent: '#34D399', motif: 'waves', bannerTitle: 'Nuit de Louange' },
  { id: 'bg-nat-desert', name: 'Sable & Horizon Chaud', category: 'Nature & Ciel', desc: 'Dunes chaudes ambre et terre cuite très élégantes', c1: '#451A03', c2: '#92400E', c3: '#D97706', accent: '#FDE68A', motif: 'horizon', bannerTitle: 'Parole & Vie' },
  { id: 'bg-nat-clouds', name: 'Nuages Célestes', category: 'Nature & Ciel', desc: 'Ciel clair pastel idéal pour textes noirs ou bleus', c1: '#BFDBFE', c2: '#EFF6FF', c3: '#93C5FD', accent: '#FFFFFF', motif: 'horizon', bannerTitle: 'Harmonie' },
  // Lumière & Or
  { id: 'bg-gold-royal', name: 'Or Royal Impérial', category: 'Lumière & Or', desc: 'Noir profond rehaussé de faisceaux dorés prestigieux', c1: '#0A0803', c2: '#2B1F06', c3: '#070502', accent: '#FBBF24', motif: 'beams', chroma: true, bannerTitle: 'Gala & Honneur' },
  { id: 'bg-gold-bokeh', name: 'Poussière d’Or Bokeh', category: 'Lumière & Or', desc: 'Halo de lumières dorées floues pour fêtes et mariages', c1: '#140E04', c2: '#3B2809', c3: '#0D0902', accent: '#FCD34D', motif: 'bokeh', bannerTitle: 'Célébration' },
  { id: 'bg-gold-champagne', name: 'Champagne Lumineux', category: 'Lumière & Or', desc: 'Fond doré clair raffiné pour annonces et cérémonies', c1: '#FEF3C7', c2: '#FDE68A', c3: '#D97706', accent: '#FFFBEB', motif: 'bokeh', bannerTitle: 'Annonce Spéciale' },
  { id: 'bg-gold-bronze', name: 'Bronze & Cuivre', category: 'Lumière & Or', desc: 'Reflets cuivrés chauds pour émissions culturelles', c1: '#170B05', c2: '#3E1C0A', c3: '#0F0703', accent: '#FB923C', motif: 'arcs', bannerTitle: 'Soirée Spéciale' },
  { id: 'bg-gold-starlight', name: 'Éclats Étoilés', category: 'Lumière & Or', desc: 'Ciel obsidienne parsemé de reflets argent et or', c1: '#05060A', c2: '#131726', c3: '#040508', accent: '#FDE047', motif: 'bokeh', bannerTitle: 'Noël & Fêtes' },
  { id: 'bg-gold-rays', name: 'Rayons de Gloire', category: 'Lumière & Or', desc: 'Projecteurs dorés symétriques idéals pour cantiques', c1: '#1A1104', c2: '#4A310B', c3: '#0D0902', accent: '#F59E0B', motif: 'stained', bannerTitle: 'À Toi la Gloire' },
  // Minimaliste
  { id: 'bg-min-pure-white', name: 'Blanc Studio Pur', category: 'Minimaliste', desc: 'Fond blanc très propre pour présentations et PowerPoint', c1: '#F8FAFC', c2: '#FFFFFF', c3: '#E2E8F0', accent: '#3B82F6', motif: 'minimal', bannerTitle: 'Présentation' },
  { id: 'bg-min-charcoal', name: 'Anthracite Épuré', category: 'Minimaliste', desc: 'Gris charbon sobre et reposant pour longues émissions', c1: '#111827', c2: '#1F2937', c3: '#0F172A', accent: '#64748B', motif: 'minimal', bannerTitle: 'Direct' },
  { id: 'bg-min-navy', name: 'Bleu Marine Sobre', category: 'Minimaliste', desc: 'Classique intemporel très lisible avec texte blanc', c1: '#0A192F', c2: '#112240', c3: '#071120', accent: '#64FFDA', motif: 'minimal', bannerTitle: 'Émission' },
  { id: 'bg-min-ivory', name: 'Ivoire Doux', category: 'Minimaliste', desc: 'Teinte papier crème élégante pour lectures bibliques', c1: '#FAF7F2', c2: '#F3EDE2', c3: '#E6DCC8', accent: '#92400E', motif: 'minimal', bannerTitle: 'Lecture' },
  { id: 'bg-min-slate-blue', name: 'Ardoise Bleutée', category: 'Minimaliste', desc: 'Contraste doux idéal pour visioconférences et cours', c1: '#1E293B', c2: '#334155', c3: '#0F172A', accent: '#38BDF8', motif: 'minimal', bannerTitle: 'Conférence' },
  { id: 'bg-min-burgundy', name: 'Bordeaux Velours', category: 'Minimaliste', desc: 'Fond uni profond bordeaux pour soirées solennelles', c1: '#2B0A14', c2: '#4A1021', c3: '#1A060C', accent: '#FB7185', motif: 'minimal', bannerTitle: 'Édition Spéciale' },
  { id: 'bg-min-obsidian', name: 'Noir Obsidienne', category: 'Minimaliste', desc: 'Fond noir absolu discret pour incrustations vidéo', c1: '#000000', c2: '#0A0D12', c3: '#000000', accent: '#3B82F6', motif: 'minimal', chroma: true, bannerTitle: 'Écran Noir Propre' },
  { id: 'bg-min-green-screen', name: 'Fond Vert Chroma Pur', category: 'Minimaliste', desc: 'Vert uni calibré pour tests ou découpes chroma externes', c1: '#00B140', c2: '#00C853', c3: '#00A138', accent: '#00E676', motif: 'minimal', bannerTitle: 'Chroma Key' },
];

const RAW_VIRTUAL_SETS: VirtualSetPreset[] = [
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
    bannerSubtitle: 'Actualités · JT STUDIO 2026',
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
    bannerSubtitle: 'JT STUDIO 2026',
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
  {
    id: 'vs-jt-2026',
    name: 'Plateau Officiel JT 2026',
    category: 'Journal TV',
    description: 'Décor bleu nuit et or signé JT STUDIO 2026 pour émissions phares',
    gradientCss: 'linear-gradient(135deg, #070B14 0%, #0F2347 55%, #1A1405 100%)',
    fallbackColor: '#0C1730',
    accentColor: '#F59E0B',
    defaultChroma: true,
    cameraSlot: { x: 0.25, y: 0.12, width: 0.5, height: 0.74, mask: 'rounded' },
    bannerTitle: 'JT STUDIO 2026',
    bannerSubtitle: 'Édition spéciale en direct',
  },
  {
    id: 'vs-church-gold',
    name: 'Sanctuaire Doré',
    category: 'Église',
    description: 'Fond solennel chaleureux pour prédications, cérémonies et veillées',
    gradientCss: 'linear-gradient(160deg, #161005 0%, #2C1E0B 50%, #0C0906 100%)',
    fallbackColor: '#211608',
    accentColor: '#F59E0B',
    defaultChroma: false,
    cameraSlot: { x: 0.06, y: 0.12, width: 0.44, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Parole & Enseignement',
    bannerSubtitle: 'Culte retransmis en direct',
  },
  {
    id: 'vs-worship-concert',
    name: 'Scène Louange Concert',
    category: 'Église',
    description: 'Ambiance indigo et violet lumineux pour soirées de louange et chorales',
    gradientCss: 'linear-gradient(135deg, #0B0618 0%, #24104A 52%, #081226 100%)',
    fallbackColor: '#190C33',
    accentColor: '#8B5CF6',
    defaultChroma: false,
    cameraSlot: { x: 0.12, y: 0.1, width: 0.76, height: 0.74, mask: 'rounded' },
    bannerTitle: 'Soirée de Louange',
    bannerSubtitle: 'Chorale & Adoration en direct',
  },
  {
    id: 'vs-radio-247',
    name: 'Studio Radio 24h/24',
    category: 'Studio',
    description: 'Plateau radio sombre avec touches néon pour diffusion audio non-stop',
    gradientCss: 'linear-gradient(135deg, #090C12 0%, #1F102B 60%, #190D16 100%)',
    fallbackColor: '#150D1E',
    accentColor: '#EC4899',
    defaultChroma: false,
    cameraSlot: { x: 0.28, y: 0.18, width: 0.44, height: 0.62, mask: 'circle' },
    bannerTitle: 'RADIO JT 24H/24',
    bannerSubtitle: 'En direct non-stop · Rejoignez l’écoute',
  },
  {
    id: 'vs-conf-100',
    name: 'Plateau Visio & Séminaire',
    category: 'Conférence',
    description: 'Écran large épuré conçu pour réunions 100 participants et partages d’écran',
    gradientCss: 'linear-gradient(135deg, #07101A 0%, #0E2938 50%, #07101A 100%)',
    fallbackColor: '#0A1C28',
    accentColor: '#06B6D4',
    defaultChroma: false,
    cameraSlot: { x: 0.05, y: 0.1, width: 0.62, height: 0.76, mask: 'rounded' },
    bannerTitle: 'Visioconférence en direct',
    bannerSubtitle: 'Intervenants & partage d’écran',
  },
  {
    id: 'vs-evening-show',
    name: 'Plateau Soir & Émeraude',
    category: 'Talk-show',
    description: 'Éclairage profond vert émeraude pour talk-shows nocturnes et interviews',
    gradientCss: 'linear-gradient(135deg, #05110D 0%, #0C2B22 50%, #050C0A 100%)',
    fallbackColor: '#071F18',
    accentColor: '#10B981',
    defaultChroma: false,
    cameraSlot: { x: 0.14, y: 0.12, width: 0.72, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Édition du soir',
    bannerSubtitle: 'JT STUDIO 2026',
  },
  {
    id: 'vs-sport-arena',
    name: 'Plateau Sport & Arène',
    category: 'Journal TV',
    description: 'Décor rouge dynamique et projecteurs pour matchs, analyses et scores en direct',
    gradientCss: 'linear-gradient(135deg, #160609 0%, #3F0C18 55%, #0D0914 100%)',
    fallbackColor: '#290810',
    accentColor: '#EF4444',
    defaultChroma: true,
    cameraSlot: { x: 0.24, y: 0.12, width: 0.52, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Analyse Sportive',
    bannerSubtitle: 'Direct · Scores & Débriefing',
  },
  {
    id: 'vs-weather-map',
    name: 'Studio Météo & Carte',
    category: 'Journal TV',
    description: 'Arrière-plan bleu ciel lumineux pour prévisions météo et présentations géographiques',
    gradientCss: 'linear-gradient(135deg, #061A2E 0%, #0D4B7A 55%, #052038 100%)',
    fallbackColor: '#0B3354',
    accentColor: '#38BDF8',
    defaultChroma: true,
    cameraSlot: { x: 0.05, y: 0.12, width: 0.36, height: 0.78, mask: 'none' },
    bannerTitle: 'Bulletin Météo',
    bannerSubtitle: 'Prévisions du jour & semaine',
  },
  {
    id: 'vs-prayer-night',
    name: 'Veillée de Prière',
    category: 'Église',
    description: 'Ambiance bleutée apaisante avec halo doux pour intercession et méditation',
    gradientCss: 'linear-gradient(160deg, #050816 0%, #101D42 50%, #070B19 100%)',
    fallbackColor: '#0B142E',
    accentColor: '#60A5FA',
    defaultChroma: false,
    cameraSlot: { x: 0.22, y: 0.14, width: 0.56, height: 0.68, mask: 'rounded' },
    bannerTitle: 'Temps de Prière',
    bannerSubtitle: 'Méditation & Intercession',
  },
  {
    id: 'vs-youth-studio',
    name: 'Plateau Jeunesse & Campus',
    category: 'Talk-show',
    description: 'Couleurs néon cyan et magenta pour émissions jeunesse, Q&R et lives dynamiques',
    gradientCss: 'linear-gradient(135deg, #100826 0%, #2E104A 50%, #082438 100%)',
    fallbackColor: '#1E0E38',
    accentColor: '#F43F5E',
    defaultChroma: false,
    cameraSlot: { x: 0.12, y: 0.12, width: 0.76, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Génération Live',
    bannerSubtitle: 'Émission Jeunesse & Partages',
  },
  {
    id: 'vs-economy-desk',
    name: 'Plateau Économie & Business',
    category: 'Journal TV',
    description: 'Studio sobre acier et émeraude pour actualité financière et entreprenariat',
    gradientCss: 'linear-gradient(135deg, #0B1117 0%, #162630 55%, #0B191C 100%)',
    fallbackColor: '#111D26',
    accentColor: '#14B8A6',
    defaultChroma: true,
    cameraSlot: { x: 0.28, y: 0.14, width: 0.44, height: 0.7, mask: 'none' },
    bannerTitle: 'Focus Économie',
    bannerSubtitle: 'Marchés · Entreprises · Projets',
  },
  {
    id: 'vs-roundtable',
    name: 'Table Ronde 4 Invités',
    category: 'Talk-show',
    description: 'Plateau structuré pour débats en multiplexe jusqu’à 4 ou 10 intervenants',
    gradientCss: 'linear-gradient(135deg, #0E1016 0%, #1F2636 55%, #0E1016 100%)',
    fallbackColor: '#171C28',
    accentColor: '#818CF8',
    defaultChroma: false,
    cameraSlot: { x: 0.08, y: 0.12, width: 0.4, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Table Ronde',
    bannerSubtitle: 'Échange en direct avec nos invités',
  },
  {
    id: 'vs-bible-teaching',
    name: 'Studio Étude Biblique',
    category: 'Église',
    description: 'Fond bibliothèque sobre et chaud idéal pour enseignements et école du dimanche',
    gradientCss: 'linear-gradient(135deg, #140E08 0%, #2B1D10 55%, #120D08 100%)',
    fallbackColor: '#1E150C',
    accentColor: '#FBBF24',
    defaultChroma: false,
    cameraSlot: { x: 0.05, y: 0.12, width: 0.4, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Étude Biblique',
    bannerSubtitle: 'Enseignement & versets en direct',
  },
  {
    id: 'vs-international-news',
    name: 'Studio International 24/7',
    category: 'Journal TV',
    description: 'Décor info continue type chaîne internationale avec accents blanc et bleu royal',
    gradientCss: 'linear-gradient(135deg, #040914 0%, #0A2558 55%, #040C1F 100%)',
    fallbackColor: '#071B40',
    accentColor: '#2563EB',
    defaultChroma: true,
    cameraSlot: { x: 0.28, y: 0.14, width: 0.44, height: 0.72, mask: 'none' },
    bannerTitle: 'CHAÎNE TV 24H/24',
    bannerSubtitle: 'Information continue en direct',
  },
  {
    id: 'vs-culture-art',
    name: 'Plateau Culture & Musique',
    category: 'Studio',
    description: 'Ambiance bordeaux et or veloutée pour concerts acoustiques, littérature et interviews',
    gradientCss: 'linear-gradient(135deg, #16070F 0%, #361224 55%, #14080E 100%)',
    fallbackColor: '#260C1A',
    accentColor: '#FB7185',
    defaultChroma: false,
    cameraSlot: { x: 0.14, y: 0.12, width: 0.72, height: 0.72, mask: 'rounded' },
    bannerTitle: 'Rencontre Culturelle',
    bannerSubtitle: 'Artistes & Témoignages',
  },
  {
    id: 'vs-vip-gala',
    name: 'Plateau Gala VIP & Or',
    category: 'Conférence',
    description: 'Décor noir obsidienne et dorures élégantes pour remises de prix et grandes soirées',
    gradientCss: 'linear-gradient(135deg, #08080A 0%, #241D0B 52%, #070709 100%)',
    fallbackColor: '#161209',
    accentColor: '#EAB308',
    defaultChroma: true,
    cameraSlot: { x: 0.26, y: 0.12, width: 0.48, height: 0.74, mask: 'rounded' },
    bannerTitle: 'Soirée de Gala',
    bannerSubtitle: 'Événement Spécial JT STUDIO 2026',
  },
  ...EXTRA_BACKGROUNDS.map((b, idx): VirtualSetPreset => ({
    id: b.id,
    name: b.name,
    category: b.category,
    description: b.desc,
    imageUrl: makeStudioBgSvg(b.c1, b.c2, b.c3, b.accent, b.motif, idx + 1),
    gradientCss: `linear-gradient(135deg, ${b.c1} 0%, ${b.c2} 52%, ${b.c3} 100%)`,
    fallbackColor: b.c2,
    accentColor: b.accent,
    defaultChroma: Boolean(b.chroma),
    cameraSlot: { x: 0.24, y: 0.12, width: 0.52, height: 0.72, mask: 'rounded' },
    bannerTitle: b.bannerTitle || b.name,
    bannerSubtitle: 'JT STUDIO 2026',
  })),
];

export const VIRTUAL_SETS: VirtualSetPreset[] = RAW_VIRTUAL_SETS.map((preset, idx): VirtualSetPreset => {
  if (preset.imageUrl) return preset;
  const motif: BgMotif =
    preset.category === 'Église'
      ? 'stained'
      : preset.category === 'Journal TV'
        ? 'grid'
        : preset.category === 'Conférence'
          ? 'arcs'
          : preset.category === 'Talk-show'
            ? 'bokeh'
            : 'beams';
  return {
    ...preset,
    imageUrl: makeStudioBgSvg(
      '#090C12',
      preset.fallbackColor,
      '#05070B',
      preset.accentColor,
      motif,
      idx + 100
    ),
  };
});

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
