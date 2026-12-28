import { useEffect, useRef } from 'react';
import { api } from './library';

export default function Mockup({ url, images, onError }: { url: string; images: { src: string; name: string }[]; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = box.current!;
    let cancelled = false;
    let cleanup = () => {};
    async function init() {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const glb = await (await fetch(api + url)).arrayBuffer();
      const model = await new GLTFLoader().parseAsync(glb, '');
      if (cancelled) return;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, .01, 1000);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      const controls = new OrbitControls(camera, renderer.domElement);
      const textures: InstanceType<typeof THREE.Texture>[] = [];
      const observer = new ResizeObserver(() => {
        if (!target.clientHeight) return;
        camera.aspect = target.clientWidth / target.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(target.clientWidth, target.clientHeight);
        renderer.render(scene, camera);
      });
      cleanup = () => {
        observer.disconnect();
        controls.dispose();
        textures.forEach(texture => texture.dispose());
        model.scene.traverse(node => {
          if (node instanceof THREE.Mesh) {
            node.geometry.dispose();
            node.material.dispose?.();
          }
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
      const bounds = new THREE.Box3().setFromObject(model.scene);
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3()).length();
      if (!size) throw new Error();
      model.scene.position.sub(center);
      scene.add(model.scene, new THREE.HemisphereLight(0xffffff, 0xeeeeee, 2.5));
      camera.position.set(0, 0, size * 1.4);
      camera.near = size / 100;
      camera.far = size * 10;
      controls.minDistance = size * .5;
      controls.maxDistance = size * 3;
      controls.enablePan = false;
      const meshes: InstanceType<typeof THREE.Mesh>[] = [];
      model.scene.traverse(node => { if (node instanceof THREE.Mesh) meshes.push(node); });
      for (const [i, image] of images.entries()) {
        const mesh = meshes.find(n => n.name === image.name || (!Array.isArray(n.material) && n.material.name === image.name)) ?? meshes[i];
        if (!mesh || !mesh.geometry.attributes.uv) throw new Error();
        const texture = await new THREE.TextureLoader().loadAsync(image.src);
        if (cancelled) { texture.dispose(); return; }
        texture.flipY = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        textures.push(texture);
        const overlay = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true,
          polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }));
        mesh.add(overlay);
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      target.appendChild(renderer.domElement);
      observer.observe(target);
      controls.addEventListener('change', () => renderer.render(scene, camera));
      controls.update();
    }
    init().catch(() => { if (!cancelled) { cleanup(); onError(); } });
    return () => { cancelled = true; cleanup(); };
  }, [url, images, onError]);
  return <div ref={box} style={{ width: '100%', height: '100%', minHeight: 240, touchAction: 'none' }} />;
}
