import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  ArenaBarrel,
  CraftId,
  CyberAugmentId,
  Enemy,
  NeonCraftSkinDef,
  Particle,
  Pickup,
  Projectile,
  WeaponType,
  WindZone,
} from '../types';
import type { ArenaMapTheme, ArenaObstacle } from '../arenaObstacles';
import type { DuelTacticalWall } from '../duelWalls';
import type { GoldenDataCore } from '../augments';
import type { CyberStormState } from '../rules';
import { getRegionAtmosphereTheme } from '../rules';
import { computeViewportCameraScale } from '../orientation';
import { getLevelDef } from '../levels';
import {
  buildArenaBarrel3D,
  buildCraftMesh3D,
  buildDrone3D,
  buildEnemyMesh3D,
  buildGoldenCore3D,
  buildObstacle3D,
  buildPickup3D,
  type CraftMeshHandle,
  type EnemyMeshHandle,
} from './models3d';
import {
  createProceduralTextureSet,
  detectSoftwareWebGL,
  type ProceduralTextureSet,
} from './materials3d';

export type CameraView3D = 'action' | 'chase' | 'overhead';

export const ARENA_WIDTH = 2200;
export const ARENA_HEIGHT = 1600;
export const WORLD_SCALE = 0.04; // 1 Three.js unit = 25 arena px (88m x 64m arena)
const HALF_W = ARENA_WIDTH * 0.5;
const HALF_H = ARENA_HEIGHT * 0.5;
const COMBAT_PLANE_Y = 1.25;

export function arenaToWorld(wx: number, wy: number, y: number = 0): THREE.Vector3 {
  return new THREE.Vector3((wx - HALF_W) * WORLD_SCALE, y, (wy - HALF_H) * WORLD_SCALE);
}

export function worldToArena(x3: number, z3: number): { x: number; y: number } {
  return {
    x: x3 / WORLD_SCALE + HALF_W,
    y: z3 / WORLD_SCALE + HALF_H,
  };
}

export interface DuelActorRenderState {
  slot: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  radius: number;
  craftId: CraftId;
  color: string;
  invulnerableTimer: number;
  isDashing: boolean;
  momentumTimer: number;
  respawnTimer: number;
  shield: number;
  maxShield: number;
  trail: Array<{ x: number; y: number; angle: number; life: number; maxLife: number }>;
}

export interface RenderFrame3DInput {
  dt: number;
  nowMs: number;
  level: number;
  isDuelMode: boolean;
  duelMapTheme: ArenaMapTheme;
  isSpectator: boolean;
  cameraX: number;
  cameraY: number;
  cameraShakeX: number;
  cameraShakeY: number;
  cameraShakeAngle: number;
  cameraScale: number;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    scaleX: number;
    scaleY: number;
    radius: number;
    isDashing: boolean;
    invulnerableTimer: number;
    craftId: CraftId;
    neonSkin: NeonCraftSkinDef | null;
    weaponType: WeaponType;
    shieldRatio: number;
    overdriveActive: boolean;
    dashOvercharged: boolean;
    cryoAuraRadius: number;
    respawning: boolean;
    aimWorldX: number;
    aimWorldY: number;
    showAimReticle: boolean;
    isFiring?: boolean;
  };
  duelActors: DuelActorRenderState[];
  enemies: Enemy[];
  projectiles: Projectile[];
  particles: Particle[];
  pickups: Pickup[];
  arenaBarrels: ArenaBarrel[];
  goldenCores: GoldenDataCore[];
  duelObstacles: ArenaObstacle[];
  duelTacticalWalls: DuelTacticalWall[];
  companionDrone: { x: number; y: number; angle: number; color: string; id: string } | null;
  wingmen: Array<{ x: number; y: number; angle: number; color: string }>;
  finisherShockwaves: Array<{
    x: number;
    y: number;
    maxRadius: number;
    life: number;
    maxLife: number;
    color: string;
    secondaryColor: string;
  }>;
  electricArcs: Array<{
    points: Array<{ x: number; y: number }>;
    color: string;
    life: number;
    maxLife: number;
  }>;
  cyberStorm: CyberStormState;
  playerTrail: Array<{ x: number; y: number; angle: number; life: number; maxLife: number }>;
  activeAugments: Partial<Record<CyberAugmentId, number>>;
}

interface ShockwavePoolItem {
  ring: THREE.Mesh;
  dome: THREE.Mesh;
}

export class CyberRenderer3D {
  public readonly container: HTMLElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  public cameraView: CameraView3D = 'action';

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private textures: ProceduralTextureSet;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;

  // Lighting & Atmosphere
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private playerPointLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private currentThemeKey = '';

  // Arena architectural references
  private arenaFloorMat!: THREE.MeshStandardMaterial;
  private outerFloorMat!: THREE.MeshStandardMaterial;
  private borderMat!: THREE.MeshStandardMaterial;
  private borderLaserMat!: THREE.MeshBasicMaterial;
  private reactorRingMat!: THREE.MeshStandardMaterial;
  private reactorInnerMesh!: THREE.Mesh;
  private reactorOuterHoloMesh!: THREE.Mesh;
  private reactorBeamMat!: THREE.MeshBasicMaterial;
  private conduitStripMat!: THREE.MeshBasicMaterial;
  private pylonBeamMat!: THREE.MeshBasicMaterial;
  private pylonCrownRings: THREE.Mesh[] = [];
  private skylineMat!: THREE.MeshStandardMaterial;
  private skylineCrownMat!: THREE.MeshBasicMaterial;
  private orbitalRingA!: THREE.Mesh;
  private orbitalRingB!: THREE.Mesh;
  private aimReticleMesh!: THREE.Mesh;
  private aimReticleInner!: THREE.Mesh;
  private aimLaserMesh!: THREE.Mesh;

  // Player & Duel Ships
  private playerMesh: CraftMeshHandle | null = null;
  private playerCraftKey = '';
  private duelShipMeshes = new Map<string, { handle: CraftMeshHandle; key: string }>();
  private soloTrailPoints: Array<{ x: number; y: number; angle: number }> = [];
  private lastSoloTrailSampleMs = 0;

  // Dynamic Entity Maps (reused across frames, disposed cleanly when entity despawns)
  private enemyMeshes = new Map<number, EnemyMeshHandle>();
  private barrelMeshes = new Map<number, THREE.Group>();
  private goldenCoreMeshes = new Map<number, THREE.Group>();
  private pickupMeshes = new Map<number, THREE.Group>();
  private obstacleMeshes = new Map<string, THREE.Group>();
  private wallMeshes = new Map<string, { group: THREE.Group; fillMat: THREE.MeshBasicMaterial; frameMat: THREE.MeshBasicMaterial }>();
  private companionMesh: { group: THREE.Group; key: string } | null = null;
  private wingmanMeshes: THREE.Group[] = [];

  // Instanced Pools (zero per-frame allocations)
  private readonly maxBoltInstances = 640;
  private readonly maxOrbInstances = 220;
  private readonly maxParticleInstances = 360;
  private readonly maxTrailInstances = 120;
  private boltInstanced!: THREE.InstancedMesh;
  private boltHaloInstanced!: THREE.InstancedMesh;
  private orbInstanced!: THREE.InstancedMesh;
  private orbHaloInstanced!: THREE.InstancedMesh;
  private particleInstanced!: THREE.InstancedMesh;
  private trailInstanced!: THREE.InstancedMesh;

  // Dynamic VFX Pools
  private shockwavePool: ShockwavePoolItem[] = [];
  private windZoneRings: THREE.Mesh[] = [];
  private arcLinesGroup = new THREE.Group();

  // Camera smoothing state
  private smoothCamPos = new THREE.Vector3(0, 26, 22);
  private smoothLookAt = new THREE.Vector3(0, 0.8, 0);
  private camInitialized = false;

