import { useEffect, useRef } from 'react';
import { calm } from './motion';

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

/** Noise that rises through a ball. Wherever the noise is low the fire reaches further out, which makes the tongues. */
const FRAGMENT = `
precision highp float;
uniform float size, time, heat, blue;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, gain = 0.5;
  for (int i = 0; i < 4; i++) { sum += gain * noise(p); p = p * 2.03 + 17.0; gain *= 0.5; }
  return sum;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / size - vec2(0.5, 0.4)) * 2.0;
  float up = max(uv.y, 0.0);
  float warp = fbm(uv * 2.4 - vec2(0.0, time * 0.9));
  float n = fbm(uv * vec2(3.2, 2.2) + vec2(warp * 1.4, warp - time * 1.7));
  // Round below, drawn out to a tip above.
  vec2 q = vec2(uv.x * (1.0 + up * 0.9), uv.y > 0.0 ? uv.y * mix(0.95, 0.6, heat) : uv.y);
  float d = length(q) + (n - 0.47) * (0.22 + up * 1.15);
  float radius = mix(0.36, 0.6, heat);
  float fire = 1.0 - smoothstep(radius * 0.25, radius + 0.1, d);
  // Nothing is cut off at the edge of the canvas.
  fire *= 1.0 - smoothstep(0.72, 0.98, max(abs(uv.x), abs(uv.y - 0.2)));

  float glow = fire * mix(0.62, 1.12, heat) + (n - 0.5) * 0.3 * fire;
  vec3 low = mix(vec3(0.55, 0.06, 0.01), vec3(0.04, 0.10, 0.60), blue);
  vec3 mid = mix(vec3(1.0, 0.38, 0.06), vec3(0.12, 0.45, 1.0), blue);
  vec3 high = mix(vec3(1.0, 0.80, 0.30), vec3(0.65, 0.92, 1.0), blue);
  vec3 color = mix(low, mid, smoothstep(0.08, 0.5, glow));
  color = mix(color, high, smoothstep(0.5, 0.95, glow));
  float alpha = smoothstep(0.02, 0.35, fire);
  gl_FragColor = vec4(color * alpha, alpha);
}`;

function program(gl: WebGLRenderingContext): WebGLProgram {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn('Fireball shader', gl.getShaderInfoLog(shader));
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  return made;
}

/** Live fire. `heat` goes from 0, embers, to 1. Without WebGL the CSS background shows a still glow. */
export function Fireball({ size, heat, blue = false }: { size: number; heat: number; blue?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const goal = useRef(heat);
  useEffect(() => {
    goal.current = heat;
  }, [heat]);

  useEffect(() => {
    const element = canvas.current!;
    const pixels = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    element.width = pixels;
    element.height = pixels;
    const gl = element.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    element.classList.add('live');
    const fire = program(gl);
    gl.useProgram(fire);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(fire, 'p'));
    gl.vertexAttribPointer(gl.getAttribLocation(fire, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, pixels, pixels);
    const at = (name: string) => gl.getUniformLocation(fire, name);
    const [time, strength] = [at('time'), at('heat')];
    gl.uniform1f(at('size'), pixels);
    gl.uniform1f(at('blue'), blue ? 1 : 0);

    let shown = goal.current;
    const draw = (seconds: number) => {
      // A new day makes the fire grow, it does not jump.
      shown += (goal.current - shown) * 0.05;
      gl.uniform1f(time, seconds);
      gl.uniform1f(strength, shown);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (calm()) return draw(4);
    let id = 0;
    let last = 0;
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      // Thirty frames a second are enough for fire, and half the work.
      if (now - last < 30) return;
      last = now;
      draw((now / 1000) % 1000);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [size, blue]);

  return <canvas ref={canvas} className="fireball" style={{ width: size, height: size }} aria-hidden="true" />;
}
