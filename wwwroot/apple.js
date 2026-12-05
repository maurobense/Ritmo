const TAU = Math.PI * 2;
const appleColor = [.56, .89, .22];
const leafColor = [.23, .55, .12];
const stemColor = [.47, .28, .13];
const vertexSource = `
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec3 pigment;
  uniform vec2 turn;
  uniform float aspect;
  varying vec3 material;
  varying vec3 direction;
  varying vec3 point;
  vec3 rotate(vec3 v) {
    float c = cos(turn.x), s = sin(turn.x);
    v = vec3(c*v.x+s*v.z, v.y, -s*v.x+c*v.z);
    c = cos(turn.y); s = sin(turn.y);
    return vec3(v.x, c*v.y-s*v.z, s*v.y+c*v.z);
  }
  void main() {
    point = rotate(position);
    direction = rotate(normal);
    material = pigment;
    float distance = 4.8 - point.z;
    gl_Position = vec4(point.x * 3.85 / aspect, point.y * 3.85, distance * .5 - 2.0, distance);
  }`;
const fragmentSource = `
  precision mediump float;
  varying vec3 material;
  varying vec3 direction;
  varying vec3 point;
  void main() {
    vec3 n = normalize(direction);
    vec3 light = normalize(vec3(-.65, .95, 1.15));
    vec3 eye = normalize(vec3(0., 0., 4.8)-point);
    float diffuse = max(dot(n, light), 0.);
    float glossy = pow(max(dot(n, normalize(light+eye)),0.), 26.);
    float rim = pow(1.-max(dot(n,eye),0.), 2.5);
    vec3 color = material * (.31 + diffuse * .79)
      + glossy * vec3(.68,.85,.45) + rim * vec3(.09,.19,.11);
    color += material * .12 * max(0., -n.y);
    gl_FragColor = vec4(color, 1.);
  }`;

function makeMesh() {
  const vertices = [];
  const surface = (position, rows, columns, pigment, reverse = false) => {
    const sample = (u, v) => {
      const point = position(u, v);
      const du = position(u + .0001, v).map((n, i) => n - point[i]);
      const dv = position(u, v + .0001).map((n, i) => n - point[i]);
      const normal = [du[1]*dv[2]-du[2]*dv[1], du[2]*dv[0]-du[0]*dv[2], du[0]*dv[1]-du[1]*dv[0]];
      const length = Math.hypot(...normal) || 1;
      return [...point, ...normal.map(n => (reverse ? -n : n) / length), ...pigment];
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
      const a = sample((i + .001)/rows, j/columns);
      const b = sample((i + 1.001)/rows, j/columns);
      const c = sample((i + 1.001)/rows, (j+1)/columns);
      const d = sample((i + .001)/rows, (j+1)/columns);
      vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  };
  // The shoulders flare around the stem dimple, and five lobes break the silhouette as it turns.
  surface((u, v) => {
    const angle = v * TAU;
    const slope = Math.PI * u;
    const width = Math.sin(slope) * (.96 + .15*Math.cos(slope)) *
      (1 + .045*Math.cos(angle*5 + .25)*(.28 + .72*Math.abs(Math.cos(slope))));
    const y = .83*Math.cos(slope) - .27*Math.exp(-u*u*49) + .19*Math.exp(-((1-u)**2)*61) - .12;
    return [width*Math.cos(angle), y, width*Math.sin(angle)];
  }, 29, 48, appleColor, true);

  surface((u, v) => {
    const angle = v * TAU;
    const width = .048 * (1 - .22*u);
    return [.14*u*u + width*Math.cos(angle), .43 + .48*u, .07*u + width*Math.sin(angle)];
  }, 10, 12, stemColor);

  surface((u, v) => {
    const angle = v * TAU;
    const width = Math.sin(Math.PI*u) * .19;
    return [.105 + .64*u, .78 + .19*u + Math.sin(Math.PI*u)*.16 + width*.27*Math.cos(angle) + width*.18*Math.sin(angle),
      -.02 + width*Math.cos(angle) - .21*u];
  }, 20, 14, leafColor);
  return new Float32Array(vertices);
}

function renderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Apple shader unavailable');
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Apple renderer unavailable');

  const mesh = makeMesh();
  const buffer = gl.createBuffer();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  for (const [index, name] of ['position', 'normal', 'pigment'].entries()) {
    const location = gl.getAttribLocation(program, name);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 36, index * 12);
    gl.enableVertexAttribArray(location);
  }
  const turn = gl.getUniformLocation(program, 'turn');
  const aspect = gl.getUniformLocation(program, 'aspect');
  gl.enable(gl.DEPTH_TEST);
  return {
    draw(angle, tilt) {
      const dpr = Math.min(1.7, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(turn, angle, tilt);
      gl.uniform1f(aspect, width / height);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 9);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

export function animateApple(object, motion) {
  const canvas = object.querySelector('canvas');
  let surface;
  try { surface = renderer(canvas); } catch { return () => {}; }
  if (!surface) return () => {};
  object.dataset.render = '3d';
  let frame = 0;
  let last = 0;
  let angle = -.32;
  let velocity = 0;
  let visible = true;
  let lost = false;
  const tick = time => {
    if (time - last >= 28) {
      angle = (angle + Math.min(time - last, 50) / 1000 * (.64 + velocity)) % TAU;
      velocity *= .946;
      surface.draw(angle, .16 + .13*Math.sin(angle));
      last = time;
    }
    frame = requestAnimationFrame(tick);
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    if (lost) return;
    if (motion.matches) surface.draw(-.32, .2);
    else if (visible && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  observer.observe(object);
  const target = object.closest('a, button') ?? object;
  const impulse = () => { velocity = 2.4; };
  const contextLost = () => {
    lost = true;
    delete object.dataset.render;
    cancelAnimationFrame(frame);
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  target.addEventListener('pointerenter', impulse);
  target.addEventListener('pointerdown', impulse);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  surface.draw(angle, .2);
  sync();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    motion.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
    target.removeEventListener('pointerenter', impulse);
    target.removeEventListener('pointerdown', impulse);
    canvas.removeEventListener('webglcontextlost', contextLost);
    surface.dispose();
  };
}
