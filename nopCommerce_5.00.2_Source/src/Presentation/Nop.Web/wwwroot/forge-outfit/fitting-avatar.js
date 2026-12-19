import {
  Bone, BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton,
  SkinnedMesh, Uint16BufferAttribute,
} from './vendor/three-fit.js';

export const rigName = 'forge-ski-a1';
const joints = [
  ['pelvis', null, 0, .94, 0],
  ['spine', 'pelvis', 0, 1.15, 0],
  ['chest', 'spine', 0, 1.42, 0],
  ['neck', 'chest', 0, 1.55, 0],
  ['head', 'neck', 0, 1.69, 0],
];
for (const [side, sign] of [['L', 1], ['R', -1]]) {
  joints.push(
    [`shoulder.${side}`, 'chest', sign * .17, 1.435, 0],
    [`elbow.${side}`, `shoulder.${side}`, sign * .248, 1.195, 0],
    [`wrist.${side}`, `elbow.${side}`, sign * .278, .988, .018],
    [`hip.${side}`, 'pelvis', sign * .091, .924, 0],
    [`knee.${side}`, `hip.${side}`, sign * .105, .528, .015],
    [`ankle.${side}`, `knee.${side}`, sign * .116, .112, .002],
  );
}

// Elliptical surface sections in meters. Width and depth are radii.
function loft(sections) {
  const radial = 36;
  const positions = [], indices = [];
  for (const [y, rx, rz, x = 0, z = 0] of sections) {
    for (let j = 0; j < radial; j++) {
      const angle = j * Math.PI * 2 / radial;
      positions.push(x + Math.sin(angle) * rx, y, z + Math.cos(angle) * rz);
    }
  }
  for (let ring = 1; ring < sections.length; ring++) {
    for (let j = 0; j < radial; j++) {
      const a = (ring - 1) * radial + j;
      const b = (ring - 1) * radial + (j + 1) % radial;
      indices.push(a, b, a + radial, b, b + radial, a + radial);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildAvatar() {
  const group = new Group(), bones = new Map(), regions = new Map();
  const coordinates = new Map(joints.map(([name, , x, y, z]) => [name, [x, y, z]]));
  for (const [name, parent, x, y, z] of joints) {
    const bone = new Bone();
    bone.name = name;
    const [px, py, pz] = coordinates.get(parent) || [0, 0, 0];
    bone.position.set(x - px, y - py, z - pz);
    (bones.get(parent) || group).add(bone);
    bones.set(name, bone);
  }
  group.updateMatrixWorld(true);
  const bodysuit = new MeshStandardMaterial({ color: 0x354956, roughness: .75, metalness: .06 });
  const headMaterial = new MeshStandardMaterial({ color: 0x71858a, roughness: .61, metalness: .1 });
  const skeleton = new Skeleton([...bones.values()]);
  const indices = new Map(skeleton.bones.map((bone, index) => [bone.name, index]));

  function part(region, profile, chain, material = bodysuit) {
    const geometry = loft(profile);
    const weights = [], order = [];
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i);
      const next = chain.findIndex(name => coordinates.get(name)[1] >= y);
      const upper = chain[next < 0 ? chain.length - 1 : next];
      const lower = next > 0 ? chain[next - 1] : upper;
      const y0 = coordinates.get(lower)[1], y1 = coordinates.get(upper)[1];
      const mix = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
      order.push(indices.get(lower), indices.get(upper), 0, 0);
      weights.push(1 - mix, mix, 0, 0);
    }
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(order, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bind(skeleton);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    if (!regions.has(region)) regions.set(region, []);
    regions.get(region).push(mesh);
  }

  part('torso', [
    [.855,0,0], [.89,.109,.066], [.95,.153,.099], [1.01,.157,.103],
    [1.10,.144,.093], [1.19,.134,.09], [1.28,.155,.103], [1.35,.173,.104],
    [1.416,.191,.093], [1.458,.17,.076], [1.485,.125,.065], [1.516,.056,.049], [1.528,0,0],
  ], ['pelvis','spine','chest','neck']);
  part('head', [
    [1.48,0,0], [1.50,.047,.044], [1.558,.043,.041],
    [1.577,.044,.052,0,.012], [1.597,.066,.066,0,.011], [1.63,.074,.081,0,.007],
    [1.67,.081,.092,0,.001], [1.711,.083,.088,0,-.005], [1.753,.073,.076,0,-.006],
    [1.785,.049,.05,0,-.009], [1.798,0,0,0,-.009],
  ], ['neck','head'], headMaterial);

  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    const profile = values => values.map(([y, rx, rz, center, z]) => [y, rx, rz, center * sign, z]);
    part('arms', profile([
      [.973,0,0,.278], [.988,.031,.026,.278,.018], [1.06,.036,.033,.269,.014],
      [1.128,.044,.04,.258,.006], [1.193,.043,.041,.249], [1.249,.048,.043,.23],
      [1.33,.056,.055,.207], [1.40,.055,.054,.178], [1.447,.045,.045,.153], [1.47,0,0,.13],
    ]), [`wrist.${side}`, `elbow.${side}`, `shoulder.${side}`]);
    part('hands', profile([
      [.873,0,0,.295,.032], [.887,.018,.025,.292,.03], [.917,.022,.035,.286,.027],
      [.947,.025,.033,.281,.021], [.976,.031,.027,.277,.018], [1.006,0,0,.275,.016],
    ]), [`wrist.${side}`], headMaterial);
    part('legs', profile([
      [.093,0,0,.116], [.108,.037,.035,.116], [.183,.041,.04,.116], [.26,.051,.048,.116],
      [.34,.061,.056,.113], [.413,.056,.052,.109,.003], [.498,.053,.057,.105,.012],
      [.55,.058,.061,.104,.015], [.64,.071,.074,.099,.010], [.74,.081,.083,.094],
      [.836,.085,.088,.092], [.904,.077,.087,.087], [.955,.055,.065,.079], [.981,0,0,.073],
    ]), [`ankle.${side}`, `knee.${side}`, `hip.${side}`]);
    part('feet', profile([
      [.016,0,0,.124,.085], [.024,.05,.115,.124,.087], [.044,.051,.121,.124,.081],
      [.067,.046,.112,.123,.07], [.092,.037,.073,.117,.04], [.133,.033,.041,.115,.004], [.151,0,0,.115],
    ]), [`ankle.${side}`]);
  }
  return { group, bones, regions };
}