  // Reusable scratch math objects
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _combatPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -COMBAT_PLANE_Y);
  private readonly _rayHit = new THREE.Vector3();
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _projVec = new THREE.Vector3();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private readonly _dirVec = new THREE.Vector3();

  private viewWidth = 1280;
  private viewHeight = 720;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    const rect = container.getBoundingClientRect();
    this.viewWidth = Math.max(1, rect.width || window.innerWidth || 1280);
    this.viewHeight = Math.max(1, rect.height || window.innerHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.viewWidth, this.viewHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const glCanvas = this.renderer.domElement;
    glCanvas.style.width = '100%';
    glCanvas.style.height = '100%';
    glCanvas.style.display = 'block';
    glCanvas.style.touchAction = 'none';
    glCanvas.className = 'w-full h-full block cursor-crosshair touch-none';
    glCanvas.dataset.testid = 'webgl-arena-canvas';
    container.appendChild(glCanvas);

    this.scene = new THREE.Scene();
    const initialBg = new THREE.Color('#040814');
    this.scene.background = initialBg;
    this.fog = new THREE.FogExp2('#040814', 0.0046);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(50, this.viewWidth / this.viewHeight, 0.5, 420);
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookAt);

    // Environment IBL (RoomEnvironment for clean metallic craft & hull highlights)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.62;

    // 3-Point Warm / Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x8cdbff, 0x050914, 0.58);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
    this.keyLight.position.set(28, 46, 22);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 5;
      this.keyLight.shadow.camera.far = 140;
      this.keyLight.shadow.camera.left = -52;
      this.keyLight.shadow.camera.right = 52;
      this.keyLight.shadow.camera.top = 52;
      this.keyLight.shadow.camera.bottom = -52;
      this.keyLight.shadow.bias = -0.0008;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
    this.rimLight.position.set(-34, 24, -28);
    this.scene.add(this.rimLight);

    this.playerPointLight = new THREE.PointLight(0x00f3ff, 2.4, 24, 1.6);
    this.playerPointLight.position.set(0, 3.6, 0);
    this.scene.add(this.playerPointLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextureSet(maxAniso);

    this.buildCyberArenaEnvironment();
    this.buildInstancedPools();
    this.scene.add(this.arcLinesGroup);

    // Hardware GPU Bloom Post-Processing (skipped cleanly on software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.composer.setSize(this.viewWidth, this.viewHeight);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(this.viewWidth, this.viewHeight),
          0.38,
          0.32,
          0.86
        );
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
      } catch {
        this.composer = null;
        this.bloomPass = null;
      }
    }
  }

  public get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public cycleCameraView(): CameraView3D {
    const order: CameraView3D[] = ['action', 'chase', 'overhead'];
    const idx = order.indexOf(this.cameraView);
    this.cameraView = order[(idx + 1) % order.length];
    return this.cameraView;
  }

  public getCameraView(): CameraView3D {
    return this.cameraView;
  }

  public setCameraView(view: CameraView3D): void {
    this.cameraView = view;
  }

  public resize(width?: number, height?: number): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, width ?? (rect.width || window.innerWidth || 1280));
    const h = Math.max(1, height ?? (rect.height || window.innerHeight || 720));
    if (Math.abs(w - this.viewWidth) < 0.5 && Math.abs(h - this.viewHeight) < 0.5) return;
    this.viewWidth = w;
    this.viewHeight = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    this.bloomPass?.setSize(w, h);
  }

  private buildCyberArenaEnvironment(): void {
    const arenaW = ARENA_WIDTH * WORLD_SCALE; // 88
    const arenaH = ARENA_HEIGHT * WORLD_SCALE; // 64

    // 1. Outer Metropolis Deep Abyss Floor
    this.outerFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.outerGridColor,
      roughness: 0.85,
      metalness: 0.25,
    });
    const outerFloor = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), this.outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.35;
    this.scene.add(outerFloor);

    // 2. Main Raised Cyber Combat Deck (with calibrated roughness contrast + bump relief)
    this.arenaFloorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.floorColor,
      bumpMap: this.textures.floorBump,
      bumpScale: 0.08,
      roughnessMap: this.textures.floorRoughness,
      roughness: 0.96,
      metalness: 0.34,
    });
    const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(arenaW, 0.7, arenaH), this.arenaFloorMat);
    deckMesh.position.y = -0.35;
    deckMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(deckMesh);

    // 3. Central Holographic Core Reactor Platform + Vertical Energy Beam + Diagonal Conduits
    this.reactorRingMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      roughness: 0.2,
      metalness: 0.85,
      emissive: 0x00f3ff,
      emissiveIntensity: 0.75,
    });
    const outerReactorRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.14, 12, 64).rotateX(Math.PI / 2),
      this.reactorRingMat
    );
    outerReactorRing.position.y = 0.05;
    this.scene.add(outerReactorRing);

    const reactorWellDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.8, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x030b18,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    reactorWellDisc.position.y = 0.03;
    this.scene.add(reactorWellDisc);

    this.reactorInnerMesh = new THREE.Mesh(
      new THREE.RingGeometry(3.25, 3.65, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.reactorInnerMesh.position.y = 0.055;
    this.scene.add(this.reactorInnerMesh);

    this.reactorOuterHoloMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.85, 5.15, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x00f3ff,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.reactorOuterHoloMesh.position.y = 0.05;
    this.scene.add(this.reactorOuterHoloMesh);

    // Slender translucent additive vertical reactor spire (ambient core glow without blocking sightlines)
    this.reactorBeamMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const reactorBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 1.05, 18, 24, 1, true),
      this.reactorBeamMat
    );
    reactorBeam.position.y = 9;
    this.scene.add(reactorBeam);

    // 4 Diagonal Energy Conduit Channels radiating from center core to corners
    this.conduitStripMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const diagLen = Math.hypot(arenaW * 0.5, arenaH * 0.5) - 7.5;
    const diagAngle = Math.atan2(arenaH, arenaW);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const conduit = new THREE.Mesh(new THREE.PlaneGeometry(diagLen, 0.32), this.conduitStripMat);
        conduit.rotation.x = -Math.PI / 2;
        conduit.rotation.z = sx * sz * -diagAngle;
        const midR = 6.8 + diagLen * 0.5;
        conduit.position.set(
          sx * Math.cos(diagAngle) * midR,
          0.035,
          sz * Math.sin(diagAngle) * midR
        );
        this.scene.add(conduit);
      }
    }

    // 4. Perimeter Containment Barrier Walls + Glowing Top Energy Laser Rail
    this.borderMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      roughness: 0.35,
      metalness: 0.85,
      emissive: 0x00f3ff,
      emissiveIntensity: 0.55,
    });
    this.borderLaserMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      toneMapped: false,
    });
    const wallH = 1.15;
    const wallT = 0.8;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(arenaW + wallT * 2, wallH, wallT), this.borderMat);
    northWall.position.set(0, wallH * 0.5 - 0.1, -arenaH * 0.5 - wallT * 0.5);
    const southWall = northWall.clone();
    southWall.position.z = arenaH * 0.5 + wallT * 0.5;

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, arenaH), this.borderMat);
    westWall.position.set(-arenaW * 0.5 - wallT * 0.5, wallH * 0.5 - 0.1, 0);
    const eastWall = westWall.clone();
    eastWall.position.x = arenaW * 0.5 + wallT * 0.5;
    this.scene.add(northWall, southWall, westWall, eastWall);

    const northLaser = new THREE.Mesh(new THREE.BoxGeometry(arenaW + wallT * 2, 0.12, 0.18), this.borderLaserMat);
    northLaser.position.set(0, wallH + 0.08, -arenaH * 0.5 - wallT * 0.5);
    const southLaser = northLaser.clone();
    southLaser.position.z = arenaH * 0.5 + wallT * 0.5;
    const westLaser = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, arenaH), this.borderLaserMat);
    westLaser.position.set(-arenaW * 0.5 - wallT * 0.5, wallH + 0.08, 0);
    const eastLaser = westLaser.clone();
    eastLaser.position.x = arenaW * 0.5 + wallT * 0.5;
    this.scene.add(northLaser, southLaser, westLaser, eastLaser);

    // 5. 12 Multi-Tier Cyber Pylon Obelisks framing the arena with rotating halo crowns
    this.pylonBeamMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const pylonBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.8,
    });
    const pylonPositions: Array<[number, number]> = [
      [-arenaW * 0.5 - 1.2, -arenaH * 0.5 - 1.2],
      [0, -arenaH * 0.5 - 1.4],
      [arenaW * 0.5 + 1.2, -arenaH * 0.5 - 1.2],
      [-arenaW * 0.5 - 1.4, -arenaH * 0.25],
      [arenaW * 0.5 + 1.4, -arenaH * 0.25],
      [-arenaW * 0.5 - 1.4, arenaH * 0.25],
      [arenaW * 0.5 + 1.4, arenaH * 0.25],
      [-arenaW * 0.5 - 1.2, arenaH * 0.5 + 1.2],
      [0, arenaH * 0.5 + 1.4],
      [arenaW * 0.5 + 1.2, arenaH * 0.5 + 1.2],
      [-arenaW * 0.25, -arenaH * 0.5 - 1.4],
      [0.25 * arenaW, arenaH * 0.5 + 1.4],
    ];
    const pylonBaseGeo = new THREE.BoxGeometry(2.2, 1.1, 2.2);
    const pylonGeo = new THREE.CylinderGeometry(0.62, 0.92, 8.6, 6);
    const pylonStripGeo = new THREE.BoxGeometry(0.3, 8.0, 1.42);
    const pylonCapGeo = new THREE.OctahedronGeometry(0.68, 0);
    const pylonRingGeo = new THREE.TorusGeometry(1.12, 0.08, 6, 18);
    this.pylonCrownRings = [];
    for (const [px, pz] of pylonPositions) {
      const base = new THREE.Mesh(pylonBaseGeo, pylonBodyMat);
      base.position.set(px, 0.55, pz);
      const pylon = new THREE.Mesh(pylonGeo, pylonBodyMat);
      pylon.position.set(px, 4.8, pz);
      const strip = new THREE.Mesh(pylonStripGeo, this.pylonBeamMat);
      strip.position.set(px, 4.7, pz);
      const cap = new THREE.Mesh(pylonCapGeo, this.pylonBeamMat);
      cap.position.set(px, 10.2, pz);
      const crownRing = new THREE.Mesh(pylonRingGeo, this.pylonBeamMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.set(px, 9.6, pz);
      this.pylonCrownRings.push(crownRing);
      this.scene.add(base, pylon, strip, cap, crownRing);
    }

    // 6. Distant Cyber Metropolis Skyline Monoliths with Illuminated Facade Windows + Neon Crowns
    const spireCount = 72;
    this.skylineMat = new THREE.MeshStandardMaterial({
      color: 0x9ab8df,
      map: this.textures.skylineFacade,
      emissiveMap: this.textures.skylineFacade,
      emissive: 0x9ad8ff,
      emissiveIntensity: 0.45,
      roughness: 0.7,
      metalness: 0.32,
    });
    this.skylineCrownMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    const spireGeo = new THREE.BoxGeometry(1, 1, 1);
    const skyline = new THREE.InstancedMesh(spireGeo, this.skylineMat, spireCount);
    const skylineCrowns = new THREE.InstancedMesh(spireGeo, this.skylineCrownMat, spireCount);
    const c = new THREE.Color();
    const crownCol = new THREE.Color();
    for (let i = 0; i < spireCount; i++) {
      const angle = (i / spireCount) * Math.PI * 2 + (i % 3) * 0.04;
      const ringRadius = 60 + (i % 5) * 14;
      const sx = Math.cos(angle) * ringRadius * 1.18;
      const sz = Math.sin(angle) * ringRadius * 0.92;
      const w = 3.8 + (i % 4) * 1.8;
      const h = 16 + ((i * 7) % 30);
      this._dummy.position.set(sx, h * 0.5 - 2, sz);
      this._dummy.rotation.set(0, angle, 0);
      this._dummy.scale.set(w, h, w);
      this._dummy.updateMatrix();
      skyline.setMatrixAt(i, this._dummy.matrix);
      c.setHSL(0.58 + (i % 3) * 0.04, 0.25, 0.58 + (i % 3) * 0.06);
      skyline.setColorAt(i, c);

      // Glowing neon rooftop band at top of each tower
      this._dummy.position.set(sx, h - 2.35, sz);
      this._dummy.scale.set(w + 0.2, 0.52, w + 0.2);
      this._dummy.updateMatrix();
      skylineCrowns.setMatrixAt(i, this._dummy.matrix);
      crownCol.setHex(i % 3 === 0 ? 0x00f3ff : i % 3 === 1 ? 0xd946ef : 0x38bdf8);
      skylineCrowns.setColorAt(i, crownCol);
    }
    skyline.instanceMatrix.needsUpdate = true;
    if (skyline.instanceColor) skyline.instanceColor.needsUpdate = true;
    skyline.computeBoundingSphere();
    skylineCrowns.instanceMatrix.needsUpdate = true;
    if (skylineCrowns.instanceColor) skylineCrowns.instanceColor.needsUpdate = true;
    skylineCrowns.computeBoundingSphere();
    this.scene.add(skyline, skylineCrowns);

    // 6b. Giant Tilted Orbital Megastructure Halo Rings + Deep-Space Starfield Dome
    this.orbitalRingA = new THREE.Mesh(
      new THREE.TorusGeometry(92, 0.42, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0x00f3ff,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.orbitalRingA.position.set(0, 26, -12);
    this.orbitalRingA.rotation.set(Math.PI * 0.36, 0.25, 0.12);
    this.scene.add(this.orbitalRingA);

    this.orbitalRingB = new THREE.Mesh(
      new THREE.TorusGeometry(114, 0.32, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0xd946ef,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.orbitalRingB.position.set(0, 32, 8);
    this.orbitalRingB.rotation.set(Math.PI * 0.42, -0.3, -0.18);
    this.scene.add(this.orbitalRingB);

    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const rad = 75 + (i % 11) * 18;
      starPos[i * 3] = Math.cos(a) * rad;
      starPos[i * 3 + 1] = 16 + ((i * 13) % 62);
      starPos[i * 3 + 2] = Math.sin(a) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.85,
      transparent: true,
      opacity: 0.82,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // 7. Grounded Double-Ring 3D Aiming Reticle + Tactical Aim Laser Sight
    this.aimReticleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.9, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x00f3ff,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimReticleMesh.position.y = 0.08;
    this.aimReticleMesh.visible = false;
    this.scene.add(this.aimReticleMesh);

    this.aimReticleInner = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.38, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimReticleInner.position.y = 0.09;
    this.aimReticleInner.visible = false;
    this.scene.add(this.aimReticleInner);

    const laserGeo = new THREE.BoxGeometry(1, 0.05, 0.07);
    laserGeo.translate(0.5, 0, 0);
    this.aimLaserMesh = new THREE.Mesh(
      laserGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00f3ff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.aimLaserMesh.position.y = COMBAT_PLANE_Y;
    this.aimLaserMesh.visible = false;
    this.scene.add(this.aimLaserMesh);
  }

  private buildInstancedPools(): void {
    // 1. Elongated glowing bolts + additive soft aura sheath
    const boltGeo = new THREE.CylinderGeometry(0.11, 0.07, 1.42, 8);
    boltGeo.rotateZ(Math.PI / 2);
    const boltMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.boltInstanced = new THREE.InstancedMesh(boltGeo, boltMat, this.maxBoltInstances);
    this.boltInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.boltInstanced.frustumCulled = false;
    this.boltInstanced.count = 0;
    this.scene.add(this.boltInstanced);

    const boltHaloGeo = new THREE.CylinderGeometry(0.24, 0.16, 1.85, 8);
    boltHaloGeo.rotateZ(Math.PI / 2);
    const boltHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.boltHaloInstanced = new THREE.InstancedMesh(boltHaloGeo, boltHaloMat, this.maxBoltInstances);
    this.boltHaloInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.boltHaloInstanced.frustumCulled = false;
    this.boltHaloInstanced.count = 0;
    this.scene.add(this.boltHaloInstanced);

    // 2. Heavy spheres / plasma orbs + additive halo shell
    const orbGeo = new THREE.IcosahedronGeometry(0.34, 1);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.orbInstanced = new THREE.InstancedMesh(orbGeo, orbMat, this.maxOrbInstances);
    this.orbInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbInstanced.frustumCulled = false;
    this.orbInstanced.count = 0;
    this.scene.add(this.orbInstanced);

    const orbHaloGeo = new THREE.SphereGeometry(0.62, 12, 10);
    const orbHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.orbHaloInstanced = new THREE.InstancedMesh(orbHaloGeo, orbHaloMat, this.maxOrbInstances);
    this.orbHaloInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbHaloInstanced.frustumCulled = false;
    this.orbHaloInstanced.count = 0;
    this.scene.add(this.orbHaloInstanced);

    // 3. 3D Particles Pool
    const pGeo = new THREE.OctahedronGeometry(0.24, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, this.maxParticleInstances);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.frustumCulled = false;
    this.particleInstanced.count = 0;
    this.scene.add(this.particleInstanced);

    // 3b. Volumetric 3D Thruster Wake Trail Ribbons (zero-GC InstancedMesh)
    const trailGeo = new THREE.BoxGeometry(0.62, 0.14, 0.34);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.trailInstanced = new THREE.InstancedMesh(trailGeo, trailMat, this.maxTrailInstances);
    this.trailInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trailInstanced.frustumCulled = false;
    this.trailInstanced.count = 0;
    this.scene.add(this.trailInstanced);

    // 4. Finisher Shockwaves Pool (up to 6 concurrent blasts)
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1.0, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x00f3ff,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.visible = false;
      ring.position.y = 0.14;
      this.scene.add(ring);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1, 24, 16),
        new THREE.MeshBasicMaterial({
          color: 0xffd700,
          transparent: true,
          opacity: 0.18,
          wireframe: true,
          depthWrite: false,
        })
      );
      dome.visible = false;
      dome.position.y = 0.2;
      this.scene.add(dome);
      this.shockwavePool.push({ ring, dome });
    }

    // 5. Cyber-Storm Wind Zone Vortex Rings (up to 4)
    for (let i = 0; i < 4; i++) {
      const wzRing = new THREE.Mesh(
        new THREE.RingGeometry(0.88, 1.0, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      wzRing.visible = false;
      wzRing.position.y = 0.12;
      this.scene.add(wzRing);
      this.windZoneRings.push(wzRing);
    }
  }

  private syncTheme(levelNum: number, isDuelMode: boolean, duelTheme: ArenaMapTheme): void {
    const key = isDuelMode ? `duel:${duelTheme}` : `lvl:${levelNum}`;
    if (key === this.currentThemeKey) return;
    this.currentThemeKey = key;

    let bgHex = '#040814';
    let primaryHex = '#00f3ff';
    let secondaryHex = '#b026ff';

    if (isDuelMode && duelTheme === 'cyber_forest_ruins') {
      bgHex = '#061218';
      primaryHex = '#2dd4bf';
      secondaryHex = '#c084fc';
    } else {
      const lvl = getLevelDef(levelNum);
      const theme = getRegionAtmosphereTheme(lvl.region);
      bgHex = '#040814';
      primaryHex = lvl.primaryColor || '#00f3ff';
      secondaryHex = theme.pulseColor || theme.starTint || '#b026ff';
    }

    const bgColor = new THREE.Color(bgHex);
    const primColor = new THREE.Color(primaryHex);
    const secColor = new THREE.Color(secondaryHex);

    this.scene.background = bgColor;
    this.fog.color.copy(bgColor);
    this.borderMat.emissive.copy(primColor);
    this.borderLaserMat.color.copy(primColor);
    this.reactorRingMat.color.copy(primColor);
    this.reactorRingMat.emissive.copy(primColor);
    (this.reactorInnerMesh.material as THREE.MeshBasicMaterial).color.copy(secColor);
    (this.reactorOuterHoloMesh.material as THREE.MeshBasicMaterial).color.copy(primColor);
    this.reactorBeamMat.color.copy(primColor);
    this.conduitStripMat.color.copy(primColor);
    this.pylonBeamMat.color.copy(primColor);
    (this.orbitalRingA.material as THREE.MeshBasicMaterial).color.copy(primColor);
    (this.orbitalRingB.material as THREE.MeshBasicMaterial).color.copy(secColor);
    this.rimLight.color.copy(primColor);
    this.skylineMat.emissive.copy(primColor).lerp(new THREE.Color(0xffffff), 0.45);
  }

  public renderFrame(input: RenderFrame3DInput): void {
    if (this.disposed) return;

    this.syncTheme(input.level, input.isDuelMode, input.duelMapTheme);

    const nowSec = input.nowMs * 0.001;
    this.reactorInnerMesh.rotation.y = nowSec * 0.5;
    this.reactorOuterHoloMesh.rotation.y = -nowSec * 0.35;
    this.orbitalRingA.rotation.z = nowSec * 0.04;
    this.orbitalRingB.rotation.z = -nowSec * 0.03;
    for (let i = 0; i < this.pylonCrownRings.length; i++) {
      this.pylonCrownRings[i].rotation.z = nowSec * (i % 2 === 0 ? 1.1 : -1.1);
    }

    // 1. Update Camera Pose with Exponential Damping
    this.updateCamera3D(input);

    // 2. Sync Player Craft
    this.syncPlayerCraft(input, nowSec);

    // 3. Sync Duel Remote / Local P2 Crafts
    this.syncDuelShips(input, nowSec);

    // 4. Sync Enemies
    this.syncEnemies(input, nowSec);

    // 5. Sync Projectiles & Particles via InstancedMeshes
    this.syncProjectiles(input.projectiles, nowSec);
    this.syncParticles(input.particles);

    // 6. Sync Arena Props, Obstacles, Walls, Pickups, Companions & VFX
    this.syncBarrels(input.arenaBarrels, nowSec);
    this.syncGoldenCores(input.goldenCores, nowSec);
    this.syncPickups(input.pickups, nowSec);
    this.syncDuelObstacles(input.duelObstacles, nowSec);
    this.syncDuelWalls(input.duelTacticalWalls, nowSec);
    this.syncDrones(input, nowSec);
    this.syncShockwaves(input.finisherShockwaves);
    this.syncCyberStormAndArcs(input, nowSec);
    this.syncPlayerTrails(input);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateCamera3D(input: RenderFrame3DInput): void {
    const camWorld = arenaToWorld(
      input.cameraX + input.cameraShakeX,
      input.cameraY + input.cameraShakeY,
      0
    );

    const scaleZoom = 1 / Math.max(0.55, Math.min(1.4, input.cameraScale || 1));

    let heightOffset = 18.2 * scaleZoom;
    let backOffset = 22.8 * scaleZoom;
    let targetFov = 54;
    let lookAheadZ = -2.8;

    if (this.cameraView === 'chase') {
      heightOffset = 11.4 * scaleZoom;
      backOffset = 19.6 * scaleZoom;
      targetFov = 58;
      lookAheadZ = -5.4;
    } else if (this.cameraView === 'overhead') {
      heightOffset = 36.5 * scaleZoom;
      backOffset = 11.0 * scaleZoom;
      targetFov = 46;
      lookAheadZ = -0.4;
    }

    if (input.player.isDashing) {
      targetFov += 5.0;
    }

    // Subtle aim lead in look-at so action stays richly framed
    const aimLeadX = Math.cos(input.player.angle) * 2.4;
    const aimLeadZ = Math.sin(input.player.angle) * 2.4 + lookAheadZ;

    const desiredPos = new THREE.Vector3(
      camWorld.x + aimLeadX * 0.35,
      heightOffset,
      camWorld.z + backOffset + aimLeadZ * 0.25
    );
    const desiredLook = new THREE.Vector3(
      camWorld.x + aimLeadX * 0.65,
      COMBAT_PLANE_Y * 0.85,
      camWorld.z + aimLeadZ * 0.55
    );

    if (!this.camInitialized) {
      this.smoothCamPos.copy(desiredPos);
      this.smoothLookAt.copy(desiredLook);
      this.camInitialized = true;
    } else {
      const alpha = 1 - Math.exp(-10 * Math.max(0.001, input.dt));
      this.smoothCamPos.lerp(desiredPos, alpha);
      this.smoothLookAt.lerp(desiredLook, alpha);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.15) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * input.dt));
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookAt);
    const strafeRoll = THREE.MathUtils.clamp(-(input.player.vx * WORLD_SCALE) * 0.0022, -0.04, 0.04);
    const totalRoll = (Math.abs(input.cameraShakeAngle) > 0.0001 ? input.cameraShakeAngle * 0.9 : 0) + strafeRoll;
    if (Math.abs(totalRoll) > 0.0001) {
      this.camera.rotateZ(totalRoll);
    }
  }

  private syncPlayerCraft(input: RenderFrame3DInput, nowSec: number): void {
    const p = input.player;
    if (input.isSpectator || p.respawning) {
      if (this.playerMesh) this.playerMesh.root.visible = false;
      this.playerPointLight.intensity = 0;
      return;
    }

    const skinTag = p.neonSkin ? p.neonSkin.name : 'default';
    const nextKey = `${p.craftId}:${skinTag}`;
    if (!this.playerMesh || this.playerCraftKey !== nextKey) {
      if (this.playerMesh) {
        this.scene.remove(this.playerMesh.root);
        disposeObject3D(this.playerMesh.root);
      }
      this.playerMesh = buildCraftMesh3D(
        p.craftId,
        p.neonSkin,
        this.textures.contactShadow,
        this.textures.shieldHex,
        !this.isSoftwareGl
      );
      this.playerCraftKey = nextKey;
      this.scene.add(this.playerMesh.root);
    }

    const h = this.playerMesh;
    h.root.visible = true;

    const worldPos = arenaToWorld(p.x, p.y, 0);
    h.root.position.set(worldPos.x, 0, worldPos.z);

    // Yaw: local +X points toward (cos(angle), 0, sin(angle)) when rotation.y = -angle
    h.shipPivot.rotation.y = -p.angle;

    // Tactile flight banking roll & pitch based on velocity vector relative to heading
    const vx3 = p.vx * WORLD_SCALE;
    const vz3 = p.vy * WORLD_SCALE;
    const speed3 = Math.hypot(vx3, vz3);
    const forwardX = Math.cos(p.angle);
    const forwardZ = Math.sin(p.angle);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const lateralVel = vx3 * rightX + vz3 * rightZ;
    const forwardVel = vx3 * forwardX + vz3 * forwardZ;

    const targetRoll = THREE.MathUtils.clamp(lateralVel * 0.032, -0.45, 0.45);
    const targetPitch = THREE.MathUtils.clamp(-forwardVel * 0.014, -0.22, 0.22);
    h.shipPivot.rotation.x += (targetRoll - h.shipPivot.rotation.x) * 0.25;
    h.shipPivot.rotation.z += (targetPitch - h.shipPivot.rotation.z) * 0.25;

    // Gentle hover bobbing & squash/stretch
    h.shipPivot.position.y = COMBAT_PLANE_Y + Math.sin(nowSec * 5.2) * 0.09;
    h.shipPivot.scale.set(p.scaleX, 1, p.scaleY);

    // Thruster flame flicker proportional to speed/dash
    const thrustScale = (p.isDashing ? 2.1 : 0.85 + Math.min(0.9, speed3 * 0.06)) * (0.88 + Math.sin(nowSec * 42) * 0.14);
    for (const flame of h.thrusters) {
      flame.scale.set(thrustScale, 1, 1);
    }

    // Invulnerability blink pulse
    const invulnHide = p.invulnerableTimer > 0 && Math.floor(input.nowMs / 75) % 2 === 0;
    for (const mat of h.hullMaterials) {
      mat.opacity = invulnHide ? 0.35 : 1;
      mat.transparent = invulnHide;
    }

    // Hex Energy Shield Sphere
    const shMat = h.shieldDome.material as THREE.MeshBasicMaterial;
    if (p.shieldRatio > 0.01) {
      h.shieldDome.visible = true;
      shMat.opacity = 0.08 + p.shieldRatio * 0.22;
      h.shieldDome.rotation.y = nowSec * 0.55;
    } else {
      h.shieldDome.visible = false;
    }

    if (h.haloMesh) {
      h.haloMesh.rotation.z = nowSec * 1.4;
    }
    if (h.neonRing) {
      h.neonRing.rotation.y = -nowSec * 1.1;
    }

    h.overdriveRing.visible = p.overdriveActive;
    if (p.overdriveActive) {
      h.overdriveRing.rotation.y = nowSec * 2.5;
    }

    h.overchargeRing.visible = p.dashOvercharged;
    if (p.dashOvercharged) {
      h.overchargeRing.rotation.y = -nowSec * 3.0;
    }

    if (p.cryoAuraRadius > 0) {
      h.cryoRing.visible = true;
      const r3 = p.cryoAuraRadius * WORLD_SCALE;
      h.cryoRing.scale.setScalar(r3);
    } else {
      h.cryoRing.visible = false;
    }

    // Muzzle flash & weapon recoil kick
    const firingNow = Boolean(p.isFiring);
    const pulseWave = firingNow ? Math.max(0, Math.sin(nowSec * 52)) : 0;
    h.turretMesh.position.x = 1.06 - pulseWave * 0.14;
    if (firingNow && pulseWave > 0.3) {
      h.muzzleFlash.visible = true;
      h.muzzleFlash.scale.set(1.5 + pulseWave * 1.1, 0.75 + pulseWave * 0.4, 0.75 + pulseWave * 0.4);
      (h.muzzleFlash.material as THREE.MeshBasicMaterial).color.set(
        p.neonSkin ? p.neonSkin.primaryNeon : '#67e8f9'
      );
    } else {
      h.muzzleFlash.visible = false;
    }

    // Dynamic player spotlight illuminating arena deck
    this.playerPointLight.position.set(worldPos.x, 3.8, worldPos.z);
    this.playerPointLight.color.set(p.neonSkin ? p.neonSkin.primaryNeon : '#00f3ff');
    this.playerPointLight.intensity = p.isDashing ? 4.4 : firingNow ? 3.2 : 2.4;

    // Sample solo thruster wake ribbon
    if (input.nowMs - this.lastSoloTrailSampleMs > 24 && (speed3 > 1.5 || p.isDashing)) {
      this.lastSoloTrailSampleMs = input.nowMs;
      this.soloTrailPoints.unshift({ x: p.x, y: p.y, angle: p.angle });
      if (this.soloTrailPoints.length > 22) this.soloTrailPoints.pop();
    } else if (speed3 <= 1.5 && !p.isDashing && this.soloTrailPoints.length > 0 && input.nowMs - this.lastSoloTrailSampleMs > 45) {
      this.lastSoloTrailSampleMs = input.nowMs;
      this.soloTrailPoints.pop();
    }

    // Double-ring Aim Reticle & Tactical Aim Laser on combat plane
    if (p.showAimReticle) {
      const aimPos = arenaToWorld(p.aimWorldX, p.aimWorldY, 0.08);
      this.aimReticleMesh.visible = true;
      this.aimReticleMesh.position.set(aimPos.x, 0.08, aimPos.z);
      this.aimReticleMesh.rotation.y = nowSec * 1.8;

      this.aimReticleInner.visible = true;
      this.aimReticleInner.position.set(aimPos.x, 0.09, aimPos.z);
      this.aimReticleInner.rotation.y = -nowSec * 3.1;

      const aimDx = aimPos.x - worldPos.x;
      const aimDz = aimPos.z - worldPos.z;
      const aimDist = Math.hypot(aimDx, aimDz);
      if (aimDist > 2.2) {
        const startOffset = 1.6;
        const beamLen = Math.max(0.5, aimDist - startOffset);
        const dirAng = Math.atan2(aimDz, aimDx);
        this.aimLaserMesh.visible = true;
        this.aimLaserMesh.position.set(
          worldPos.x + Math.cos(dirAng) * startOffset,
          COMBAT_PLANE_Y,
          worldPos.z + Math.sin(dirAng) * startOffset
        );
        this.aimLaserMesh.rotation.set(0, -dirAng, 0);
        this.aimLaserMesh.scale.set(beamLen, 1, 1);
        (this.aimLaserMesh.material as THREE.MeshBasicMaterial).opacity = firingNow ? 0.42 : 0.2;
      } else {
        this.aimLaserMesh.visible = false;
      }
    } else {
      this.aimReticleMesh.visible = false;
      this.aimReticleInner.visible = false;
      this.aimLaserMesh.visible = false;
    }
  }

  private syncDuelShips(input: RenderFrame3DInput, nowSec: number): void {
    const activeKeys = new Set<string>();
    if (input.isDuelMode) {
      for (const actor of input.duelActors) {
        if (actor.respawnTimer > 0) continue;
        activeKeys.add(actor.slot);
        let entry = this.duelShipMeshes.get(actor.slot);
        const desiredKey = `${actor.craftId}:${actor.color}`;
        if (!entry || entry.key !== desiredKey) {
          if (entry) {
            this.scene.remove(entry.handle.root);
            disposeObject3D(entry.handle.root);
          }
          const handle = buildCraftMesh3D(
            actor.craftId,
            null,
            this.textures.contactShadow,
            this.textures.shieldHex,
            !this.isSoftwareGl
          );
          for (const mat of handle.accentMaterials) {
            mat.color.set(actor.color);
            mat.emissive.set(actor.color);
          }
          entry = { handle, key: desiredKey };
          this.duelShipMeshes.set(actor.slot, entry);
          this.scene.add(handle.root);
        }

        const h = entry.handle;
        h.root.visible = true;
        const pos = arenaToWorld(actor.x, actor.y, 0);
        h.root.position.set(pos.x, 0, pos.z);
        h.shipPivot.rotation.y = -actor.angle;
        h.shipPivot.position.y = COMBAT_PLANE_Y + Math.sin(nowSec * 5.0 + pos.x) * 0.08;
        h.shipPivot.scale.set(actor.scaleX, 1, actor.scaleY);

        const shRatio = actor.maxShield > 0 ? actor.shield / actor.maxShield : 0;
        h.shieldDome.visible = shRatio > 0.02;
        if (h.shieldDome.visible) {
          (h.shieldDome.material as THREE.MeshBasicMaterial).opacity = 0.1 + shRatio * 0.22;
        }
        h.overdriveRing.visible = actor.momentumTimer > 0;
      }
    }

    for (const [slot, entry] of this.duelShipMeshes.entries()) {
      if (!activeKeys.has(slot)) {
        this.scene.remove(entry.handle.root);
        disposeObject3D(entry.handle.root);
        this.duelShipMeshes.delete(slot);
      }
    }
  }

  private syncEnemies(input: RenderFrame3DInput, nowSec: number): void {
    const aliveIds = new Set<number>();

    for (const e of input.enemies) {
      aliveIds.add(e.id);
      let h = this.enemyMeshes.get(e.id);
      if (!h) {
        h = buildEnemyMesh3D(
          e.type,
          e.color,
          e.radius,
          this.textures.contactShadow,
          this.textures.shieldHex,
          !this.isSoftwareGl
        );
        this.enemyMeshes.set(e.id, h);
        this.scene.add(h.root);
      }

      const pos = arenaToWorld(e.x, e.y, 0);
      h.root.position.set(pos.x, 0, pos.z);
      h.bodyPivot.rotation.y = -e.angle;

      // KO shrink / topple effect
      if (e.state === 'ko') {
        const koRatio = Math.max(0.05, Math.min(1, e.koTimer / 0.35));
        h.bodyPivot.scale.setScalar(koRatio);
        h.bodyPivot.rotation.x = (1 - koRatio) * 1.2;
        h.bodyPivot.position.y = h.hoverHeight * koRatio;
        h.telegraphRing.visible = false;
        if (h.laserLine) h.laserLine.visible = false;
        continue;
      } else {
        h.bodyPivot.scale.setScalar(1);
        h.bodyPivot.rotation.x = 0;
        h.bodyPivot.position.y = h.hoverHeight + Math.sin(nowSec * 3.8 + e.id * 0.7) * 0.08;
      }

      // Windup bright flash & ground telegraph ring
      const isWindup = e.state === 'windup';
      const isSlowed = (e.cryoSlowTimer ?? 0) > 0;
      const isShocked = (e.shockTimer ?? 0) > 0;
      for (let mIdx = 0; mIdx < h.hitFlashMaterials.length; mIdx++) {
        const mat = h.hitFlashMaterials[mIdx];
        const baseEm = h.baseEmissives[mIdx] ?? 0.4;
        if (isWindup) {
          mat.emissiveIntensity = baseEm + 0.95;
        } else if (isShocked) {
          mat.emissiveIntensity = baseEm + 0.65;
        } else if (isSlowed) {
          mat.emissiveIntensity = baseEm * 0.55;
        } else {
          mat.emissiveIntensity = baseEm;
        }
      }

      // Ground attack telegraph ring
      if (isWindup && e.telegraphDuration > 0) {
        const prog = Math.max(0, Math.min(1, 1 - e.telegraphTimer / e.telegraphDuration));
        h.telegraphRing.visible = true;
        const scale = h.baseRadius * (1.2 + prog * 0.75);
        h.telegraphRing.scale.setScalar(scale);
        (h.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + prog * 0.55;
      } else if (e.isBountyTarget) {
        h.telegraphRing.visible = true;
        (h.telegraphRing.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
        (h.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.55;
        h.telegraphRing.scale.setScalar(h.baseRadius * 1.55);
      } else {
        h.telegraphRing.visible = false;
      }

      // Sniper 3D laser beam
      if (h.laserLine) {
        if (isWindup && e.sniperLaserAim) {
          const aimPos = arenaToWorld(e.sniperLaserAim.x, e.sniperLaserAim.y, h.hoverHeight);
          const dist3 = Math.max(1, Math.hypot(aimPos.x - pos.x, aimPos.z - pos.z));
          h.laserLine.visible = true;
          h.laserLine.scale.set(dist3, 1, 1);
        } else {
          h.laserLine.visible = false;
        }
      }

      // Tank / Behemoth front shield orientation
      if (h.shieldMesh && typeof e.shieldAngle === 'number') {
        h.shieldMesh.rotation.y = -(e.shieldAngle - e.angle);
      }

      // Shield-Breaker 360 geodesic kinetic dome
      if (h.barrierDome && h.barrierWire) {
        const hasBarrier = (e.kineticBarrierHp ?? 0) > 0;
        h.barrierDome.visible = hasBarrier;
        h.barrierWire.visible = hasBarrier;
        if (hasBarrier) {
          h.barrierDome.rotation.y = nowSec * 0.9;
          h.barrierWire.rotation.y = -nowSec * 0.9;
          const flash = (e.kineticBarrierFlash ?? 0) > 0;
          (h.barrierWire.material as THREE.MeshBasicMaterial).color.setHex(flash ? 0xffffff : 0x67e8f9);
        }
      }

      // Phantom stealth phase opacity
      if (e.type === 'phantom' && h.hitFlashMaterials.length > 0) {
        const pAlpha = e.phaseAlpha ?? 1;
        for (const mat of h.hitFlashMaterials) {
          if (mat.transparent) mat.opacity = Math.max(0.22, pAlpha);
        }
      }

      // Storm drone orbiting pylons
      if (h.orbiters.length > 0) {
        for (let oi = 0; oi < h.orbiters.length; oi++) {
          h.orbiters[oi].rotation.y = nowSec * 3.4;
        }
      }

      // Boss halo spin
      if (h.haloRing) {
        h.haloRing.rotation.z = nowSec * 1.2;
      }
    }

    for (const [id, h] of this.enemyMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(h.root);
        disposeObject3D(h.root);
        this.enemyMeshes.delete(id);
      }
    }
  }

  private syncProjectiles(projectiles: Projectile[], nowSec: number): void {
    let boltCount = 0;
    let orbCount = 0;

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const pos = arenaToWorld(p.x, p.y, COMBAT_PLANE_Y);
      const isOrb =
        Boolean(p.isShockOrb) ||
        p.weaponType === 'vortex' ||
        p.weaponType === 'omega_singularity' ||
        p.weaponType === 'genesis_nova' ||
        p.weaponType === 'supernova' ||
        p.radius >= 10;

      this._color.set(p.isEnemy ? '#ff2a55' : p.color || '#00f3ff');

      if (isOrb && orbCount < this.maxOrbInstances) {
        const r3 = Math.max(0.55, p.radius * WORLD_SCALE * 1.35);
        this._dummy.position.copy(pos);
        this._dummy.rotation.set(nowSec * 5 + i, nowSec * 4, 0);
        this._dummy.scale.setScalar(r3);
        this._dummy.updateMatrix();
        this.orbInstanced.setMatrixAt(orbCount, this._dummy.matrix);
        this.orbInstanced.setColorAt(orbCount, this._color);

        this._dummy.scale.setScalar(r3 * (1.28 + Math.sin(nowSec * 14 + i) * 0.12));
        this._dummy.updateMatrix();
        this.orbHaloInstanced.setMatrixAt(orbCount, this._dummy.matrix);
        this.orbHaloInstanced.setColorAt(orbCount, this._color);
        orbCount++;
      } else if (boltCount < this.maxBoltInstances) {
        const ang = Math.atan2(p.vy, p.vx);
        const lenScale = p.weaponType === 'beam' || p.weaponType === 'void_rail' ? 2.2 : 1.1;
        const thickScale = Math.max(0.75, p.radius * WORLD_SCALE * 3.1);
        this._dummy.position.copy(pos);
        this._dummy.rotation.set(0, -ang, 0);
        this._dummy.scale.set(lenScale, thickScale, thickScale);
        this._dummy.updateMatrix();
        this.boltInstanced.setMatrixAt(boltCount, this._dummy.matrix);
        this.boltInstanced.setColorAt(boltCount, this._color);

        this._dummy.scale.set(lenScale * 1.15, thickScale * 1.45, thickScale * 1.45);
        this._dummy.updateMatrix();
        this.boltHaloInstanced.setMatrixAt(boltCount, this._dummy.matrix);
        this.boltHaloInstanced.setColorAt(boltCount, this._color);
        boltCount++;
      }
    }

    this.boltInstanced.count = boltCount;
    this.boltInstanced.instanceMatrix.needsUpdate = true;
    if (this.boltInstanced.instanceColor) this.boltInstanced.instanceColor.needsUpdate = true;

    this.boltHaloInstanced.count = boltCount;
    this.boltHaloInstanced.instanceMatrix.needsUpdate = true;
    if (this.boltHaloInstanced.instanceColor) this.boltHaloInstanced.instanceColor.needsUpdate = true;

    this.orbInstanced.count = orbCount;
    this.orbInstanced.instanceMatrix.needsUpdate = true;
    if (this.orbInstanced.instanceColor) this.orbInstanced.instanceColor.needsUpdate = true;

    this.orbHaloInstanced.count = orbCount;
    this.orbHaloInstanced.instanceMatrix.needsUpdate = true;
    if (this.orbHaloInstanced.instanceColor) this.orbHaloInstanced.instanceColor.needsUpdate = true;
  }

  private syncParticles(particles: Particle[]): void {
    let count = 0;
    for (let i = 0; i < particles.length && count < this.maxParticleInstances; i++) {
      const p = particles[i];
      if (!p.active || p.life <= 0) continue;
      const lifeRatio = Math.max(0.05, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
      const yPos = p.type === 'ring' || p.type === 'shockwave' ? 0.18 : COMBAT_PLANE_Y * (0.5 + 0.5 * lifeRatio);
      const pos = arenaToWorld(p.x, p.y, yPos);

      this._dummy.position.copy(pos);
      if (p.type === 'ring' || p.type === 'shockwave') {
        const s = Math.max(0.25, p.size * WORLD_SCALE * 2.2);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(s, 0.08, s);
      } else {
        const s = Math.max(0.18, p.size * WORLD_SCALE * 3.4 * lifeRatio);
        this._dummy.rotation.set(i * 0.5, i * 0.7, 0);
        this._dummy.scale.setScalar(s);
      }
      this._dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(count, this._dummy.matrix);
      this._color.set(p.color || '#00f3ff').multiplyScalar(0.55 + 0.45 * lifeRatio);
      this.particleInstanced.setColorAt(count, this._color);
      count++;
    }

    this.particleInstanced.count = count;
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;
  }

  private syncBarrels(barrels: ArenaBarrel[], nowSec: number): void {
    const aliveIds = new Set<number>();
    for (const b of barrels) {
      aliveIds.add(b.id);
      let g = this.barrelMeshes.get(b.id);
      if (!g) {
        g = buildArenaBarrel3D(b.type, b.radius, this.textures.contactShadow);
        this.barrelMeshes.set(b.id, g);
        this.scene.add(g);
      }
      const pos = arenaToWorld(b.x, b.y, 0);
      g.position.set(pos.x, 0, pos.z);
      const pulse = 1 + Math.sin(nowSec * 4 + b.pulsePhase) * 0.04;
      g.scale.set(pulse, 1, pulse);
    }

    for (const [id, g] of this.barrelMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.barrelMeshes.delete(id);
      }
    }
  }

  private syncGoldenCores(cores: GoldenDataCore[], nowSec: number): void {
    const aliveIds = new Set<number>();
    for (const c of cores) {
      aliveIds.add(c.id);
      let g = this.goldenCoreMeshes.get(c.id);
      if (!g) {
        g = buildGoldenCore3D(c.radius, this.textures.contactShadow);
        this.goldenCoreMeshes.set(c.id, g);
        this.scene.add(g);
      }
      const pos = arenaToWorld(c.x, c.y, 0);
      g.position.set(pos.x, 0, pos.z);
      const crystal = g.getObjectByName('crystal');
      const ringA = g.getObjectByName('ringA');
      const ringB = g.getObjectByName('ringB');
      if (crystal) {
        crystal.rotation.y = nowSec * 2.2 + c.phase;
        crystal.position.y = 1.35 + Math.sin(nowSec * 3.5 + c.phase) * 0.16;
      }
      if (ringA) ringA.rotation.x = nowSec * 1.8;
      if (ringB) ringB.rotation.z = -nowSec * 1.6;
    }

    for (const [id, g] of this.goldenCoreMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.goldenCoreMeshes.delete(id);
      }
    }
  }

  private syncPickups(pickups: Pickup[], nowSec: number): void {
    const aliveIds = new Set<number>();
    for (const p of pickups) {
      aliveIds.add(p.id);
      let g = this.pickupMeshes.get(p.id);
      if (!g) {
        g = buildPickup3D(p.type, this.textures.contactShadow);
        this.pickupMeshes.set(p.id, g);
        this.scene.add(g);
      }
      const pos = arenaToWorld(p.x, p.y, 0);
      g.position.set(pos.x, 0, pos.z);
      const spinner = g.getObjectByName('spinner');
      if (spinner) {
        spinner.rotation.y = nowSec * 3.6 + p.id;
        spinner.position.y = 0.8 + Math.sin(nowSec * 5 + p.id) * 0.12;
      }
    }

    for (const [id, g] of this.pickupMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.pickupMeshes.delete(id);
      }
    }
  }

  private syncDuelObstacles(obstacles: ArenaObstacle[], nowSec: number): void {
    const activeIds = new Set<string>();
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const key = `${obs.kind}:${Math.round(obs.x)}:${Math.round(obs.y)}:${i}`;
      activeIds.add(key);
      let g = this.obstacleMeshes.get(key);
      if (!g) {
        if (obs.shape === 'rect') {
          g = buildRectObstacle3D(obs);
        } else {
          const color = obs.kind === 'tree' ? '#2dd4bf' : '#a855f7';
          g = buildObstacle3D(obs.radius ?? 36, color, this.textures.contactShadow);
        }
        this.obstacleMeshes.set(key, g);
        this.scene.add(g);
      }
      const pos = arenaToWorld(obs.x, obs.y, 0);
      g.position.set(pos.x, 0, pos.z);
      if (obs.kind === 'tree') {
        g.rotation.y = Math.sin(nowSec * 0.8 + i) * 0.04;
      }
    }

    for (const [key, g] of this.obstacleMeshes.entries()) {
      if (!activeIds.has(key)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.obstacleMeshes.delete(key);
      }
    }
  }

  private syncDuelWalls(walls: DuelTacticalWall[], nowSec: number): void {
    const activeIds = new Set<string>();
    for (const w of walls) {
      if (w.hp <= 0) continue;
      activeIds.add(w.id);
      let entry = this.wallMeshes.get(w.id);
      if (!entry) {
        const wLen = Math.max(1.5, w.halfWidth * 2 * WORLD_SCALE);
        const group = new THREE.Group();
        const fillMat = new THREE.MeshBasicMaterial({
          color: w.color || '#00f3ff',
          map: this.textures.shieldHex,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const shieldPlate = new THREE.Mesh(new THREE.BoxGeometry(wLen, 2.5, 0.35), fillMat);
        shieldPlate.position.y = 1.3;
        group.add(shieldPlate);

        const frameMat = new THREE.MeshBasicMaterial({
          color: w.color || '#00f3ff',
        });
        const baseBar = new THREE.Mesh(new THREE.BoxGeometry(wLen + 0.2, 0.25, 0.55), frameMat);
        baseBar.position.y = 0.14;
        group.add(baseBar);
        const topBar = baseBar.clone();
        topBar.position.y = 2.6;
        group.add(topBar);

        entry = { group, fillMat, frameMat };
        this.wallMeshes.set(w.id, entry);
        this.scene.add(group);
      }

      const pos = arenaToWorld(w.x, w.y, 0);
      entry.group.position.set(pos.x, 0, pos.z);
      entry.group.rotation.y = -(w.angle + Math.PI / 2);
      const pulse = 0.72 + 0.28 * Math.sin(nowSec * 5 + w.x * 0.02);
      const hpRatio = Math.max(0.15, w.hp / Math.max(1, w.maxHp));
      if (w.hitFlash > 0.1) {
        entry.frameMat.color.setHex(0xffffff);
        entry.fillMat.opacity = 0.75;
      } else {
        entry.frameMat.color.set(w.color || '#00f3ff');
        entry.fillMat.opacity = 0.38 * hpRatio * pulse;
      }
    }

    for (const [id, entry] of this.wallMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        disposeObject3D(entry.group);
        this.wallMeshes.delete(id);
      }
    }
  }

  private syncDrones(input: RenderFrame3DInput, nowSec: number): void {
    // Store companion
    if (input.companionDrone) {
      const c = input.companionDrone;
      const key = `${c.id}:${c.color}`;
      if (!this.companionMesh || this.companionMesh.key !== key) {
        if (this.companionMesh) {
          this.scene.remove(this.companionMesh.group);
          disposeObject3D(this.companionMesh.group);
        }
        const g = buildDrone3D(c.color);
        this.companionMesh = { group: g, key };
        this.scene.add(g);
      }
      const pos = arenaToWorld(c.x, c.y, COMBAT_PLANE_Y + 0.35 + Math.sin(nowSec * 5) * 0.12);
      this.companionMesh.group.position.copy(pos);
      this.companionMesh.group.rotation.y = -c.angle;
      this.companionMesh.group.visible = true;
    } else if (this.companionMesh) {
      this.companionMesh.group.visible = false;
    }

    // Wingman drones
    while (this.wingmanMeshes.length < input.wingmen.length) {
      const wg = buildDrone3D('#00f3ff');
      this.wingmanMeshes.push(wg);
      this.scene.add(wg);
    }
    for (let i = 0; i < this.wingmanMeshes.length; i++) {
      const wg = this.wingmanMeshes[i];
      if (i < input.wingmen.length) {
        const w = input.wingmen[i];
        const pos = arenaToWorld(w.x, w.y, COMBAT_PLANE_Y + 0.3 + Math.sin(nowSec * 6 + i) * 0.1);
        wg.position.copy(pos);
        wg.rotation.y = -w.angle;
        wg.visible = true;
      } else {
        wg.visible = false;
      }
    }
  }

  private syncShockwaves(shockwaves: RenderFrame3DInput['finisherShockwaves']): void {
    for (let i = 0; i < this.shockwavePool.length; i++) {
      const item = this.shockwavePool[i];
      if (i >= shockwaves.length) {
        item.ring.visible = false;
        item.dome.visible = false;
        continue;
      }
      const sw = shockwaves[i];
      const progress = Math.max(0, Math.min(1, 1 - sw.life / Math.max(0.01, sw.maxLife)));
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const radius3 = Math.max(0.8, sw.maxRadius * easeOut * WORLD_SCALE);
      const alpha = Math.max(0, 1 - progress);
      const pos = arenaToWorld(sw.x, sw.y, 0.15);

      item.ring.visible = true;
      item.ring.position.set(pos.x, 0.16, pos.z);
      item.ring.scale.setScalar(radius3);
      (item.ring.material as THREE.MeshBasicMaterial).color.set(sw.color);
      (item.ring.material as THREE.MeshBasicMaterial).opacity = alpha * 0.9;

      item.dome.visible = true;
      item.dome.position.set(pos.x, 0.15, pos.z);
      item.dome.scale.set(radius3 * 0.85, radius3 * 0.36, radius3 * 0.85);
      (item.dome.material as THREE.MeshBasicMaterial).color.set(sw.secondaryColor);
      (item.dome.material as THREE.MeshBasicMaterial).opacity = alpha * 0.25;
    }
  }

  private syncCyberStormAndArcs(input: RenderFrame3DInput, nowSec: number): void {
    // Wind Zone Rings
    const zones: WindZone[] = input.cyberStorm.phase === 'storm' ? input.cyberStorm.windZones : [];
    for (let i = 0; i < this.windZoneRings.length; i++) {
      const mesh = this.windZoneRings[i];
      if (i < zones.length) {
        const wz = zones[i];
        const pos = arenaToWorld(wz.x, wz.y, 0.12);
        mesh.visible = true;
        mesh.position.set(pos.x, 0.12, pos.z);
        mesh.scale.setScalar(wz.radius * WORLD_SCALE);
        mesh.rotation.y = nowSec * 1.8 * (i % 2 === 0 ? 1 : -1);
      } else {
        mesh.visible = false;
      }
    }

    // Rebuild lightweight line segments only when active electric arcs or lightning bolts exist
    while (this.arcLinesGroup.children.length > 0) {
      const child = this.arcLinesGroup.children.pop()!;
      disposeObject3D(child);
    }

    for (const arc of input.electricArcs) {
      if (arc.points.length < 2) continue;
      const pts = arc.points.map((pt) => arenaToWorld(pt.x, pt.y, COMBAT_PLANE_Y));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: arc.color || '#fde047',
        transparent: true,
        opacity: Math.max(0.2, arc.life / Math.max(0.01, arc.maxLife)),
      });
      this.arcLinesGroup.add(new THREE.Line(geo, mat));
    }

    if (input.cyberStorm.phase === 'storm') {
      for (const bolt of input.cyberStorm.lightningBolts) {
        if (bolt.points.length < 2) continue;
        const pts = bolt.points.map((pt, idx) =>
          arenaToWorld(pt.x, pt.y, COMBAT_PLANE_Y + (bolt.points.length - idx) * 0.9)
        );
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: bolt.color || '#67e8f9',
          transparent: true,
          opacity: Math.max(0.2, bolt.life / Math.max(0.01, bolt.maxLife)),
        });
        this.arcLinesGroup.add(new THREE.Line(geo, mat));
      }
    }
  }

  private syncPlayerTrails(input: RenderFrame3DInput): void {
    let count = 0;

    const emitRibbon = (
      trail: Array<{ x: number; y: number; angle?: number }>,
      color: string
    ) => {
      if (trail.length < 2) return;
      this._color.set(color);
      for (let i = 0; i < trail.length - 1 && count < this.maxTrailInstances; i++) {
        const tA = trail[i];
        const tB = trail[i + 1];
        const pA = arenaToWorld(tA.x, tA.y, COMBAT_PLANE_Y);
        const pB = arenaToWorld(tB.x, tB.y, COMBAT_PLANE_Y);
        const segLen = Math.hypot(pB.x - pA.x, pB.z - pA.z);
        if (segLen < 0.04 || segLen > 6.5) continue;
        const fade = Math.max(0.15, 1 - i / trail.length);
        const ang = Math.atan2(pB.z - pA.z, pB.x - pA.x);

        this._dummy.position.set((pA.x + pB.x) * 0.5, COMBAT_PLANE_Y - 0.04, (pA.z + pB.z) * 0.5);
        this._dummy.rotation.set(0, -ang, 0);
        this._dummy.scale.set(Math.max(0.6, segLen * 1.45), fade, fade * 1.15);
        this._dummy.updateMatrix();
        this.trailInstanced.setMatrixAt(count, this._dummy.matrix);
        this.trailInstanced.setColorAt(count, this._color);
        count++;
      }
    };

    const heroTrail =
      input.playerTrail.length >= 2 ? input.playerTrail : this.soloTrailPoints;
    if (!input.isSpectator && !input.player.respawning && heroTrail.length >= 2) {
      emitRibbon(heroTrail, input.player.neonSkin?.primaryNeon || '#00f3ff');
    }
    if (input.isDuelMode) {
      for (const a of input.duelActors) {
        if (a.trail.length >= 2) emitRibbon(a.trail, a.color || '#ff0077');
      }
    }

    this.trailInstanced.count = count;
    this.trailInstanced.instanceMatrix.needsUpdate = true;
    if (this.trailInstanced.instanceColor) this.trailInstanced.instanceColor.needsUpdate = true;
  }

  /**
   * Projects screen pointer coordinates onto the Y=COMBAT_PLANE_Y horizontal combat plane
   * so aiming in 3D chase/action/overhead perspective stays pixel-accurate everywhere.
   */
  public screenToArenaWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this._ndc.x = ((clientX - rect.left) / w) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / h) * 2 + 1;

    this._raycaster.setFromCamera(this._ndc, this.camera);
    if (this._raycaster.ray.intersectPlane(this._combatPlane, this._rayHit)) {
      const arena = worldToArena(this._rayHit.x, this._rayHit.z);
      return {
        x: Math.max(0, Math.min(ARENA_WIDTH, arena.x)),
        y: Math.max(0, Math.min(ARENA_HEIGHT, arena.y)),
      };
    }

    // Fallback when looking nearly parallel to horizon
    const scale = computeViewportCameraScale(w, h);
    return {
      x: HALF_W + ((clientX - rect.left) - w * 0.5) / scale,
      y: HALF_H + ((clientY - rect.top) - h * 0.5) / scale,
    };
  }

  /**
   * Projects an arena world coordinate (wx, wy) + 3D height offset into 2D CSS pixel coordinates
   * for crisp projected floating combat numbers and duel tags. Returns null when behind camera.
   */
  public projectToScreen(
    wx: number,
    wy: number,
    heightY: number = COMBAT_PLANE_Y + 1.1
  ): { x: number; y: number } | null {
    this._projVec.set((wx - HALF_W) * WORLD_SCALE, heightY, (wy - HALF_H) * WORLD_SCALE);
    this._projVec.project(this.camera);
    if (this._projVec.z < -1 || this._projVec.z > 1) return null;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * this.viewWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * this.viewHeight,
    };
  }

  /**
   * Paces software WebGL (SwiftShader) frames via gl.fenceSync + small idle gap
   * so headless browsers remain snappy and responsive for screenshots/tests.
   */
  public afterDraw(cb: () => void): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      requestAnimationFrame(cb);
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.clientWaitSync(sync, 0, 0) : gl.ALREADY_SIGNALED;
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          if (sync) gl.deleteSync(sync);
          setTimeout(cb, 32);
        } else {
          setTimeout(poll, 16);
        }
      };
      setTimeout(poll, 16);
    } else {
      setTimeout(cb, 45);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();

    disposeObject3D(this.scene);

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}

