/**
 * Guru Cat v2 — procedural three.js Talking-Tom-style cat, tuned for "alive":
 *
 *   · MeshPhysicalMaterial with sheen → soft fur look, ACES tone mapping
 *   · real soft shadow under the body (shadow-mapped ground)
 *   · eyeballs whose pupils physically track your pointer + hemisphere
 *     eyelids that close for blinks and half-close when scolding
 *   · tabby stripes, inner ears, toe-split paws, chest fluff, whiskers
 *   · word-synced lip movement: the jaw pulses on real TTS word boundaries
 *     (pass mouthLevelRef and pump it from speech onBoundary)
 *   · squash-and-stretch on jumps, micro-motion noise so it is never still
 *   · Talking-Tom poke: click/tap the cat → squash reaction + onPoke()
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type AvatarState = 'idle' | 'talking' | 'listening' | 'thinking' | 'happy' | 'scold';

const FUR = 0x99a0ac;
const FUR_DARK = 0x6f7683;
const STRIPE = 0x5b6270;
const CREAM = 0xf7f3ea;
const PINK = 0xf0a8c4;
const IRIS = 0x46d98b;

/** Layered irrational-frequency sines ≈ cheap organic noise (never repeats visibly). */
const wob = (t: number, f = 1): number =>
  0.6 * Math.sin(t * 1.1 * f) + 0.3 * Math.sin(t * 2.71 * f + 1.7) + 0.1 * Math.sin(t * 4.33 * f + 4.2);

const lerp = (current: number, target: number, k: number): number =>
  current + (target - current) * k;

function furMaterial(color: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.95,
    sheen: 1,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(color).multiplyScalar(1.4),
  });
}

function capsule(radius: number, length: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 8, 24), material);
  mesh.castShadow = true;
  return mesh;
}

function ball(radius: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), material);
  mesh.castShadow = true;
  return mesh;
}

interface Eye {
  group: THREE.Group;
  iris: THREE.Group;
  lid: THREE.Mesh;
}

interface CatRig {
  root: THREE.Group;
  hips: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Group;
  jaw: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  eyeLeft: Eye;
  eyeRight: Eye;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  tailJoints: THREE.Group[];
}

