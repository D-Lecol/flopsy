/** Mise en forme des nombres à la française (virgule décimale, espace pour les milliers). */

export const nombre = (v: number, chiffres = 3): string => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toLocaleString('fr-FR', { maximumSignificantDigits: chiffres })} milliards`;
  if (a >= 1e6) return `${(v / 1e6).toLocaleString('fr-FR', { maximumSignificantDigits: chiffres })} millions`;
  if (a >= 0.001) return v.toLocaleString('fr-FR', { maximumSignificantDigits: chiffres });
  return v.toExponential(1).replace('.', ',');
};

export const entier = (v: number) => Math.round(v).toLocaleString('fr-FR');

export const dollars = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 100 ? 2 : 0 })} $`;

export const pourcent = (v: number) => `${Math.round(v * 100)} %`;

export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const lien = (url: string, texte: string) =>
  /^https?:\/\//.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(texte)}</a>` : esc(texte);

export const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
