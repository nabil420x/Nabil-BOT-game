import * as THREE from 'three';

export interface RendererCapabilitiesProfile {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}

/**
 * Detects CPU/software WebGL backends (SwiftShader, llvmpipe, WARP) from the
 * GPU renderer string rather than user agent so GPU vs headless verification
 * keep identical scene geometry, UI, and game logic while scaling cost cleanly.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  outerGridColor: THREE.CanvasTexture;
  skylineFacade: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  shieldHex: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  // 1. High-Tech Cyber Combat Deck Albedo (512x512 tiled armor plates + conduits)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext('2d')!;

  fctx.fillStyle = '#040812';
  fctx.fillRect(0, 0, 512, 512);

  // Subtle alternating brushed obsidian titanium armor plates
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const idx = (x / 64 + y / 64) % 3;
      fctx.fillStyle = idx === 0 ? '#070e1d' : idx === 1 ? '#050a16' : '#060c1a';
      fctx.fillRect(x + 2, y + 2, 60, 60);

      // Diagonal beveled corner notch detail on alternate plates
      if ((x / 64 + y / 64) % 2 === 0) {
        fctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
        fctx.lineWidth = 1;
        fctx.strokeRect(x + 7, y + 7, 50, 50);
      }
    }
  }

  // Fine tactical circuit grid lines
  fctx.strokeStyle = 'rgba(0, 243, 255, 0.11)';
  fctx.lineWidth = 1.25;
  for (let i = 0; i <= 512; i += 64) {
    fctx.beginPath();
    fctx.moveTo(i, 0);
    fctx.lineTo(i, 512);
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(0, i);
    fctx.lineTo(512, i);
    fctx.stroke();
  }

  // Major glowing sector seam + corner rivets + cross-brace conduits
  fctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  fctx.lineWidth = 3;
  fctx.strokeRect(1.5, 1.5, 509, 509);

  fctx.fillStyle = 'rgba(0, 243, 255, 0.5)';
  const dots = [
    [14, 14], [498, 14], [14, 498], [498, 498],
    [256, 14], [256, 498], [14, 256], [498, 256],
    [256, 256],
  ];
  for (const [dx, dy] of dots) {
    fctx.beginPath();
    fctx.arc(dx, dy, 3.0, 0, Math.PI * 2);
    fctx.fill();
  }

  // Trace data conduits inside the deck plate
  fctx.strokeStyle = 'rgba(168, 85, 247, 0.2)';
  fctx.lineWidth = 2.0;
  fctx.beginPath();
  fctx.moveTo(64, 192);
  fctx.lineTo(192, 192);
  fctx.lineTo(256, 256);
  fctx.lineTo(384, 256);
  fctx.moveTo(128, 384);
  fctx.lineTo(256, 384);
  fctx.lineTo(320, 320);
  fctx.moveTo(384, 128);
  fctx.lineTo(320, 192);
  fctx.stroke();

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(11, 8);
  floorColor.anisotropy = maxAnisotropy;

  // 2. Linear Bump/Relief Map + Calibrated Roughness Map for Deck Contrast
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#969696';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#242424';
  bctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i);
    bctx.lineTo(256, i);
    bctx.stroke();
  }
  const floorBump = new THREE.CanvasTexture(bumpCanvas);
  floorBump.colorSpace = THREE.NoColorSpace;
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(11, 8);
  floorBump.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;
  // Matte armor tiles (0.76) with glossy recessed metallic seams (0.28)
  rctx.fillStyle = '#c2c2c2';
  rctx.fillRect(0, 0, 256, 256);
  rctx.strokeStyle = '#484848';
  rctx.lineWidth = 6;
  for (let i = 0; i <= 256; i += 64) {
    rctx.beginPath();
    rctx.moveTo(i, 0);
    rctx.lineTo(i, 256);
    rctx.stroke();
    rctx.beginPath();
    rctx.moveTo(0, i);
    rctx.lineTo(256, i);
    rctx.stroke();
  }
  const floorRoughness = new THREE.CanvasTexture(roughCanvas);
  floorRoughness.colorSpace = THREE.NoColorSpace;
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(11, 8);
  floorRoughness.anisotropy = maxAnisotropy;

  // 3. Outer Metropolis Horizon Grid
  const outerCanvas = document.createElement('canvas');
  outerCanvas.width = 256;
  outerCanvas.height = 256;
  const octx = outerCanvas.getContext('2d')!;
  octx.fillStyle = '#02050b';
  octx.fillRect(0, 0, 256, 256);
  octx.strokeStyle = 'rgba(0, 243, 255, 0.14)';
  octx.lineWidth = 2;
  octx.strokeRect(1, 1, 254, 254);
  octx.strokeStyle = 'rgba(168, 85, 247, 0.1)';
  octx.lineWidth = 1;
  octx.beginPath();
  octx.moveTo(128, 0);
  octx.lineTo(128, 256);
  octx.moveTo(0, 128);
  octx.lineTo(256, 128);
  octx.stroke();

  const outerGridColor = new THREE.CanvasTexture(outerCanvas);
  outerGridColor.colorSpace = THREE.SRGBColorSpace;
  outerGridColor.wrapS = THREE.RepeatWrapping;
  outerGridColor.wrapT = THREE.RepeatWrapping;
  outerGridColor.repeat.set(40, 40);
  outerGridColor.anisotropy = maxAnisotropy;

  // 4. Sleek Architectural Cyber Skyscraper Window Facade (coherent horizontal office slits + neon accent strips)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 256;
  skyCanvas.height = 512;
  const kctx = skyCanvas.getContext('2d')!;
  kctx.fillStyle = '#040812';
  kctx.fillRect(0, 0, 256, 512);

  // Structural dark steel vertical mullions & horizontal floor ledges
  kctx.fillStyle = '#0b1322';
  for (let x = 0; x < 256; x += 48) {
    kctx.fillRect(x, 0, 8, 512);
  }
  for (let y = 0; y < 512; y += 24) {
    kctx.fillRect(0, y, 256, 5);
  }

  // Cohesive cyan/ice-blue illuminated office window strips (sparse & architectural, never noisy confetti)
  const palette = ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc'];
  for (let row = 9; row < 504; row += 24) {
    const floorIdx = Math.floor(row / 24);
    const isNeonTrimFloor = floorIdx % 7 === 0;
    if (isNeonTrimFloor) {
      kctx.fillStyle = floorIdx % 14 === 0 ? '#a855f7' : '#22d3ee';
      kctx.globalAlpha = 0.68;
      kctx.fillRect(8, row - 2, 240, 3);
      continue;
    }
    for (let col = 12; col < 244; col += 24) {
      const hash = ((row * 31 + col * 19) % 100);
      if (hash < 32) {
        kctx.fillStyle = palette[(floorIdx + col) % palette.length];
        kctx.globalAlpha = hash < 9 ? 0.85 : 0.34;
        kctx.fillRect(col, row, 18, 6);
      }
    }
  }
  kctx.globalAlpha = 1;
  const skylineFacade = new THREE.CanvasTexture(skyCanvas);
  skylineFacade.colorSpace = THREE.SRGBColorSpace;
  skylineFacade.wrapS = THREE.RepeatWrapping;
  skylineFacade.wrapT = THREE.RepeatWrapping;
  skylineFacade.repeat.set(1, 2);
  skylineFacade.anisotropy = maxAnisotropy;

  // 5. Radial Contact Shadow Disc (soft ambient grounding beneath actors/props)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 6. Hexagonal Energy Barrier Pattern Texture
  const hexCanvas = document.createElement('canvas');
  hexCanvas.width = 256;
  hexCanvas.height = 256;
  const hctx = hexCanvas.getContext('2d')!;
  hctx.clearRect(0, 0, 256, 256);
  hctx.strokeStyle = 'rgba(103, 232, 249, 0.9)';
  hctx.lineWidth = 2.2;
  const r = 24;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 8; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      hctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * (r * 0.92);
        const py = cy + Math.sin(a) * (r * 0.92);
        if (i === 0) hctx.moveTo(px, py);
        else hctx.lineTo(px, py);
      }
      hctx.closePath();
      hctx.stroke();
    }
  }
  const shieldHex = new THREE.CanvasTexture(hexCanvas);
  shieldHex.colorSpace = THREE.SRGBColorSpace;
  shieldHex.wrapS = THREE.RepeatWrapping;
  shieldHex.wrapT = THREE.RepeatWrapping;
  shieldHex.repeat.set(2, 2);

  return {
    floorColor,
    floorBump,
    floorRoughness,
    outerGridColor,
    skylineFacade,
    contactShadow,
    shieldHex,
    dispose: () => {
      floorColor.dispose();
      floorBump.dispose();
      floorRoughness.dispose();
      outerGridColor.dispose();
      skylineFacade.dispose();
      contactShadow.dispose();
      shieldHex.dispose();
    },
  };
}
