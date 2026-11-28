'use client';

/**
 * HeadViewer — visor 3D de cabeza (núcleo del producto).
 *
 * Cliente puro: Three.js entra por import dinámico dentro del efecto, así el
 * chunk de ~600 KB no bloquea la carga de la página. El estado de ángulos es
 * la única fuente de verdad: drag, sliders, teclado y animación de entrada
 * escriben sobre la misma ref y el mismo estado React.
 *
 * Modelo: si existe /models/head.glb se carga; si no, se usa una cabeza
 * procedural low-poly (primitivas). El fallo del GLB nunca rompe la página.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { clampPitch, clampRoll, clampYaw, formatAngles } from '../lib/angles';

type Angles = { pitch: number; yaw: number; roll: number };

const INITIAL_ANGLES: Angles = { pitch: 0, yaw: 0, roll: 0 };
const KEYBOARD_STEP = 5; // grados por pulsación de flecha
const INTRO_FROM_YAW = -28; // pequeño "settle" de entrada (solo si hay motion)

/** Un paso de ángulo ya validado (clamps por convención). */
function applyStep(current: Angles, dPitch: number, dYaw: number): Angles {
  return {
    pitch: clampPitch(current.pitch + dPitch),
    yaw: clampYaw(current.yaw + dYaw),
    roll: clampRoll(current.roll),
  };
}

