/**
 * Les icônes du jeu (SVG en ligne, trait de la couleur du texte) : une par grandeur et par équivalence,
 * pour qu'un chiffre se reconnaisse d'un coup d'œil.
 */

const svg = (contenu: string) =>
  `<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenu}</svg>`;

export const ICONES = {
  goutte: svg('<path d="M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>'),
  piscine: svg('<path d="M3 17c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M3 20.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M8 14V5a2 2 0 0 1 4 0"/><path d="M16 14V5a2 2 0 0 0-4 0"/><path d="M8 8h8M8 11h8"/>'),
  pinte: svg('<path d="M6 4h10l-1 16H7z"/><path d="M16 8h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2.5"/><path d="M6.4 9h9.2"/>'),
  voiture: svg('<path d="M3 16v-3l2-5h10l3 5h2v3"/><path d="M3 16h17"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M6 13h11"/>'),
  voitureElectrique: svg('<path d="M3 16v-3l2-5h10l3 5h2v3"/><path d="M3 16h17"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M11 4l-2 3h3l-2 3"/>'),
  streaming: svg('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M10 9l4 2-4 2z"/><path d="M8 21h8"/>'),
  telephone: svg('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  avion: svg('<path d="M2.5 13.5l19-7-5 13-3.5-5.5z"/><path d="M13 14l8.5-7.5"/>'),
  eolienne: svg('<path d="M12 11v10"/><path d="M9 21h6"/><path d="M12 11l-1-8"/><path d="M12 11l7 3.5"/><path d="M12 11l-7 3.5"/><circle cx="12" cy="11" r="1"/>'),
  eclair: svg('<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/>'),
  nuage: svg('<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5z"/><path d="M9 14h1.5M13 14h2"/>'),
  metal: svg('<path d="M4 15l4-7h8l4 7-8 5z"/><path d="M8 8l4 12M16 8l-4 12M4 15h16"/>'),
  argent: svg('<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.4 0-2.6-.6-3-1.6"/><path d="M12 6.5v11"/>'),
  sourire: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>'),
  usine: svg('<path d="M3 21V10l5 3V10l5 3V5h4v16z"/><path d="M3 21h18"/>'),
  rack: svg('<rect x="6" y="2.5" width="12" height="19" rx="1.5"/><path d="M9 7h6M9 11h6M9 15h6"/>'),
  courrier: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>'),
  bulle: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
  document: svg('<path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4"/><path d="M9 11h6M9 14h6M9 17h4"/>'),
  code: svg('<path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>'),
  personne: svg('<circle cx="12" cy="7" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>'),
  classe: svg('<circle cx="7" cy="8" r="2.5"/><circle cx="17" cy="8" r="2.5"/><circle cx="12" cy="6.5" r="2.5"/><path d="M2.5 19a4.5 4.5 0 0 1 9 0M12.5 19a4.5 4.5 0 0 1 9 0M7.5 16.5a4.5 4.5 0 0 1 9 0"/>'),
  horloge: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  partager: svg('<path d="M12 15V3M8 7l4-4 4 4"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>'),
  vent: svg('<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/>'),
  entree: svg('<path d="M14 4h5v16h-5"/><path d="M4 12h10.5M10.5 8l4 4-4 4"/>'),
  sortie: svg('<path d="M10 4H5v16h5"/><path d="M20 12H9.5M13 8l-4 4 4 4"/>'),
  cible: svg('<circle cx="12" cy="12" r="6"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>'),
  ajouter: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
} as const;

export type NomIcone = keyof typeof ICONES;