function buildCat(): CatRig {
  const fur = furMaterial(FUR);
  const furDark = furMaterial(FUR_DARK);
  const stripeMat = furMaterial(STRIPE);
  const cream = furMaterial(CREAM);
  const pink = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.7 });

  const root = new THREE.Group();
  const hips = new THREE.Group(); // squash-and-stretch pivot
  root.add(hips);

  // --- Legs with toe-split feet
  for (const side of [-1, 1]) {
    const leg = capsule(0.27, 0.4, furDark);
    leg.position.set(side * 0.4, 0.52, 0);
    hips.add(leg);
    for (const toe of [-1, 0, 1]) {
      const toeBall = ball(0.115, cream);
      toeBall.scale.set(1, 0.75, 1.5);
      toeBall.position.set(side * 0.4 + toe * 0.13, 0.12, 0.3);
      hips.add(toeBall);
    }
    const heel = ball(0.2, cream);
    heel.scale.set(1.2, 0.7, 1.2);
    heel.position.set(side * 0.4, 0.14, 0.05);
    hips.add(heel);
  }

  // --- Body, belly, chest fluff, back stripes
  const body = capsule(0.8, 0.85, fur);
  body.position.y = 1.55;
  hips.add(body);

  const belly = ball(0.6, cream);
  belly.scale.set(0.85, 1.05, 0.5);
  belly.position.set(0, 1.42, 0.46);
  hips.add(belly);

  const fluff = ball(0.34, cream);
  fluff.scale.set(1.35, 0.6, 0.6);
  fluff.position.set(0, 2.12, 0.5);
  hips.add(fluff);

  for (let i = 0; i < 3; i += 1) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.72 - i * 0.06, 0.055, 10, 32, Math.PI * 0.7), stripeMat);
    stripe.rotation.set(Math.PI / 2 - 0.25, 0, Math.PI / 2 + Math.PI * 0.15);
    stripe.position.set(0, 1.85 - i * 0.32, -0.12);
    stripe.castShadow = false;
    hips.add(stripe);
  }

  // --- Arms (shoulder pivots) with three-toe paws
  const makeArm = (side: number): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.86, 2.02, 0.05);
    const arm = capsule(0.21, 0.5, fur);
    arm.position.y = -0.42;
    shoulder.add(arm);
    const paw = ball(0.22, cream);
    paw.scale.set(1, 0.9, 1.05);
    paw.position.y = -0.82;
    shoulder.add(paw);
    for (const toe of [-1, 0, 1]) {
      const toeBall = ball(0.085, cream);
      toeBall.position.set(toe * 0.11, -0.95, 0.08);
      shoulder.add(toeBall);
    }
    shoulder.rotation.z = side * 0.24;
    hips.add(shoulder);
    return shoulder;
  };
  const armLeft = makeArm(-1);
  const armRight = makeArm(1);

  // --- Tail: chained joints animated per-segment for a whip-like sway
  const tailJoints: THREE.Group[] = [];
  let tailParent: THREE.Object3D = hips;
  for (let i = 0; i < 4; i += 1) {
    const joint = new THREE.Group();
    joint.position.set(i === 0 ? 0.5 : 0, i === 0 ? 1.0 : 0.3, i === 0 ? -0.66 : 0);
    const segment = capsule(0.13 - i * 0.02, 0.22, i === 3 ? cream : furDark);
    segment.position.y = 0.16;
    joint.add(segment);
    tailParent.add(joint);
    tailParent = joint;
    tailJoints.push(joint);
  }

  // --- Head
  const head = new THREE.Group();
  head.position.y = 3.0;
  hips.add(head);

  const skull = ball(0.88, fur);
  skull.scale.set(1.12, 0.98, 0.94);
  head.add(skull);

  for (const side of [-1, 1]) {
    const cheek = ball(0.34, fur);
    cheek.position.set(side * 0.52, -0.28, 0.42);
    head.add(cheek);
  }

  // forehead stripes
  for (const offset of [-0.18, 0, 0.18]) {
    const stripe = ball(0.07, stripeMat);
    stripe.scale.set(0.8, 2.6, 0.8);
    stripe.position.set(offset, 0.72, 0.42);
    stripe.rotation.x = -0.5;
    head.add(stripe);
  }

  const muzzle = ball(0.44, cream);
  muzzle.scale.set(1.25, 0.78, 0.85);
  muzzle.position.set(0, -0.34, 0.6);
  head.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), pink);
  nose.scale.set(1.35, 0.85, 0.8);
  nose.position.set(0, -0.14, 1.0);
  head.add(nose);

  // Hinged jaw with inner mouth + tiny fang
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.56, 0.32);
  const jawMesh = ball(0.31, cream);
  jawMesh.scale.set(1.18, 0.55, 0.92);
  jawMesh.position.set(0, -0.09, 0.3);
  jaw.add(jawMesh);
  const mouthInner = ball(0.17, new THREE.MeshStandardMaterial({ color: 0xa63d58, roughness: 0.6 }));
  mouthInner.scale.set(1.15, 0.55, 0.7);
  mouthInner.position.set(0, 0.0, 0.32);
  jaw.add(mouthInner);
  const tongue = ball(0.09, pink);
  tongue.scale.set(1.2, 0.4, 1.3);
  tongue.position.set(0, -0.02, 0.42);
  jaw.add(tongue);
  head.add(jaw);

  // --- Eyes: eyeball + tracking iris group + hemisphere eyelid
  const makeEye = (side: number): Eye => {
    const group = new THREE.Group();
    group.position.set(side * 0.36, 0.14, 0.66);
    const white = ball(0.2, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 }));
    white.scale.z = 0.75;
    group.add(white);

    const iris = new THREE.Group();
    const irisMesh = ball(0.115, new THREE.MeshStandardMaterial({ color: IRIS, roughness: 0.25 }));
    irisMesh.scale.z = 0.45;
    irisMesh.position.z = 0.13;
    iris.add(irisMesh);
    const pupil = ball(0.055, new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.1 }));
    pupil.scale.z = 0.5;
    pupil.position.z = 0.185;
    iris.add(pupil);
    const glint = ball(0.022, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(0.045, 0.05, 0.21);
    iris.add(glint);
    group.add(iris);

    // Eyelid: fur-coloured half-shell that rotates down to close
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      furMaterial(FUR),
    );
    lid.scale.z = 0.8;
    lid.rotation.x = -1.35; // open (rotated back over the top)
    group.add(lid);

    head.add(group);
    return { group, iris, lid };
  };
  const eyeLeft = makeEye(-1);
  const eyeRight = makeEye(1);

  // --- Ears with pink inner
  const makeEar = (side: number): THREE.Group => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.56, 0.7, -0.05);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 24), fur);
    outer.castShadow = true;
    outer.position.y = 0.27;
    ear.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 24), pink);
    inner.position.set(0, 0.24, 0.08);
    ear.add(inner);
    ear.rotation.z = side * -0.3;
    head.add(ear);
    return ear;
  };
  const earLeft = makeEar(-1);
  const earRight = makeEar(1);

  // --- Whiskers
  const whiskerMaterial = new THREE.MeshBasicMaterial({ color: 0xe3e6ea });
  for (const side of [-1, 1]) {
    for (const [dy, tilt] of [
      [-0.2, 0.14],
      [-0.3, 0],
      [-0.4, -0.14],
    ] as const) {
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.62), whiskerMaterial);
      whisker.rotation.z = Math.PI / 2 + tilt * side;
      whisker.rotation.y = side * -0.35;
      whisker.position.set(side * 0.68, dy + 0.02, 0.7);
      head.add(whisker);
    }
  }

  return { root, hips, body, head, jaw, earLeft, earRight, eyeLeft, eyeRight, armLeft, armRight, tailJoints };
}