export function HeadViewer({ onAnglesChange }: { onAnglesChange?: (angles: Angles) => void } = {}) {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // La ref alimenta el render loop a 60fps sin re-renders; el estado React
  // (sliders + readout) se sincroniza con throttle a rAF durante el drag.
  const anglesRef = useRef<Angles>({ ...INITIAL_ANGLES });
  const [angles, setAngles] = useState<Angles>({ ...INITIAL_ANGLES });

  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const interactedRef = useRef(false);

  // Callback hacia la isla contenedora (F3: girar → buscar). Va por ref para
  // no recrear los callbacks de abajo (y con ellos, efectos del render loop).
  const onAnglesChangeRef = useRef(onAnglesChange);
  useEffect(() => {
    onAnglesChangeRef.current = onAnglesChange;
  }, [onAnglesChange]);

  const syncState = useCallback(() => {
    setAngles({ ...anglesRef.current });
    onAnglesChangeRef.current?.({ ...anglesRef.current });
  }, []);

  const setAnglesBoth = useCallback(
    (next: Angles) => {
      anglesRef.current = next;
      setAngles(next);
      onAnglesChangeRef.current?.(next);
      interactedRef.current = true;
    },
    [],
  );

  // --- Three.js: escena, modelo y render loop -------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvasHostRef.current;
    if (!canvas || !host) return;

    let disposed = false;
    let raf = 0;
    let cleanupModel: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    (async () => {
      const THREE = await import('three');
      if (disposed) return;

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
      camera.position.set(0, 0.1, 4.2);

      // Iluminación de tres puntos: key cálida, fill fría suave, hemisferio.
      const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1e26, 0.9);
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(2.5, 3, 3.5);
      const fill = new THREE.DirectionalLight(0x8db2ff, 0.5);
      fill.position.set(-3, -1, 2);
      scene.add(hemi, key, fill);

      // Cabeza procedural low-poly (fallback): cráneo + mandíbula + nariz +
      // orejas + indicación de ojos. Orientada mirando a cámara (yaw 0).
      const head = new THREE.Group();
      head.rotation.order = 'YXZ';
      const skin = new THREE.MeshStandardMaterial({
        color: 0xb8c2d4,
        flatShading: true,
        roughness: 0.75,
      });
      const dark = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.6 });

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
      cranium.scale.set(0.92, 1.08, 1.02);
      cranium.position.y = 0.12;

      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 0.92), skin);
      jaw.position.set(0, -0.62, 0.06);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), skin);
      nose.rotation.x = Math.PI / 2;
      nose.rotation.y = Math.PI / 4;
      nose.position.set(0, -0.18, 1.0);

      const earGeo = new THREE.SphereGeometry(0.15, 8, 6);
      const earL = new THREE.Mesh(earGeo, skin);
      earL.scale.z = 0.5;
      earL.position.set(-0.92, -0.02, 0);
      const earR = new THREE.Mesh(earGeo, skin);
      earR.scale.z = 0.5;
      earR.position.set(0.92, -0.02, 0);

      const eyeGeo = new THREE.SphereGeometry(0.09, 8, 6);
      const eyeL = new THREE.Mesh(eyeGeo, dark);
      eyeL.position.set(-0.3, 0.2, 0.95);
      const eyeR = new THREE.Mesh(eyeGeo, dark);
      eyeR.position.set(0.3, 0.2, 0.95);

      head.add(cranium, jaw, nose, earL, earR, eyeL, eyeR);
      scene.add(head);

      // Ajuste de tamaño del host con ResizeObserver (el canvas lo pinta el
      // renderer con updateStyle=false para no pelear con el CSS).
      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (w === 0 || h === 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);

      // Animación de entrada (settle de yaw) solo si el usuario permite motion
      // y aún no interactuó. Sin auto-rotación en ningún caso.
      let introStart: number | null = prefersReducedMotion ? null : performance.now();

      const animate = (now: number) => {
        if (introStart !== null) {
          const t = Math.min(1, (now - introStart) / 700);
          const eased = 1 - Math.pow(1 - t, 3);
          const yaw = INTRO_FROM_YAW * (1 - eased);
          if (!interactedRef.current) {
            anglesRef.current = { ...anglesRef.current, yaw };
            if (t >= 1) {
              anglesRef.current = { ...anglesRef.current, yaw: 0 };
              introStart = null;
            }
            syncState();
          } else {
            introStart = null;
          }
        }
        // Convención compartida con el dataset (scripts/headpose.ts):
        // pitch positivo = mirar ARRIBA, roll positivo = horario en pantalla
        // (top hacia la derecha del espectador). Three rota +X hacia abajo y
        // +Z antihorario, así que pitch y roll entran negados.
        head.rotation.set(
          THREE.MathUtils.degToRad(-anglesRef.current.pitch),
          THREE.MathUtils.degToRad(anglesRef.current.yaw),
          THREE.MathUtils.degToRad(-anglesRef.current.roll),
        );
        renderer.render(scene, camera);
        raf = requestAnimationFrame(animate);
      };
      raf = requestAnimationFrame(animate);

      // Modelo GLB opcional: es config-driven a propósito. Un probe fetch
      // contra un archivo inexistente deja un 404 ruidoso en consola (lo
      // loguea el navegador, no se puede silenciar); con config, no hay
      // request hasta que exista un modelo real. Para activarlo: poner el
      // archivo en public/models/ y su ruta acá abajo.
      const MODEL_URL: string | null = null;
      if (MODEL_URL) {
        (async () => {
          try {
            if (disposed) return;
            const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
            const loader = new GLTFLoader();
            loader.load(
              MODEL_URL,
              (gltf) => {
                if (disposed) return;
                scene.remove(head);
                gltf.scene.rotation.order = 'YXZ';
                scene.add(gltf.scene);
                cleanupModel = () => {
                  scene.remove(gltf.scene);
                  gltf.scene.traverse((obj) => {
                    const mesh = obj as { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
                    mesh.geometry?.dispose();
                    if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
                    else mesh.material?.dispose();
                  });
                };
              },
              undefined,
              () => {
                /* sin modelo: queda el procedural, sin error visible */
              },
            );
          } catch {
            /* carga falló: queda el procedural */
          }
        })();
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      cleanupModel?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Drag (pointer events unificados mouse/touch) --------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    interactedRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || !lastPointerRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    // 0.45°/px: giro firme sin ser nervioso. Drag derecha → yaw crece;
    // drag abajo → pitch decrece (mirar abajo).
    anglesRef.current = applyStep(anglesRef.current, -dy * 0.45, dx * 0.45);
    requestAnimationFrame(syncState);
  };

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = false;
    lastPointerRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = KEYBOARD_STEP;
    if (e.key === 'ArrowLeft') setAnglesBoth(applyStep(anglesRef.current, 0, -step));
    else if (e.key === 'ArrowRight') setAnglesBoth(applyStep(anglesRef.current, 0, step));
    else if (e.key === 'ArrowUp') setAnglesBoth(applyStep(anglesRef.current, step, 0));
    else if (e.key === 'ArrowDown') setAnglesBoth(applyStep(anglesRef.current, -step, 0));
    else return;
    e.preventDefault();
  };

  const slider = (name: keyof Angles) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number(e.target.value);
    const next: Angles = {
      ...anglesRef.current,
      [name]: name === 'yaw' ? clampYaw(value) : name === 'pitch' ? clampPitch(value) : clampRoll(value),
    };
    setAnglesBoth(next);
  };

  return (
    <div className="panel p-4">
      <div
        ref={canvasHostRef}
        tabIndex={0}
        role="group"
        aria-label="Visor 3D de cabeza: arrastrá para girar, o usá las flechas del teclado con foco acá"
        onKeyDown={onKeyDown}
        className="relative h-64 w-full cursor-grab touch-none rounded-lg bg-[radial-gradient(circle_at_50%_35%,var(--color-ref-surface-soft),var(--color-ref-bg))] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent active:cursor-grabbing sm:h-80"
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>

      <p role="status" aria-live="polite" className="mt-3 font-mono text-sm text-ref-muted">
        {formatAngles(angles.pitch, angles.yaw, angles.roll)}
      </p>

      <div className="mt-3 space-y-3">
        <label className="block text-sm text-ref-muted">
          Inclinación arriba/abajo (pitch)
          <input
            type="range"
            className="slider mt-1"
            min={-90}
            max={90}
            step={1}
            value={Math.round(angles.pitch)}
            onChange={slider('pitch')}
          />
        </label>
        <label className="block text-sm text-ref-muted">
          Giro (yaw)
          <input
            type="range"
            className="slider mt-1"
            min={-180}
            max={180}
            step={1}
            value={Math.round(angles.yaw)}
            onChange={slider('yaw')}
          />
        </label>
        <label className="block text-sm text-ref-muted">
          Inclinación lateral (roll)
          <input
            type="range"
            className="slider mt-1"
            min={-45}
            max={45}
            step={1}
            value={Math.round(angles.roll)}
            onChange={slider('roll')}
          />
        </label>
      </div>
    </div>
  );
}
