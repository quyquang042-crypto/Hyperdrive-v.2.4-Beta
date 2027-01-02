import * as THREE from 'three';

function createTurntableTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grad.addColorStop(0, '#16202f');
    grad.addColorStop(0.55, '#0f1622');
    grad.addColorStop(0.86, '#141e2e');
    grad.addColorStop(0.96, '#0b111b');
    grad.addColorStop(1, '#080c14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1.5;
    for (let ring = 0.22; ring <= 0.88; ring += 0.11) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 224, 255, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.91, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const major = i % 4 === 0;
      const inner = major ? r * 0.81 : r * 0.855;
      const outer = r * 0.895;
      ctx.strokeStyle = major ? 'rgba(0, 229, 255, 0.55)' : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = major ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 3;
    for (let q = 0; q < 2; q++) {
      const start = q * Math.PI + 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.945, start, start + 0.72);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, cy);
    ctx.lineTo(cx + r * 0.55, cy);
    ctx.moveTo(cx, cy - r * 0.55);
    ctx.lineTo(cx, cy + r * 0.55);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.72);
    ctx.lineTo(cx - 10, cy - r * 0.65);
    ctx.lineTo(cx + 10, cy - r * 0.65);
    ctx.closePath();
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0a1019';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        const shade = ((x / 64 + y / 64) % 2) * 3;
        ctx.fillStyle = `rgb(${11 + shade}, ${17 + shade}, ${27 + shade})`;
        ctx.fillRect(x + 1, y + 1, 62, 62);
      }
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = 4;
  return tex;
}

function createWallTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#070c14');
    grad.addColorStop(0.28, '#0c1421');
    grad.addColorStop(0.65, '#0b121e');
    grad.addColorStop(1, '#060a11');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle frosted architectural glass bays
    const bays = 12;
    const bayW = w / bays;
    for (let i = 0; i < bays; i++) {
      const bx = i * bayW;
      const gBay = ctx.createLinearGradient(bx + 10, 40, bx + bayW - 10, h - 42);
      gBay.addColorStop(0, 'rgba(30, 58, 95, 0.22)');
      gBay.addColorStop(0.5, 'rgba(15, 28, 46, 0.14)');
      gBay.addColorStop(1, 'rgba(12, 22, 36, 0.06)');
      ctx.fillStyle = gBay;
      ctx.fillRect(bx + 10, 44, bayW - 20, h - 92);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 10, 44, bayW - 20, h - 92);
    }

    // Horizontal cyan architectural accent line
    ctx.fillStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.fillRect(0, 40, w, 2);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.28)';
    ctx.fillRect(0, h - 44, w, 2);

    // Subtle orange studio accent bars on opposite sides
    ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.fillRect(bayW * 2.2, h - 46, bayW * 1.6, 3);
    ctx.fillRect(bayW * 8.2, h - 46, bayW * 1.6, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createGlowDiscTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, cx * 0.55, cx, cx, cx);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0)');
    grad.addColorStop(0.68, 'rgba(0, 229, 255, 0.42)');
    grad.addColorStop(0.84, 'rgba(0, 229, 255, 0.16)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GarageShowroom {
  public readonly root = new THREE.Group();
  private readonly turntableGroup = new THREE.Group();
  private readonly ledRingMat: THREE.MeshBasicMaterial;
  private readonly orangeAccentMat: THREE.MeshBasicMaterial;
  private readonly scanRingMesh: THREE.Mesh;
  private readonly scanRingMat: THREE.MeshBasicMaterial;
  private readonly glowDiscMesh: THREE.Mesh;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private platformScale = 1.0;
  private targetPlatformScale = 1.0;
  private turntableYaw = 0;
  private transitionTimer = 0;
  private readonly transitionDuration = 0.52;
  private pulseClock = 0;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.root.name = 'GarageShowroom';
    this.root.visible = false;

    const turntableTex = createTurntableTexture();
    const floorTex = createFloorTexture();
    const wallTex = createWallTexture();
    const glowTex = createGlowDiscTexture();
    this.disposables.push(turntableTex, floorTex, wallTex, glowTex);

    // 1. Studio Lighting Rig (scoped strictly to GarageShowroom root)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0b1220, 1.15);
    hemi.position.set(0, 14, 0);
    this.root.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.25);
    keyLight.position.set(12, 16, 11);
    this.root.add(keyLight);

    const rimCyan = new THREE.DirectionalLight(0x38e8ff, 1.65);
    rimCyan.position.set(-14, 8, -12);
    this.root.add(rimCyan);

    const fillLeft = new THREE.DirectionalLight(0xcbd5e1, 0.85);
    fillLeft.position.set(-11, 6, 10);
    this.root.add(fillLeft);

    if (!isSoftwareGl) {
      const orangeAccent = new THREE.PointLight(0xff8a1f, 22, 34, 1.4);
      orangeAccent.position.set(10.5, 2.6, -9.5);
      this.root.add(orangeAccent);

      const overheadSoftbox = new THREE.PointLight(0xe0f2fe, 18, 28, 1.35);
      overheadSoftbox.position.set(0, 7.6, 0);
      this.root.add(overheadSoftbox);
    }

    // 2. Main Showroom Polished Concrete / Metallic Floor
    const floorGeo = new THREE.CircleGeometry(42, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.42,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.32;
    this.root.add(floor);
    this.disposables.push(floorGeo, floorMat);

    // Subtle radial ambient cyan floor glow under platform
    const glowGeo = new THREE.PlaneGeometry(17.5, 17.5);
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.glowDiscMesh = new THREE.Mesh(glowGeo, glowMat);
    this.glowDiscMesh.rotation.x = -Math.PI / 2;
    this.glowDiscMesh.position.y = -0.305;
    this.root.add(this.glowDiscMesh);
    this.disposables.push(glowGeo, glowMat);

    // 3. Rotating Circular Metallic Display Platform (Turntable)
    this.turntableGroup.position.y = -0.025;
    this.root.add(this.turntableGroup);

    const deckTopGeo = new THREE.CylinderGeometry(5.15, 5.38, 0.2, 56);
    const deckSideMat = new THREE.MeshStandardMaterial({
      color: 0x161f2d,
      roughness: 0.3,
      metalness: 0.82,
    });
    const deckTopMat = new THREE.MeshStandardMaterial({
      map: turntableTex,
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.58,
    });
    const deckMesh = new THREE.Mesh(deckTopGeo, [deckSideMat, deckTopMat, deckSideMat]);
    deckMesh.position.y = -0.1;
    this.turntableGroup.add(deckMesh);
    this.disposables.push(deckTopGeo, deckSideMat, deckTopMat);

    const lowerBaseGeo = new THREE.CylinderGeometry(5.62, 5.88, 0.12, 56);
    const lowerBaseMat = new THREE.MeshStandardMaterial({
      color: 0x0b1018,
      roughness: 0.38,
      metalness: 0.8,
    });
    const lowerBase = new THREE.Mesh(lowerBaseGeo, lowerBaseMat);
    lowerBase.position.y = -0.24;
    this.turntableGroup.add(lowerBase);
    this.disposables.push(lowerBaseGeo, lowerBaseMat);

    const ledRingGeo = new THREE.TorusGeometry(5.38, 0.042, 8, 64);
    this.ledRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.92,
    });
    const ledRing = new THREE.Mesh(ledRingGeo, this.ledRingMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = -0.025;
    this.turntableGroup.add(ledRing);
    this.disposables.push(ledRingGeo, this.ledRingMat);

    const lowerLedGeo = new THREE.TorusGeometry(5.78, 0.032, 8, 64);
    const lowerLedMat = new THREE.MeshBasicMaterial({
      color: 0x00b8d9,
      transparent: true,
      opacity: 0.55,
    });
    const lowerLed = new THREE.Mesh(lowerLedGeo, lowerLedMat);
    lowerLed.rotation.x = Math.PI / 2;
    lowerLed.position.y = -0.245;
    this.turntableGroup.add(lowerLed);
    this.disposables.push(lowerLedGeo, lowerLedMat);

    // Subtle secondary orange accent arcs on turntable perimeter
    const arcGeo = new THREE.TorusGeometry(5.52, 0.028, 6, 20, Math.PI * 0.24);
    this.orangeAccentMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
    });
    const arcA = new THREE.Mesh(arcGeo, this.orangeAccentMat);
    arcA.rotation.x = Math.PI / 2;
    arcA.rotation.z = 0.4;
    arcA.position.y = -0.16;
    this.turntableGroup.add(arcA);

    const arcB = new THREE.Mesh(arcGeo, this.orangeAccentMat);
    arcB.rotation.x = Math.PI / 2;
    arcB.rotation.z = Math.PI + 0.4;
    arcB.position.y = -0.16;
    this.turntableGroup.add(arcB);
    this.disposables.push(arcGeo, this.orangeAccentMat);

    // Expanding scan ring triggered when switching vehicles
    const scanGeo = new THREE.RingGeometry(0.92, 1.0, 48);
    this.scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x67f3ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.scanRingMesh = new THREE.Mesh(scanGeo, this.scanRingMat);
    this.scanRingMesh.rotation.x = -Math.PI / 2;
    this.scanRingMesh.position.y = 0.04;
    this.scanRingMesh.visible = false;
    this.root.add(this.scanRingMesh);
    this.disposables.push(scanGeo, this.scanRingMat);

    // 4. Curved Futuristic Enclosure Wall
    const wallGeo = new THREE.CylinderGeometry(33, 33, 14.5, 36, 1, true);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      side: THREE.BackSide,
      roughness: 0.65,
      metalness: 0.25,
    });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.y = 6.9;
    this.root.add(wallMesh);
    this.disposables.push(wallGeo, wallMat);

    // Dark ceiling enclosure disc
    const ceilGeo = new THREE.CircleGeometry(33.2, 36);
    const ceilMat = new THREE.MeshBasicMaterial({ color: 0x050911 });
    const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.y = 14.0;
    this.root.add(ceilMesh);
    this.disposables.push(ceilGeo, ceilMat);

    // 5. Architectural Columns + Vertical LED Strips (Instanced for low draw calls)
    const pillarCount = 12;
    const pillarGeo = new THREE.BoxGeometry(0.95, 14.2, 0.72);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x111926,
      roughness: 0.42,
      metalness: 0.78,
    });
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);

    const stripGeo = new THREE.BoxGeometry(0.09, 10.6, 0.06);
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.72,
    });
    const stripInst = new THREE.InstancedMesh(stripGeo, stripMat, pillarCount);

    const orangeStripGeo = new THREE.BoxGeometry(2.6, 0.14, 0.14);
    const orangeStripMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    const dummy = new THREE.Object3D();
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2;
      const rx = Math.sin(angle) * 31.8;
      const rz = Math.cos(angle) * 31.8;
      dummy.position.set(rx, 6.8, rz);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      const srx = Math.sin(angle) * 31.35;
      const srz = Math.cos(angle) * 31.35;
      dummy.position.set(srx, 6.6, srz);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      stripInst.setMatrixAt(i, dummy.matrix);
    }
    pillarInst.instanceMatrix.needsUpdate = true;
    stripInst.instanceMatrix.needsUpdate = true;
    this.root.add(pillarInst, stripInst);
    this.disposables.push(pillarGeo, pillarMat, stripGeo, stripMat);

    // Pair of restrained orange accent floor plinth headers
    for (const ang of [Math.PI * 0.72, -Math.PI * 0.72]) {
      const bar = new THREE.Mesh(orangeStripGeo, orangeStripMat);
      bar.position.set(Math.sin(ang) * 31.2, 0.12, Math.cos(ang) * 31.2);
      bar.rotation.y = ang;
      this.root.add(bar);
    }
    this.disposables.push(orangeStripGeo, orangeStripMat);

    // 6. Overhead Studio Light Halo Ring & Geometric Truss Lightboxes
    const haloFrameGeo = new THREE.TorusGeometry(9.2, 0.24, 8, 48);
    const haloFrameMat = new THREE.MeshStandardMaterial({
      color: 0x162030,
      roughness: 0.35,
      metalness: 0.85,
    });
    const haloFrame = new THREE.Mesh(haloFrameGeo, haloFrameMat);
    haloFrame.rotation.x = Math.PI / 2;
    haloFrame.position.y = 8.45;
    this.root.add(haloFrame);
    this.disposables.push(haloFrameGeo, haloFrameMat);

    const haloLightGeo = new THREE.TorusGeometry(8.95, 0.13, 8, 56);
    const haloLightMat = new THREE.MeshBasicMaterial({ color: 0xecfeff });
    const haloLight = new THREE.Mesh(haloLightGeo, haloLightMat);
    haloLight.rotation.x = Math.PI / 2;
    haloLight.position.y = 8.32;
    this.root.add(haloLight);
    this.disposables.push(haloLightGeo, haloLightMat);

    const innerCyanHaloGeo = new THREE.TorusGeometry(5.6, 0.06, 6, 48);
    const innerCyanHaloMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.78,
    });
    const innerCyanHalo = new THREE.Mesh(innerCyanHaloGeo, innerCyanHaloMat);
    innerCyanHalo.rotation.x = Math.PI / 2;
    innerCyanHalo.position.y = 8.55;
    this.root.add(innerCyanHalo);
    this.disposables.push(innerCyanHaloGeo, innerCyanHaloMat);

    const beamGeo = new THREE.BoxGeometry(11.4, 0.12, 0.42);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const beamA = new THREE.Mesh(beamGeo, beamMat);
    beamA.position.set(0, 8.65, 0);
    beamA.rotation.y = Math.PI / 4;
    this.root.add(beamA);

    const beamB = new THREE.Mesh(beamGeo, beamMat);
    beamB.position.set(0, 8.65, 0);
    beamB.rotation.y = -Math.PI / 4;
    this.root.add(beamB);
    this.disposables.push(beamGeo, beamMat);

    scene.add(this.root);
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
    if (visible) {
      this.triggerSwitchTransition();
    }
  }

  public triggerSwitchTransition(): void {
    this.transitionTimer = this.transitionDuration;
  }

  public getTurntableYaw(): number {
    return this.turntableYaw;
  }

  public resetTurntableYaw(): void {
    this.turntableYaw = 0;
    this.turntableGroup.rotation.y = 0;
  }

  public update(
    dt: number,
    originX: number,
    originY: number,
    originZ: number,
    autoRotate: boolean,
    platformScale = 1.0,
  ): { revealScale: number; revealLiftY: number } {
    this.root.position.set(originX, originY, originZ);
    this.pulseClock += dt;

    if (autoRotate) {
      this.turntableYaw += dt * 0.28;
    }
    this.turntableGroup.rotation.y = this.turntableYaw;

    this.targetPlatformScale = platformScale;
    this.platformScale = THREE.MathUtils.damp(this.platformScale, this.targetPlatformScale, 7.5, dt);
    this.turntableGroup.scale.set(this.platformScale, 1, this.platformScale);
    this.glowDiscMesh.scale.set(this.platformScale, this.platformScale, 1);

    // Subtle breathing on cyan rim LEDs
    const breathe = 0.84 + Math.sin(this.pulseClock * 1.6) * 0.1;
    let boost = 0;
    let revealScale = 1.0;
    let revealLiftY = 0;

    if (this.transitionTimer > 0) {
      this.transitionTimer = Math.max(0, this.transitionTimer - dt);
      const t = 1 - this.transitionTimer / this.transitionDuration;
      const easeOut = 1 - Math.pow(1 - t, 3);
      boost = (1 - easeOut) * 0.35;
      revealScale = 0.94 + 0.06 * easeOut;
      revealLiftY = (1 - easeOut) * 0.14;

      this.scanRingMesh.visible = true;
      const ringRadius = (1.6 + easeOut * 5.8) * this.platformScale;
      this.scanRingMesh.scale.set(ringRadius, ringRadius, 1);
      this.scanRingMat.opacity = Math.max(0, (1 - t) * 0.85);
    } else {
      this.scanRingMesh.visible = false;
    }

    this.ledRingMat.opacity = Math.min(1, breathe + boost);
    this.orangeAccentMat.opacity = Math.min(1, 0.72 + Math.sin(this.pulseClock * 1.2) * 0.1 + boost);

    return { revealScale, revealLiftY };
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
