/**
 * L'icône de Flopsy installé sur un téléphone (bun run jeu:icones) : le serveur orange de l'onglet du navigateur,
 * avec ses voyants, sur le papier du jeu, et une goutte d'eau (ce qu'il consomme).
 *
 * Sortie : interface/public/icones/ (icone.svg, icone-192.png, icone-512.png, apple-touch-icon.png).
 * Tout le dessin tient dans le cercle central (80 % de l'image) : Android peut la découper en rond ou en goutte
 * (icône « maskable »), iOS arrondit lui-même les coins. À relancer seulement si on change le dessin ; le résultat
 * est commité.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SORTIE = join(import.meta.dirname, '../../interface/public/icones');

const PAPIER = '#fbf7ec', ENCRE = '#2a2723', ORANGE = '#ff9f43', VERT = '#3f9a5c', EAU = '#3b8fc4';

const tiroirs = [0, 1, 2, 3].map((i) => {
  const y = 158 + i * 50;
  return `<rect x="196" y="${y}" width="120" height="30" rx="6" fill="${ENCRE}" opacity="0.88"/>
    <circle cx="214" cy="${y + 15}" r="6" fill="${i === 2 ? ORANGE : VERT}"/>
    <rect x="232" y="${y + 12}" width="66" height="6" rx="3" fill="${PAPIER}" opacity="0.35"/>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${PAPIER}"/>
  <g transform="translate(256 250) scale(1.28) translate(-256 -250)">
  <ellipse cx="256" cy="378" rx="118" ry="16" fill="${ENCRE}" opacity="0.14"/>
  <rect x="176" y="126" width="160" height="246" rx="18" fill="${ORANGE}" stroke="${ENCRE}" stroke-width="12"/>
  ${tiroirs}
  <path d="M352 268c13 17 23 29 23 41a23 23 0 0 1-46 0c0-12 10-24 23-41z" fill="${EAU}" stroke="${ENCRE}" stroke-width="8"/>
  </g>
</svg>
`;

mkdirSync(SORTIE, { recursive: true });
writeFileSync(join(SORTIE, 'icone.svg'), svg);
for (const [nom, taille] of [['icone-192.png', 192], ['icone-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
  await sharp(Buffer.from(svg)).resize(taille, taille).png({ compressionLevel: 9 }).toFile(join(SORTIE, nom));
  console.log(`icones/${nom} (${taille} px)`);
}