function buildRectObstacle3D(obs: ArenaObstacle): THREE.Group {
  const g = new THREE.Group();
  const w3 = Math.max(1.2, (obs.w ?? 80) * WORLD_SCALE);
  const d3 = Math.max(1.2, (obs.h ?? 58) * WORLD_SCALE);
  const h3 = obs.kind === 'crate' ? 1.85 : 2.5;

  const baseMat = new THREE.MeshStandardMaterial({
    color: obs.kind === 'crate' ? 0x5c3a21 : 0x334155,
    roughness: 0.72,
    metalness: obs.kind === 'crate' ? 0.25 : 0.65,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w3, h3, d3), baseMat);
  body.position.y = h3 * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Frost ice crust cap
  const frostMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.3,
    metalness: 0.1,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.2,
  });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w3 + 0.14, 0.24, d3 + 0.14), frostMat);
  cap.position.y = h3 + 0.1;
  g.add(cap);

  // Neon conduit band on bunker walls
  if (obs.kind !== 'crate') {
    const neonBand = new THREE.Mesh(
      new THREE.BoxGeometry(w3 + 0.08, 0.18, d3 + 0.08),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    neonBand.position.y = 0.65;
    g.add(neonBand);
  }

  return g;
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) m?.dispose?.();
    } else if (mat && typeof mat.dispose === 'function') {
      mat.dispose();
    }
  });
}
