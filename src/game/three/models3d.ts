import * as THREE from 'three';
import type { CraftId, EnemyType, NeonCraftSkinDef, Pickup, ArenaBarrelType } from '../types';
import { getCraftDef } from '../crafts';

export interface CraftMeshHandle {
  root: THREE.Group;
  shipPivot: THREE.Group;
  thrusters: THREE.Mesh[];
  muzzleFlash: THREE.Mesh;
  haloMesh: THREE.Mesh | null;
  shieldDome: THREE.Mesh;
  neonRing: THREE.Mesh | null;
  overdriveRing: THREE.Mesh;
  overchargeRing: THREE.Mesh;
  cryoRing: THREE.Mesh;
  turretMesh: THREE.Mesh;
  contactShadow: THREE.Mesh;
  hullMaterials: THREE.MeshStandardMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  baseRadius: number;
}

export interface EnemyMeshHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  contactShadow: THREE.Mesh;
  shieldMesh: THREE.Mesh | null;
  barrierDome: THREE.Mesh | null;
  barrierWire: THREE.Mesh | null;
  orbiters: THREE.Object3D[];
  haloRing: THREE.Mesh | null;
  telegraphRing: THREE.Mesh;
  laserLine: THREE.Mesh | null;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: number[];
  baseRadius: number;
  hoverHeight: number;
  type: EnemyType;
}

const _sharedShadowGeo = new THREE.CircleGeometry(1, 24);
_sharedShadowGeo.rotateX(-Math.PI / 2);

const _sharedTelegraphGeo = new THREE.RingGeometry(0.84, 1.0, 32);
_sharedTelegraphGeo.rotateX(-Math.PI / 2);

function makeHullShape(points: Array<[number, number]>): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    steps: 1,
  });
  // Rotate so shape X stays +X (nose forward), shape Y maps to Z (wingspan), depth maps to +Y (thickness)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.12, 0);
  geo.computeVertexNormals();
  return geo;
}

function getCraftSilhouettePoints(craftId: CraftId): Array<[number, number]> {
  switch (craftId) {
    case 'phantom_shadow':
    case 'eclipse_phantom':
      return [
        [1.45, 0],
        [0.18, -1.18],
        [-0.78, -0.45],
        [-0.32, 0],
        [-0.78, 0.45],
        [0.18, 1.18],
      ];
    case 'titan_dread':
    case 'colossus_bastion':
      return [
        [1.22, -0.52],
        [1.22, 0.52],
        [0.45, 1.12],
        [-0.86, 1.02],
        [-0.68, 0],
        [-0.86, -1.02],
        [0.45, -1.12],
      ];
    case 'solar_phoenix':
    case 'nebula_harbinger':
    case 'seraph_nova':
      return [
        [1.48, 0],
        [0.42, -0.48],
        [-0.08, -1.28],
        [-0.82, -1.02],
        [-0.42, -0.34],
        [-0.76, 0],
        [-0.42, 0.34],
        [-0.82, 1.02],
        [-0.08, 1.28],
        [0.42, 0.48],
      ];
    case 'astral_valkyrie':
    case 'zenith_emperor':
    case 'kronos_sovereign':
      return [
        [1.58, 0],
        [0.48, -0.42],
        [0.08, -1.3],
        [-0.74, -1.08],
        [-0.5, -0.34],
        [-0.88, 0],
        [-0.5, 0.34],
        [-0.74, 1.08],
        [0.08, 1.3],
        [0.48, 0.42],
      ];
    case 'tempest_raptor':
    case 'mirage_viper':
      return [
        [1.52, 0],
        [0.36, -0.38],
        [0.72, -1.02],
        [-0.72, -0.92],
        [-0.42, -0.26],
        [-0.68, 0],
        [-0.42, 0.26],
        [-0.72, 0.92],
        [0.72, 1.02],
        [0.36, 0.38],
      ];
    default:
      // vanguard_alpha, cyber_falcon, aegis_celestial, frost_valkyrie
      return [
        [1.36, 0],
        [0.2, -0.44],
        [-0.85, -1.02],
        [-0.38, 0],
        [-0.85, 1.02],
        [0.2, 0.44],
      ];
  }
}

