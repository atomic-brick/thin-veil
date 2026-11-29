// Browser code may use browser APIs and Three.js.
import { Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { place } from './core.js';

const SVG = 'http://www.w3.org/2000/svg';

export function render(scene) {
  const icon = document.createElementNS(SVG, 'svg');
  const half = (window.innerWidth + 1) / 2 / 1;
  const pattern = /(['"])(.*?)\1/g;
  return { icon, half, pattern, scene: new Scene(), loader: new GLTFLoader(), x: place(1, performance.now()), sep: '/' };
}
