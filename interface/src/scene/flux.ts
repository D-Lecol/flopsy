/**
 * Les câbles et les tuyaux qui relient tout : l'électricité (orange), les données (violet), l'eau froide (bleu) et
 * l'eau chaude (rouge), dehors comme dans la salle. Tous dans une seule géométrie : un seul dessin.
 */
import * as THREE from 'three';
import { FLUX, type Flux } from './matieres.js';

export class Tuyauterie {
  private readonly position: number[] = [];
  private readonly flux: number[] = [];
  private readonly tour: number[] = [];
  private readonly index: number[] = [];

  /** Un tube qui suit des points, avec des coudes de rayon `coude`. */
  tube(genre: Flux, points: (readonly number[])[], rayon: number, { coude = 0.25, cotes = 7, depart = 0 } = {}) {
    const v = points.map((p) => new THREE.Vector3(p[0], p[1], p[2])).filter((p, i, t) => !i || p.distanceTo(t[i - 1]!) > 1e-4);
    const suite: THREE.Vector3[] = [v[0]!];
    for (let i = 1; i < v.length - 1; i++) {
      const c = v[i]!, a = v[i - 1]!, b = v[i + 1]!, r = Math.min(coude, c.distanceTo(a) / 2, c.distanceTo(b) / 2);
      const p = c.clone().add(a.clone().sub(c).setLength(r)), q = c.clone().add(b.clone().sub(c).setLength(r));
      const plat = p.clone().sub(c).normalize().dot(q.clone().sub(c).normalize()) < -0.985;
      const courbe = new THREE.QuadraticBezierCurve3(p, c, q);
      suite.push(...(plat ? [c] : courbe.getPoints(4)));
    }
    suite.push(v[v.length - 1]!);
    this.suivre(genre, suite, rayon, cotes, depart);
  }

  /** Un câble tendu entre des appuis : il pend un peu entre chacun. */
  cable(genre: Flux, appuis: (readonly number[])[], rayon: number, fleche: number) {
    const suite: THREE.Vector3[] = [];
    for (let i = 1; i < appuis.length; i++) {
      const a = new THREE.Vector3(...(appuis[i - 1] as [number, number, number])), b = new THREE.Vector3(...(appuis[i] as [number, number, number])), n = 10;
      for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, p = a.clone().lerp(b, t); p.y -= fleche * 4 * t * (1 - t); suite.push(p); }
    }
    this.suivre(genre, suite, rayon, 5, 0);
  }

  private suivre(genre: Flux, suite: THREE.Vector3[], rayon: number, cotes: number, depart: number) {
    const g = FLUX.indexOf(genre), debut = this.position.length / 3, n = suite.length;
    let s = depart;
    const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), ref = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (i) s += suite[i]!.distanceTo(suite[i - 1]!);
      t.subVectors(suite[Math.min(n - 1, i + 1)]!, suite[Math.max(0, i - 1)]!).normalize();
      // Un repère autour du tube, choisi pour ne jamais être dans l'axe.
      ref.set(0, 1, 0); if (Math.abs(t.y) > 0.75) ref.set(Math.SQRT1_2, 0, -Math.SQRT1_2);
      a.crossVectors(ref, t).normalize(); b.crossVectors(t, a);
      // Dans un coude, l'angle est repris du point d'avant : le tube ne se tord pas.
      for (let k = 0; k <= cotes; k++) {
        const w = (k / cotes) * Math.PI * 2, c = Math.cos(w), d = Math.sin(w);
        p.set(a.x * c + b.x * d, a.y * c + b.y * d, a.z * c + b.z * d);
        this.position.push(suite[i]!.x + p.x * rayon, suite[i]!.y + p.y * rayon, suite[i]!.z + p.z * rayon);
        this.flux.push(s, g, 0.62 + 0.3 * p.y + 0.16 * p.z - 0.06 * p.x);
        this.tour.push(0, k / cotes);
        if (i && k) { const m = debut + i * (cotes + 1) + k, h = m - cotes - 1; this.index.push(h - 1, h, m - 1, m - 1, h, m); }
      }
    }
  }

  /** Une boule au bout d'un tube : une prise, un compteur. `depart` : la distance déjà parcourue. */
  boule(genre: Flux, [x, y, z]: readonly [number, number, number], rayon: number, depart: number) {
    const g = new THREE.IcosahedronGeometry(rayon, 1), p = g.attributes.position!, f = FLUX.indexOf(genre), debut = this.position.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.position.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i));
      this.flux.push(depart, f, 0.7 + (0.35 * p.getY(i)) / rayon + (0.15 * p.getZ(i)) / rayon); this.tour.push(0, 0);
      this.index.push(debut + i);
    }
  }

  finir(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('aFlux', new THREE.Float32BufferAttribute(this.flux, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.tour, 2));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}