export function Cat3D({
  state,
  mouthLevelRef,
  onPoke,
}: {
  state: AvatarState;
  /** Pump to 1 on each spoken word boundary — the jaw follows it. */
  mouthLevelRef?: React.MutableRefObject<number>;
  onPoke?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<AvatarState>(state);
  stateRef.current = state;
  const pokeUntilRef = useRef(0);
  const onPokeRef = useRef(onPoke);
  onPokeRef.current = onPoke;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const size = () => Math.min(container.clientWidth, 480);
    renderer.setSize(size(), size());
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0, 2.5, 8.2);

    scene.add(new THREE.HemisphereLight(0xfdfbff, 0x2f3350, 1.15));
    const keyLight = new THREE.DirectionalLight(0xfff2e0, 2.0);
    keyLight.position.set(3.5, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -1;
    keyLight.shadow.radius = 6;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x9d9bff, 1.1);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);
    const bounce = new THREE.DirectionalLight(0xffd9e8, 0.35);
    bounce.position.set(0, -2, 4);
    scene.add(bounce);

    // Shadow-catching ground (invisible except for the shadow itself)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.ShadowMaterial({ opacity: 0.32 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const cat = buildCat();
    scene.add(cat.root);

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove);

    // Talking-Tom poke: click the cat → squash + callback (meow lives upstairs)
    const raycaster = new THREE.Raycaster();
    const onClick = (event: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const point = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(point, camera);
      if (raycaster.intersectObject(cat.root, true).length > 0) {
        pokeUntilRef.current = performance.now() + 700;
        onPokeRef.current?.();
      }
    };
    renderer.domElement.addEventListener('click', onClick);

    const onResize = () => renderer.setSize(size(), size());
    window.addEventListener('resize', onResize);

    let nextBlink = 2 + Math.random() * 3;
    let blink = 0; // 0 open → 1 closed
    let blinkDir = 0;
    let nextEarTwitch = 5 + Math.random() * 6;
    let earTwitch = 0;

    const clock = new THREE.Clock();
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const s = stateRef.current;
      const poked = performance.now() < pokeUntilRef.current;

      // Micro-motion: breathing + weight shifts — never perfectly still
      const breathe = 1 + 0.016 * Math.sin(t * 2.1) + 0.004 * wob(t, 0.7);
      cat.body.scale.set(breathe, 1, breathe);
      cat.hips.rotation.z = 0.012 * wob(t, 0.4);
      cat.hips.position.x = 0.02 * wob(t, 0.3);

      // Tail: per-joint phase offset → whip-like organic sway
      const tailSpeed = s === 'happy' ? 7 : s === 'scold' ? 5.5 : 2.4;
      cat.tailJoints.forEach((joint, i) => {
        joint.rotation.z = 0.34 + 0.3 * Math.sin(t * tailSpeed - i * 0.9);
        joint.rotation.x = 0.12 * Math.sin(t * tailSpeed * 0.7 - i * 0.6);
      });

      // Head aim: inertia-smoothed pointer tracking + state posture
      const lookX = s === 'thinking' ? -0.38 : pointer.y * 0.22 + 0.02 * wob(t, 0.5);
      const lookY = s === 'scold' ? 0.38 * Math.sin(t * 9) : pointer.x * 0.5 + 0.03 * wob(t, 0.45);
      cat.head.rotation.x = lerp(cat.head.rotation.x, lookX, 0.09);
      cat.head.rotation.y = lerp(cat.head.rotation.y, lookY, s === 'scold' ? 0.45 : 0.09);
      cat.head.rotation.z = lerp(
        cat.head.rotation.z,
        s === 'listening' ? 0.17 : s === 'thinking' ? -0.1 : 0.03 * wob(t, 0.6),
        0.08,
      );

      // Pupils physically track the pointer inside the eyeball
      const irisX = THREE.MathUtils.clamp(pointer.x * 0.075, -0.08, 0.08);
      const irisY = THREE.MathUtils.clamp(-pointer.y * 0.055 + (s === 'thinking' ? 0.06 : 0), -0.06, 0.07);
      for (const eye of [cat.eyeLeft, cat.eyeRight]) {
        eye.iris.position.x = lerp(eye.iris.position.x, irisX, 0.2);
        eye.iris.position.y = lerp(eye.iris.position.y, irisY, 0.2);
      }

      // Jaw: word-synced when a mouth level is pumped, else gentle cycle
      let mouthEnergy = 0;
      if (mouthLevelRef) {
        mouthLevelRef.current *= Math.pow(0.02, dt); // fast decay between words
        mouthEnergy = mouthLevelRef.current;
      }
      const jawTarget =
        s === 'talking'
          ? 0.07 + 0.34 * Math.max(mouthEnergy, 0.25 + 0.25 * Math.sin(t * 12.5) * Math.sin(t * 7.1))
          : s === 'happy'
            ? 0.24
            : poked
              ? 0.3
              : 0.02;
      cat.jaw.rotation.x = lerp(cat.jaw.rotation.x, jawTarget, 0.4);

      // Ears: perk when listening, random twitch when idle
      if (t > nextEarTwitch) {
        earTwitch = 0.25;
        nextEarTwitch = t + 4 + Math.random() * 7;
      }
      earTwitch = Math.max(0, earTwitch - dt * 1.2);
      const perk = s === 'listening' ? 0.1 : 0.3;
      cat.earLeft.rotation.z = lerp(cat.earLeft.rotation.z, perk + earTwitch, 0.12);
      cat.earRight.rotation.z = lerp(cat.earRight.rotation.z, -perk, 0.12);

      // Arms
      let leftZ = -0.24 + 0.02 * wob(t, 0.8);
      let rightZ = 0.24 - 0.02 * wob(t + 3, 0.8);
      let leftX = 0;
      let rightX = 0;
      if (s === 'happy') {
        leftZ = -2.5 + 0.18 * Math.sin(t * 6.5);
        rightZ = 2.5 - 0.18 * Math.sin(t * 6.5);
      } else if (s === 'talking') {
        rightX = -0.65 + 0.3 * Math.max(mouthEnergy, 0.4 + 0.3 * Math.sin(t * 5.1));
        rightZ = 0.5;
      } else if (s === 'thinking') {
        rightX = -1.95;
        rightZ = 0.6;
      } else if (s === 'scold') {
        rightX = -1.35;
        rightZ = 0.3 + 0.35 * Math.sin(t * 13);
        leftX = -0.3;
      }
      cat.armLeft.rotation.z = lerp(cat.armLeft.rotation.z, leftZ, 0.14);
      cat.armRight.rotation.z = lerp(cat.armRight.rotation.z, rightZ, 0.14);
      cat.armLeft.rotation.x = lerp(cat.armLeft.rotation.x, leftX, 0.14);
      cat.armRight.rotation.x = lerp(cat.armRight.rotation.x, rightX, 0.14);

      // Jump with squash & stretch; poke = quick squash
      const jumpPhase = s === 'happy' ? Math.sin(t * 5.5) : 0;
      const height = s === 'happy' ? Math.max(0, jumpPhase) * 0.42 : 0;
      cat.root.position.y = lerp(cat.root.position.y, height, 0.3);
      const stretch = s === 'happy' ? 1 + 0.1 * jumpPhase : poked ? 0.86 : 1;
      cat.hips.scale.y = lerp(cat.hips.scale.y, stretch, 0.25);
      cat.hips.scale.x = lerp(cat.hips.scale.x, 1 / Math.sqrt(stretch), 0.25);
      cat.hips.scale.z = cat.hips.scale.x;
      cat.root.rotation.x = lerp(cat.root.rotation.x, s === 'listening' ? 0.08 : 0, 0.06);
      cat.root.rotation.y = lerp(cat.root.rotation.y, pointer.x * 0.14, 0.04);

      // Blinking with real eyelids (smooth close + open)
      if (t > nextBlink && blinkDir === 0) {
        blinkDir = 1;
        nextBlink = t + 2.2 + Math.random() * 3.8;
      }
      if (blinkDir === 1) {
        blink += dt * 10;
        if (blink >= 1) blinkDir = -1;
      } else if (blinkDir === -1) {
        blink -= dt * 7;
        if (blink <= 0) {
          blink = 0;
          blinkDir = 0;
        }
      }
      const lidBase = s === 'scold' ? 0.42 : s === 'happy' ? 0.75 : 0; // half-lids for moods
      const lidClose = Math.max(blink, lidBase);
      const lidAngle = -1.35 + lidClose * 1.35;
      cat.eyeLeft.lid.rotation.x = lerp(cat.eyeLeft.lid.rotation.x, lidAngle, 0.5);
      cat.eyeRight.lid.rotation.x = lerp(cat.eyeRight.lid.rotation.x, lidAngle, 0.5);

      // Camera parallax for depth
      camera.position.x = lerp(camera.position.x, pointer.x * 0.55, 0.04);
      camera.position.y = lerp(camera.position.y, 2.5 - pointer.y * 0.3, 0.04);
      camera.lookAt(0, 2.0, 0);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.dispose();
      container.removeChild(renderer.domElement);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((m) =>
            m.dispose(),
          );
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative mx-auto flex w-full max-w-sm cursor-pointer items-center justify-center">
      {state === 'listening' && <div className="avatar-listen-ring !rounded-3xl" />}
      <div ref={containerRef} className="h-full w-full" title="Poke me!" />
      {state === 'listening' && (
        <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-end gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="avatar-bar" style={{ animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
      )}
    </div>
  );
}
