'use client';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Optimized Tactical Post-Processing Shader (Subtle Vignette, Chromatic Aberration, Film Grain, Bright Color Grading)
const TacticalPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSprintAmount: { value: 0 },
    uVignette: { value: 0.2 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSprintAmount;
    uniform float uVignette;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle edge chromatic aberration (stronger when sprinting)
      float ca = (0.0008 + uSprintAmount * 0.002) * dist;
      float r = texture2D(tDiffuse, vUv + center * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - center * ca).b;
      vec3 col = vec3(r, g, b);

      // Gentle daytime vignette (never crushes visibility)
      float vig = smoothstep(0.95, 0.3, dist * (1.0 + uVignette));
      col *= mix(0.84, 1.0, vig);

      // Very subtle film grain
      float grain = (rand(vUv + fract(uTime)) - 0.5) * 0.015;
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class ShaderManager {
  constructor() {
    this.animatedUniforms = [];
    this.textures = [];
    this.composer = null;
    this.postPass = null;
    this.bloomPass = null;
    this.pbrCache = new Map();
  }

  // Fast ImageData-based PBR texture generator (albedo + Sobel normalMap + roughnessMap)
  createPBRTextureSet(type, repeatX = 1, repeatY = 1) {
    const cacheKey = `${type}_${repeatX}_${repeatY}`;
    if (this.pbrCache.has(cacheKey)) {
      return this.pbrCache.get(cacheKey);
    }

    const size = 256;
    const heightData = new Float32Array(size * size);

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const aCtx = albedoCanvas.getContext('2d');
    const aImg = aCtx.createImageData(size, size);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');
    const rImg = rCtx.createImageData(size, size);

    const setPx = (idx, r, g, b, roughVal) => {
      const p = idx * 4;
      aImg.data[p] = r;
      aImg.data[p + 1] = g;
      aImg.data[p + 2] = b;
      aImg.data[p + 3] = 255;
      rImg.data[p] = roughVal;
      rImg.data[p + 1] = roughVal;
      rImg.data[p + 2] = roughVal;
      rImg.data[p + 3] = 255;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const n = Math.random();
        const macro = (Math.sin(x * 0.045) * Math.cos(y * 0.045) + 1) * 0.5;
        const micro = (Math.sin(x * 0.18 + y * 0.12) + 1) * 0.5;

        if (type === 'terrain_soil' || type === 'terrain_wet') {
          const wet = type === 'terrain_wet';
          const gravel = n > 0.88 ? 1 : 0;
          const mud = macro > 0.72;
          const h = macro * 0.45 + micro * 0.25 + n * 0.3 + gravel * 0.25;
          heightData[idx] = h;

          let r = 148 + Math.floor(macro * 26 + n * 22);
          let g = 132 + Math.floor(macro * 22 + n * 18);
          let b = 104 + Math.floor(macro * 16 + n * 14);
          if (mud) {
            r -= 24;
            g -= 22;
            b -= 18;
          }
          if (gravel) {
            r += 18;
            g += 18;
            b += 16;
          }
          if (wet) {
            r = Math.floor(r * 0.76);
            g = Math.floor(g * 0.78);
            b = Math.floor(b * 0.84);
          }
          const rv = wet && mud ? 45 : wet ? 130 : 215 + Math.floor(n * 30);
          setPx(idx, Math.min(255, r), Math.min(255, g), Math.min(255, b), rv);
        } else if (type === 'asphalt' || type === 'wet_asphalt') {
          const wet = type === 'wet_asphalt';
          const puddle = wet && macro > 0.65;
          heightData[idx] = puddle ? 0.15 : n * 0.55;
          const base = puddle ? 58 : 78 + Math.floor(n * 24);
          const rv = puddle ? 35 : wet ? 135 : 205 + Math.floor(n * 35);
          setPx(idx, base, base + 4, base + 9, rv);
        } else if (type === 'stone' || type === 'paving') {
          // Pale quartz / stone paving — light warm neutral with subtle veining
          const vein = Math.abs(Math.sin(x * 0.045 + Math.sin(y * 0.03) * 2.0)) * 0.5
                     + Math.abs(Math.sin(y * 0.06 + Math.cos(x * 0.02) * 1.5)) * 0.5;
          const h = macro * 0.35 + micro * 0.2 + n * 0.25 + vein * 0.2;
          heightData[idx] = h;
          const base = type === 'paving' ? 168 : 178;
          const warm = type === 'paving' ? 6 : 10;
          const r = base + Math.floor(macro * 14 + n * 12 + vein * 8);
          const g = base - 6 + warm + Math.floor(macro * 12 + n * 10 + vein * 6);
          const b = base - 16 + Math.floor(macro * 10 + n * 9 + vein * 5);
          const rv = 205 + Math.floor(n * 35 - vein * 20);
          setPx(idx, Math.min(255, r), Math.min(255, g), Math.min(255, b), rv);
        } else if (type === 'concrete') {
          const h = macro * 0.4 + n * 0.5;
          heightData[idx] = h;
          const v = 136 + Math.floor(h * 38);
          setPx(idx, v, v + 3, v + 7, 195 + Math.floor(n * 40));
        } else if (type === 'metal') {
          const rib = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
          heightData[idx] = rib * 0.8 + n * 0.15;
          const v = 96 + Math.floor((rib * 0.55 + n * 0.2) * 48);
          setPx(idx, v, v + 6, v + 14, 90 + Math.floor((1 - rib) * 65));
        } else if (type === 'wood') {
          const grain = Math.sin(y * 0.35 + Math.sin(x * 0.06) * 2.5) * 0.5 + 0.5;
          heightData[idx] = grain * 0.65 + n * 0.2;
          const r = 144 + Math.floor(grain * 42);
          const g = 104 + Math.floor(grain * 30);
          const b = 62 + Math.floor(grain * 18);
          setPx(idx, r, g, b, 185 + Math.floor(grain * 40));
        } else {
          heightData[idx] = n;
          const r = 148 + Math.floor(n * 28);
          const g = 130 + Math.floor(n * 22);
          const b = 102 + Math.floor(n * 18);
          setPx(idx, r, g, b, 225);
        }
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    if (type === 'concrete') {
      aCtx.strokeStyle = 'rgba(30, 41, 59, 0.28)';
      aCtx.lineWidth = 3;
      aCtx.strokeRect(0, 0, size, size);
    } else if (type === 'wood') {
      aCtx.strokeStyle = '#5c3d1e';
      aCtx.lineWidth = 8;
      aCtx.strokeRect(4, 4, size - 8, size - 8);
    }

    // Fast Sobel Normal Map
    const normCanvas = document.createElement('canvas');
    normCanvas.width = size;
    normCanvas.height = size;
    const nCtx = normCanvas.getContext('2d');
    const nImg = nCtx.createImageData(size, size);
    const strength = 2.0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) & 255;
        const xp = (x + 1) & 255;
        const ym = (y - 1 + size) & 255;
        const yp = (y + 1) & 255;

        const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
        const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
        const len = Math.hypot(dx, dy, 1.0);

        const p = (y * size + x) * 4;
        nImg.data[p] = Math.floor((-dx / len * 0.5 + 0.5) * 255);
        nImg.data[p + 1] = Math.floor((-dy / len * 0.5 + 0.5) * 255);
        nImg.data[p + 2] = Math.floor((1.0 / len * 0.5 + 0.5) * 255);
        nImg.data[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);

    const wrap = (canvas, isSRGB) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(tex);
      return tex;
    };

    const result = {
      map: wrap(albedoCanvas, true),
      normalMap: wrap(normCanvas, false),
      roughnessMap: wrap(roughCanvas, false),
    };
    this.pbrCache.set(cacheKey, result);
    return result;
  }

  // GLSL Realistic Water Shader
  createWaterMaterial() {
    const uniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x0e4d6e) },
      uShallowColor: { value: new THREE.Color(0x2884a8) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    };
    this.animatedUniforms.push(uniforms);

    return new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 pos = position;
          pos.z += sin(pos.x * 0.8 + uTime * 2.1) * 0.05 + cos(pos.y * 1.1 + uTime * 1.7) * 0.04;
          vec4 worldPos = modelMatrix * vec4(pos, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;

        void main() {
          float wave1 = sin(vWorldPos.x * 1.8 + uTime * 2.5);
          float wave2 = cos(vWorldPos.z * 2.2 - uTime * 2.0);
          vec3 normal = normalize(vec3(wave1 * 0.12, 1.0, wave2 * 0.12));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);

          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 64.0);

          vec3 baseCol = mix(uDeepColor, uShallowColor, 0.5 + 0.5 * wave1 * wave2);
          vec3 skyRefl = vec3(0.68, 0.85, 0.98);
          vec3 col = mix(baseCol, skyRefl, fresnel * 0.6) + vec3(1.0, 0.97, 0.88) * spec * 0.75;

          gl_FragColor = vec4(col, 0.84);
        }
      `,
    });
  }

  // GLSL Animated Smoke Shader
  createSmokeMaterial() {
    const uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.76 },
    };
    this.animatedUniforms.push(uniforms);

    return new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p);
          float swirl = sin(vUv.x * 8.0 + uTime * 1.4) * cos(vUv.y * 8.0 - uTime * 1.1) * 0.12;
          float alpha = smoothstep(0.5, 0.12, d + swirl) * uOpacity;
          vec3 col = mix(vec3(0.68, 0.73, 0.78), vec3(0.9, 0.93, 0.96), 0.5 + swirl * 2.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  // GLSL Animated Hyperion Pulse Skin Shader
  createAnimatedSkinMaterial() {
    const uniforms = { uTime: { value: 0 } };
    this.animatedUniforms.push(uniforms);

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormal;

        void main() {
          float pulse = sin(vUv.x * 18.0 - uTime * 4.5 + sin(vUv.y * 12.0) * 1.5);
          float vein = smoothstep(0.72, 0.98, pulse);
          vec3 base = vec3(0.12, 0.16, 0.24);
          vec3 glow = vec3(0.2, 0.78, 1.0) * vein * 1.8;
          float rim = pow(1.0 - abs(vNormal.z), 2.0) * 0.4;
          gl_FragColor = vec4(base + glow + vec3(0.15, 0.5, 0.9) * rim, 1.0);
        }
      `,
    });
  }

  setupPostProcessing(renderer, scene, camera, width, height) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)), 0.22, 0.4, 0.9);
    this.composer.addPass(this.bloomPass);

    this.postPass = new ShaderPass(TacticalPostShader);
    this.composer.addPass(this.postPass);
  }

  setBloomEnabled(enabled) {
    if (this.bloomPass) this.bloomPass.enabled = enabled;
  }

  resize(width, height) {
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.setSize(Math.floor(width / 2), Math.floor(height / 2));
  }

  update(dt, elapsed, sprintAmount = 0) {
    for (const u of this.animatedUniforms) {
      u.uTime.value = elapsed;
    }
    if (this.postPass) {
      this.postPass.uniforms.uTime.value = elapsed;
      this.postPass.uniforms.uSprintAmount.value = sprintAmount;
    }
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
    this.pbrCache.clear();
    this.animatedUniforms = [];
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
  }
}
