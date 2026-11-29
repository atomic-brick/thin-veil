// Stand-in for the real GLTFLoader.js, which imports 'three' and two utils files.
import { Scene } from 'three';
import { merge } from '../utils/BufferGeometryUtils.js';

export class GLTFLoader {
  constructor() {
    this.parts = [Scene, merge];
  }
}
