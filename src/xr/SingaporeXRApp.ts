import * as THREE from 'three';
import * as xb from 'xrblocks';

class SingaporeSpatialCompanion extends xb.Script {
  private group = new THREE.Group();
  private card!: xb.UICard;
  private statusText!: xb.UIText;
  private spinEnabled = true;

  init() {
    this.add(new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 2.2));
    const key = new THREE.DirectionalLight(0xffe4c4, 2.0);
    key.position.set(2, 3, 2);
    this.add(key);

    // Compact miniature Marina Bay Sands + Red Core beacon
    this.group.position.set(0, xb.user.height - 0.5, -xb.user.objectDistance);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.25 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xbe123c, emissiveIntensity: 0.5, roughness: 0.35 });

    [-0.14, 0, 0.14].forEach((x) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.05), towerMat);
      tower.position.set(x, 0.18, 0);
      this.group.add(tower);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.08), deckMat);
    deck.position.set(0.02, 0.37, 0);
    this.group.add(deck);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.04, 32), accentMat);
    plinth.position.set(0, -0.02, 0);
    this.group.add(plinth);
    this.group.xb = { manipulation: true };
    this.add(this.group);

    // Spatial UI Card via XR Blocks built-in UI
    this.card = new xb.UICard({ size: { width: 0.55 } });
    this.card.position.set(0, xb.user.height - 0.02, -xb.user.objectDistance - 0.05);
    const title = new xb.UIText({
      text: 'Singapore AI · XR Companion',
      style: { fontSize: 22, fontWeight: 'bold' },
    });
    this.statusText = new xb.UIText({
      text: 'ApexNova Games — Pinch or click to toggle rotation.',
      style: { fontSize: 14 },
    });
    const toggleBtn = new xb.UIButton({
      label: 'Toggle Rotation',
      onClick: () => {
        this.spinEnabled = !this.spinEnabled;
        this.statusText.text = this.spinEnabled ? 'Rotation active.' : 'Rotation paused.';
      },
    });
    this.card.add(title, this.statusText, toggleBtn);
    this.add(this.card);
  }

  update() {
    if (this.spinEnabled) {
      this.group.rotation.y += 0.01;
    }
  }
}

let xrBooted = false;

export async function launchWebXRCompanion() {
  if (xrBooted) return;
  xrBooted = true;
  xb.add(new SingaporeSpatialCompanion());
  await xb.init(new xb.Options());
}
