import * as THREE from 'three';
import { GROUND_Y, building, buildTower, facade, minaret, scatterTrees } from './city';
import { buildWord } from './letters';
import { Mesher } from './mesher';
import { PALETTE, rng, world } from './shared';
import { createWater } from './water';

/** The closing scene lies straight below the gallery, under the cloud sea. Origin is the final camera's spot on the water. */
export const LAGOON = { y: -64, z: -184 };

type P = [number, number];
const SHORE: P[] = [[-66, -34], [-54, -92], [-24, -146], [150, -172], [250, -176]];

function paperBoat() {
  const tris: number[][][] = [];
  const bow = [-1.5, 0.72, 0], stern = [1.5, 0.72, 0], peak = [0, 1.05, 0];
  for (const s of [1, -1]) {
    const a = [-0.85, 0, 0.12 * s], b = [0.85, 0, 0.12 * s], rim = [0, 0.5, 0.56 * s];
    tris.push([bow, a, rim], [a, b, rim], [b, stern, rim], [[-0.62, 0.42, 0.3 * s], [0.62, 0.42, 0.3 * s], peak]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, world(new THREE.MeshLambertMaterial({ color: '#fff1de', side: THREE.DoubleSide }), { colour: 'extraGlow+=diffuseColor.rgb*.16;' }, 'boat'));
}

export function createLagoon(resolution: number, portrait: boolean) {
  const group = new THREE.Group(), town = new THREE.Group(), R = rng(58), m = new Mesher();
  group.position.set(0, LAGOON.y, LAGOON.z);

  // Town along the curve of the shore: trees, a waterfront row, a taller row behind.
  const trees: [number, number, number][] = [];
  for (let i = 0; i < SHORE.length - 1; i++) {
    const [ax, az] = SHORE[i], [bx, bz] = SHORE[i + 1], len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len, rot = Math.atan2(-dz, dx);
    // Inland is to the left of the direction of travel.
    const at = (s: number, inland: number): P => [ax + dx * s + dz * inland, az + dz * s - dx * inland];
    for (let s = 6; s < len; s += 13 + R() * 3) {
      const [x, z] = at(s, 14), [x2, z2] = at(s + 5, 33 + R() * 5);
      building(m, R, x, z, 11 + R() * 3, 12, 11 + R() * 8, rot);
      building(m, R, x2, z2, 13 + R() * 5, 13, 18 + R() * 12, rot);
      if (R() < 0.22) { const [mx, mz] = at(s + 7, 24); minaret(m, R, mx, mz, 26 + R() * 8, 1.9); }
    }
    for (let s = 2; s < len; s += 6 + R() * 5) trees.push([...at(s, 3.6), 0.75 + R() * 0.4]);
  }
  const night = facade(true);
  town.add(new THREE.Mesh(m.build(), night), scatterTrees(R, trees, true));

  const land = new THREE.Shape([...SHORE, [320, -340], [-300, -340], [-300, -34]].map(([x, z]) => new THREE.Vector2(x, -z)));
  const quay = new Mesher();
  quay.geometry(new THREE.ExtrudeGeometry(land, { depth: 4, bevelEnabled: false }), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, GROUND_Y - 4, 0), new THREE.Color('#eeb0b4'));
  town.add(new THREE.Mesh(quay.build(), night));

  const tall = new Mesher();
  buildTower(tall, 0, 0);
  const tower = new THREE.Mesh(tall.build(), night);
  tower.scale.setScalar(0.37);
  tower.position.set(portrait ? -46 : -66, GROUND_Y * 0.6, -146);
  town.add(tower);
  // On a tall screen, slide the town over so the tower still makes the frame.
  if (portrait) town.position.x = 30;
  group.add(town);

  const cream = world(new THREE.MeshLambertMaterial({ color: PALETTE.cream }), {
    colour: `float hy=smoothstep(0.,12.,vWPos.y-(${LAGOON.y.toFixed(1)})); diffuseColor.rgb*=mix(vec3(1.,.62,.62),vec3(1.),hy); extraGlow+=diffuseColor.rgb*vec3(.36,.27,.3);`,
  }, 'hello');
  const letters = buildWord('HELLO', portrait ? 16 : 21, 4.4, 0.08).letters.map((letter) => {
    const mesh = new THREE.Mesh(letter.geometry, cream);
    mesh.position.set(letter.x + (portrait ? 0 : 23), 0, -76);
    group.add(mesh);
    return mesh;
  });

  const boat = paperBoat();
  boat.position.set(portrait ? -5 : -16.5, 0, portrait ? -42 : -46);
  group.add(boat);

  const water = createWater(resolution, 700, 260, 0.32);
  water.position.set(0, 0, -100);
  group.add(water);

  return { group, letters, boat, water };
}