export function buildCraftMesh3D(
  craftId: CraftId,
  neonSkin: NeonCraftSkinDef | null,
  shadowTex: THREE.Texture,
  shieldTex: THREE.Texture,
  castShadow: boolean
): CraftMeshHandle {
  const craft = getCraftDef(craftId);
  const root = new THREE.Group();
  const shipPivot = new THREE.Group();
  shipPivot.position.y = 1.25;
  root.add(shipPivot);

  const hullColor = new THREE.Color(neonSkin ? neonSkin.hullFill : craft.hullColor || '#0d1a2e');
  const primaryColor = new THREE.Color(neonSkin ? neonSkin.primaryNeon : craft.primaryColor || '#00f3ff');
  const accentColor = new THREE.Color(neonSkin ? neonSkin.secondaryNeon : craft.accentColor || '#38bdf8');
  const thrusterColor = new THREE.Color(neonSkin ? neonSkin.thrusterNeon : craft.engineColor || '#ff7700');

  // Varied PBR roughness: dark matte composite hull (0.72) vs anodized neon trim (0.22) vs glossy canopy (0.08)
  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColor,
    roughness: 0.72,
    metalness: 0.35,
    emissive: primaryColor,
    emissiveIntensity: neonSkin ? 0.14 : 0.02,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.22,
    metalness: 0.85,
    emissive: primaryColor,
    emissiveIntensity: neonSkin ? 1.25 : 0.75,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: primaryColor,
    emissiveIntensity: 0.55,
  });

  const thrusterMat = new THREE.MeshBasicMaterial({
    color: thrusterColor,
    transparent: true,
    opacity: 0.92,
  });

  // 1. Primary sculpted fuselage
  const hullGeo = makeHullShape(getCraftSilhouettePoints(craftId));
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = castShadow;
  hullMesh.receiveShadow = true;
  shipPivot.add(hullMesh);

  // 2. Central armored dorsal spine & cockpit canopy
  const spineMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 0.42), trimMat);
  spineMesh.position.set(0.08, 0.16, 0);
  spineMesh.castShadow = castShadow;
  shipPivot.add(spineMesh);

  const canopyGeo = new THREE.SphereGeometry(0.32, 16, 12);
  canopyGeo.scale(1.65, 0.72, 0.85);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0.26, 0.3, 0);
  shipPivot.add(canopyMesh);

  // 3. Forward Weapon Turret Barrel + Additive Muzzle Flash Core
  const turretMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.22,
    metalness: 0.92,
    emissive: primaryColor,
    emissiveIntensity: 0.95,
  });
  const turretGeo = new THREE.CylinderGeometry(0.08, 0.105, 0.78, 10);
  turretGeo.rotateZ(-Math.PI / 2);
  const turretMesh = new THREE.Mesh(turretGeo, turretMat);
  turretMesh.position.set(1.06, 0.08, 0);
  shipPivot.add(turretMesh);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  muzzleFlash.scale.set(1.8, 0.85, 0.85);
  muzzleFlash.position.set(1.52, 0.08, 0);
  muzzleFlash.visible = false;
  shipPivot.add(muzzleFlash);

  // 4. Dual Wing-Mounted Engine Nacelles, Nozzle Rings, Forward Intake Cowls & Wingtip Strobe Emitters
  const nacelleGeo = new THREE.CylinderGeometry(0.145, 0.175, 1.08, 12);
  nacelleGeo.rotateZ(Math.PI / 2);
  const nozzleGeo = new THREE.TorusGeometry(0.15, 0.035, 8, 14);
  nozzleGeo.rotateY(Math.PI / 2);
  const finGeo = new THREE.BoxGeometry(0.68, 0.3, 0.075);
  const intakeGeo = new THREE.BoxGeometry(0.42, 0.14, 0.22);
  const strobeGeo = new THREE.OctahedronGeometry(0.09, 0);

  const strobeMat = new THREE.MeshBasicMaterial({
    color: primaryColor,
    toneMapped: false,
  });

  const thrusters: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.16, 0.85, 10);
  flameGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(nacelleGeo, hullMat);
    nacelle.position.set(-0.34, 0.05, side * 0.62);
    nacelle.castShadow = castShadow;
    shipPivot.add(nacelle);

    const nozzle = new THREE.Mesh(nozzleGeo, trimMat);
    nozzle.position.set(-0.88, 0.05, side * 0.62);
    shipPivot.add(nozzle);

    const intake = new THREE.Mesh(intakeGeo, trimMat);
    intake.position.set(0.32, 0.06, side * 0.46);
    shipPivot.add(intake);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.11), trimMat);
    stripe.position.set(-0.1, 0.17, side * 0.62);
    shipPivot.add(stripe);

    const fin = new THREE.Mesh(finGeo, trimMat);
    fin.position.set(-0.42, 0.25, side * 0.78);
    fin.rotation.x = side * -0.35;
    shipPivot.add(fin);

    const wingStrobe = new THREE.Mesh(strobeGeo, strobeMat);
    wingStrobe.position.set(-0.56, 0.08, side * 1.04);
    shipPivot.add(wingStrobe);

    const flame = new THREE.Mesh(flameGeo, thrusterMat);
    flame.position.set(-1.18, 0.05, side * 0.62);
    shipPivot.add(flame);
    thrusters.push(flame);
  }

  // Central afterburner cone
  const centerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.0, 10).rotateZ(Math.PI / 2), thrusterMat);
  centerFlame.position.set(-1.02, 0.06, 0);
  shipPivot.add(centerFlame);
  thrusters.push(centerFlame);

  // 5. Flagship Halo Ring (celestial/sovereign ships)
  let haloMesh: THREE.Mesh | null = null;
  if (
    craftId === 'aegis_celestial' ||
    craftId === 'kronos_sovereign' ||
    craftId === 'zenith_emperor' ||
    craftId === 'seraph_nova' ||
    craftId === 'nebula_harbinger'
  ) {
    haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.045, 8, 32),
      trimMat
    );
    haloMesh.rotation.x = Math.PI / 2;
    haloMesh.position.y = 0.25;
    shipPivot.add(haloMesh);
  }

  // 6. Translucent Hex Energy Shield Sphere Dome
  const shieldDomeMat = new THREE.MeshBasicMaterial({
    color: neonSkin ? neonSkin.shieldNeon : 0x00f3ff,
    map: shieldTex,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 18), shieldDomeMat);
  shieldDome.renderOrder = 4;
  shipPivot.add(shieldDome);

  // 7. Neon Skin Rotating Ring + Status Auras (Grounded / World Ring)
  let neonRing: THREE.Mesh | null = null;
  if (neonSkin) {
    neonRing = new THREE.Mesh(
      new THREE.RingGeometry(1.62, 1.78, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: neonSkin.secondaryNeon,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    neonRing.position.y = 0.08;
    root.add(neonRing);
  }

  const overdriveRing = new THREE.Mesh(
    new THREE.RingGeometry(1.78, 1.96, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  overdriveRing.position.y = 0.09;
  overdriveRing.visible = false;
  root.add(overdriveRing);

  const overchargeRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 1.7, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  overchargeRing.position.y = 0.1;
  overchargeRing.visible = false;
  root.add(overchargeRing);

  const cryoRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.0, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  cryoRing.position.y = 0.05;
  cryoRing.visible = false;
  root.add(cryoRing);

  // 8. Grounded Radial Contact Shadow Disc (prevents floating visual)
  const contactShadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  contactShadow.scale.setScalar(1.9);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  return {
    root,
    shipPivot,
    thrusters,
    muzzleFlash,
    haloMesh,
    shieldDome,
    neonRing,
    overdriveRing,
    overchargeRing,
    cryoRing,
    turretMesh,
    contactShadow,
    hullMaterials: [hullMat],
    accentMaterials: [trimMat, turretMat],
    baseRadius: 0.72,
  };
}

export function buildEnemyMesh3D(
  type: EnemyType,
  colorHex: string,
  radiusPx: number,
  shadowTex: THREE.Texture,
  shieldTex: THREE.Texture,
  castShadow: boolean
): EnemyMeshHandle {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const r = Math.max(0.48, radiusPx * 0.04);
  const isBoss = type === 'goliath' || type === 'behemoth';
  const hoverHeight = isBoss ? 1.55 : type === 'storm_drone' || type === 'phantom' ? 1.35 : 0.95;
  bodyPivot.position.y = hoverHeight;
  root.add(bodyPivot);

  const baseColor = new THREE.Color(colorHex || '#ff2a55');
  const hitFlashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissives: number[] = [];

  const registerMat = (mat: THREE.MeshStandardMaterial) => {
    hitFlashMaterials.push(mat);
    baseEmissives.push(mat.emissiveIntensity);
    return mat;
  };

  let shieldMesh: THREE.Mesh | null = null;
  let barrierDome: THREE.Mesh | null = null;
  let barrierWire: THREE.Mesh | null = null;
  let haloRing: THREE.Mesh | null = null;
  let laserLine: THREE.Mesh | null = null;
  const orbiters: THREE.Object3D[] = [];

  const darkArmor = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x161926,
      roughness: 0.72,
      metalness: 0.45,
      emissive: baseColor,
      emissiveIntensity: 0.14,
    })
  );
  const brightPlate = registerMat(
    new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.28,
      metalness: 0.78,
      emissive: baseColor,
      emissiveIntensity: 0.65,
    })
  );
  const coreGlow = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.15,
      metalness: 0.2,
      emissive: baseColor,
      emissiveIntensity: 1.4,
    })
  );

  if (type === 'swarmer') {
    // Razor 6-part cyber drone with twin wing blades + glowing thruster tail
    const bladeGeo = makeHullShape([
      [1.38, 0],
      [-0.85, -0.94],
      [-0.35, 0],
      [-0.85, 0.94],
    ]);
    bladeGeo.scale(r, r, r);
    const hull = new THREE.Mesh(bladeGeo, brightPlate);
    hull.castShadow = castShadow;
    bodyPivot.add(hull);

    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(r * 1.15, r * 0.36, r * 0.32), darkArmor);
    dorsal.position.set(0, r * 0.24, 0);
    bodyPivot.add(dorsal);

    const tailFlame = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.65, 8).rotateZ(Math.PI / 2), coreGlow);
    tailFlame.position.set(-r * 0.85, r * 0.08, 0);
    bodyPivot.add(tailFlame);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 10, 8), coreGlow);
    eye.position.set(r * 0.48, r * 0.24, 0);
    bodyPivot.add(eye);
  } else if (type === 'sniper') {
    // Elongated twin-rail sniper assassin
    const railHull = makeHullShape([
      [1.55, 0],
      [0, -0.75],
      [-1.15, 0],
      [0, 0.75],
    ]);
    railHull.scale(r, r, r);
    const hull = new THREE.Mesh(railHull, darkArmor);
    hull.castShadow = castShadow;
    bodyPivot.add(hull);

    for (const s of [-1, 1]) {
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, r * 0.18, r * 0.18), brightPlate);
      barrel.position.set(r * 0.45, r * 0.15, s * r * 0.28);
      bodyPivot.add(barrel);
    }

    const lens = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.28, 0), coreGlow);
    lens.position.set(r * 0.85, r * 0.22, 0);
    bodyPivot.add(lens);

    // Real 3D aiming laser sightline forward along +X
    const laserGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
    laserGeo.rotateZ(Math.PI / 2);
    laserGeo.translate(0.5, 0, 0);
    laserLine = new THREE.Mesh(
      laserGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff0055,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    laserLine.visible = false;
    bodyPivot.add(laserLine);
  } else if (type === 'tank') {
    // Heavy octagonal siege tank + front energy shield arc
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.05, r * 0.68, 8), darkArmor);
    turretBase.castShadow = castShadow;
    bodyPivot.add(turretBase);

    const armorRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.12, 8, 8), brightPlate);
    armorRim.rotation.x = Math.PI / 2;
    armorRim.position.y = r * 0.2;
    bodyPivot.add(armorRim);

    const reactor = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 12, 10), coreGlow);
    reactor.position.y = r * 0.42;
    bodyPivot.add(reactor);

    // Front energy arc shield spanning forward +/- 75 deg around +X
    const arcGeo = new THREE.CylinderGeometry(
      r * 1.32,
      r * 1.32,
      r * 0.95,
      16,
      1,
      true,
      Math.PI / 2 - Math.PI * 0.42,
      Math.PI * 0.84
    );
    shieldMesh = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00f3ff,
        map: shieldTex,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    bodyPivot.add(shieldMesh);
  } else if (type === 'shield_breaker') {
    // Sapphire twin-prong breaker + 360 geodesic dome
    const sbHull = makeHullShape([
      [1.2, -0.45],
      [0.25, -0.95],
      [-0.85, -0.65],
      [-0.55, 0],
      [-0.85, 0.65],
      [0.25, 0.95],
      [1.2, 0.45],
      [0.55, 0],
    ]);
    sbHull.scale(r, r * 1.15, r);
    const hull = new THREE.Mesh(sbHull, darkArmor);
    hull.castShadow = castShadow;
    bodyPivot.add(hull);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.38, 1), coreGlow);
    core.position.y = r * 0.25;
    bodyPivot.add(core);

    barrierDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * 1.38, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    barrierWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * 1.4, 1),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      })
    );
    bodyPivot.add(barrierDome);
    bodyPivot.add(barrierWire);
  } else if (type === 'phantom') {
    // Ethereal stealth wraith
    const phantomMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b0764,
        roughness: 0.35,
        metalness: 0.65,
        emissive: 0xb026ff,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.9,
      })
    );
    const pGeo = makeHullShape([
      [1.55, 0],
      [-0.38, -1.25],
      [-0.85, -0.4],
      [-0.3, 0],
      [-0.85, 0.4],
      [-0.38, 1.25],
    ]);
    pGeo.scale(r, r, r);
    const hull = new THREE.Mesh(pGeo, phantomMat);
    hull.castShadow = castShadow;
    bodyPivot.add(hull);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 10, 8), coreGlow);
    eye.position.set(r * 0.45, r * 0.2, 0);
    bodyPivot.add(eye);
  } else if (type === 'storm_drone') {
    // Hex electro chassis with 3 orbiting Tesla pylons
    const corePoly = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.85, r * 0.55, 6), darkArmor);
    corePoly.castShadow = castShadow;
    bodyPivot.add(corePoly);

    const centerOrb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.42, 12, 10), coreGlow);
    centerOrb.position.y = r * 0.3;
    bodyPivot.add(centerOrb);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const orbiter = new THREE.Group();
      const coil = new THREE.Mesh(new THREE.ConeGeometry(r * 0.18, r * 0.52, 6), brightPlate);
      coil.position.set(Math.cos(a) * r * 1.1, r * 0.15, Math.sin(a) * r * 1.1);
      orbiter.add(coil);
      bodyPivot.add(orbiter);
      orbiters.push(orbiter);
    }
  } else {
    // BOSSES: Goliath / Behemoth 11-part Capital Dreadnought Titan
    const bossHull = makeHullShape([
      [1.35, -0.58],
      [1.35, 0.58],
      [0.52, 1.25],
      [-0.95, 1.15],
      [-0.72, 0],
      [-0.95, -1.15],
      [0.52, -1.25],
    ]);
    bossHull.scale(r, r * 1.1, r);
    const hull = new THREE.Mesh(bossHull, darkArmor);
    hull.castShadow = castShadow;
    bodyPivot.add(hull);

    // Bridge command tower
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.72, r * 0.75, 8), brightPlate);
    bridge.position.set(-r * 0.15, r * 0.55, 0);
    bridge.castShadow = castShadow;
    bodyPivot.add(bridge);

    // Twin heavy sponson cannons + armored shoulder pauldrons + rear vents
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, r * 0.58, r * 0.48), darkArmor);
      pauldron.position.set(-r * 0.25, r * 0.38, s * r * 0.82);
      pauldron.castShadow = castShadow;
      bodyPivot.add(pauldron);

      const sponson = new THREE.Mesh(new THREE.BoxGeometry(r * 1.45, r * 0.34, r * 0.3), brightPlate);
      sponson.position.set(r * 0.38, r * 0.32, s * r * 0.78);
      bodyPivot.add(sponson);

      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.13, r * 0.15, r * 0.78, 8).rotateZ(Math.PI / 2), coreGlow);
      muzzle.position.set(r * 1.16, r * 0.32, s * r * 0.78);
      bodyPivot.add(muzzle);

      const vent = new THREE.Mesh(new THREE.ConeGeometry(r * 0.24, r * 0.75, 8).rotateZ(Math.PI / 2), coreGlow);
      vent.position.set(-r * 1.05, r * 0.25, s * r * 0.52);
      bodyPivot.add(vent);
    }

    // Glowing dorsal reactor core & spinning dreadnought halo
    const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.48, 1), coreGlow);
    reactor.position.set(0, r * 1.08, 0);
    bodyPivot.add(reactor);

    haloRing = new THREE.Mesh(new THREE.TorusGeometry(r * 1.22, r * 0.085, 10, 32), brightPlate);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = r * 0.45;
    bodyPivot.add(haloRing);

    if (type === 'behemoth') {
      const arcGeo = new THREE.CylinderGeometry(
        r * 1.48,
        r * 1.48,
        r * 1.15,
        18,
        1,
        true,
        Math.PI / 2 - Math.PI * 0.45,
        Math.PI * 0.9
      );
      shieldMesh = new THREE.Mesh(
        arcGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          map: shieldTex,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      bodyPivot.add(shieldMesh);
    }
  }

  // Ground telegraph ring (for windups & boss danger radius)
  const telegraphRing = new THREE.Mesh(
    _sharedTelegraphGeo,
    new THREE.MeshBasicMaterial({
      color: 0xff0055,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  telegraphRing.position.y = 0.05;
  telegraphRing.scale.setScalar(r * 1.4);
  telegraphRing.visible = false;
  root.add(telegraphRing);

  // Grounded contact shadow disc
  const contactShadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  contactShadow.scale.setScalar(r * 1.45);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  return {
    root,
    bodyPivot,
    contactShadow,
    shieldMesh,
    barrierDome,
    barrierWire,
    orbiters,
    haloRing,
    telegraphRing,
    laserLine,
    hitFlashMaterials,
    baseEmissives,
    baseRadius: r,
    hoverHeight,
    type,
  };
}

export function buildArenaBarrel3D(
  type: ArenaBarrelType,
  radiusPx: number,
  shadowTex: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(0.55, radiusPx * 0.04);
  const accent = type === 'plasma' ? 0xf97316 : 0x38bdf8;

  const capMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.7,
    metalness: 0.55,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.2,
    metalness: 0.3,
    emissive: accent,
    emissiveIntensity: 1.25,
  });

  // Base pedestal
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.95, 0.22, 12), capMat);
  foot.position.y = 0.11;
  g.add(foot);

  // Glowing canister fluid chamber
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, 1.05, 14), coreMat);
  body.position.y = 0.72;
  g.add(body);

  // Top hazard cap + hazard collar
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.76, 0.22, 12), capMat);
  cap.position.y = 1.32;
  g.add(cap);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.98, 0.05, 8, 24).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.65 })
  );
  ring.position.y = 0.08;
  g.add(ring);

  const shadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.5, depthWrite: false })
  );
  shadow.scale.setScalar(r * 1.4);
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export function buildGoldenCore3D(radiusPx: number, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(0.65, radiusPx * 0.04);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.18,
    metalness: 0.92,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    roughness: 0.1,
    metalness: 0.2,
    clearcoat: 1.0,
    emissive: 0xfde047,
    emissiveIntensity: 1.5,
  });

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.78, 0), gemMat);
  crystal.position.y = 1.35;
  crystal.name = 'crystal';
  g.add(crystal);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.06, 8, 28), goldMat);
  ringA.position.y = 1.35;
  ringA.name = 'ringA';
  g.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, 0.05, 8, 28), goldMat);
  ringB.position.y = 1.35;
  ringB.rotation.y = Math.PI / 2;
  ringB.name = 'ringB';
  g.add(ringB);

  const shadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.5, depthWrite: false })
  );
  shadow.scale.setScalar(r * 1.5);
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export function buildObstacle3D(radiusPx: number, colorHex: string, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(0.9, radiusPx * 0.04);
  const accent = new THREE.Color(colorHex || '#38bdf8');

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.82,
    metalness: 0.25,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.22,
    metalness: 0.72,
    emissive: accent,
    emissiveIntensity: 0.75,
  });

  // Grounded hexagonal basalt base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.05, 0.55, 6), stoneMat);
  plinth.position.y = 0.275;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  // Main central crystal spire + 2 flanking shards
  const mainSpire = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.62, r * 2.2, 6), stoneMat);
  mainSpire.position.y = 0.55 + r * 1.1;
  mainSpire.castShadow = true;
  g.add(mainSpire);

  const neonCollar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.75, 0.07, 8, 6), crystalMat);
  neonCollar.rotation.x = Math.PI / 2;
  neonCollar.position.y = 0.65;
  g.add(neonCollar);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(r * 0.34, r * 0.9, 6), crystalMat);
  crown.position.y = 0.55 + r * 2.2 + r * 0.45;
  g.add(crown);

  const shadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false })
  );
  shadow.scale.setScalar(r * 1.3);
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export function buildPickup3D(type: Pickup['type'], shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const colorMap: Record<Pickup['type'], number> = {
    coin: 0xfacc15,
    nanite_heal: 0x22c55e,
    shield_boost: 0x38bdf8,
    overdrive: 0xf97316,
    scrap: 0xc084fc,
  };
  const col = colorMap[type] ?? 0x00f3ff;

  const mat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: 0.2,
    metalness: 0.85,
    emissive: col,
    emissiveIntensity: 1.0,
  });

  let mesh: THREE.Mesh;
  if (type === 'coin') {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 14).rotateX(Math.PI / 2), mat);
  } else if (type === 'nanite_heal') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.22), mat);
  } else {
    mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), mat);
  }
  mesh.position.y = 0.85;
  mesh.name = 'spinner';
  g.add(mesh);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.55, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.position.y = 0.04;
  g.add(ring);

  const shadow = new THREE.Mesh(
    _sharedShadowGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadow.scale.setScalar(0.6);
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export function buildDrone3D(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const col = new THREE.Color(colorHex || '#00f3ff');
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.7,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: 0.2,
    metalness: 0.4,
    emissive: col,
    emissiveIntensity: 1.3,
  });

  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), hullMat);
  g.add(body);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), glowMat);
  core.position.y = 0.14;
  g.add(core);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.92), glowMat);
  g.add(wing);

  return g;
}
