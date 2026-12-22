import * as T from "three";
export const W = 4000,
  H = 3000;
export const terrainScale = (zoom) => 0.65 / Math.sqrt(Math.max(1, zoom));
const load = (src) =>
  new Promise((ok, no) => {
    let i = new Image();
    i.onload = () => ok(i);
    i.onerror = () =>
      no(
        new Error(
          "The map texture or elevation grid could not be decoded. Check map.jpg and z.png.",
        ),
      );
    i.src = src;
  });
const cv = (w, h) => {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
};
export async function createTerrain(
  { base, dem, regions, outlines = [] },
  container,
) {
  const [mapImage, height] = await Promise.all([load(base), load(dem)]);
  let map = mapImage;

  const data = regions.map(([name, polys], i) => {
    let p = new Path2D(),
      l = W,
      r = 0,
      t = H,
      b = 0;
    for (let poly of polys) {
      poly.forEach(([x, y], j) => {
        j ? p.lineTo(x, y) : p.moveTo(x, y);
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      });
      p.closePath();
    }

    return { name, p, l, r, t, b };
  });

  let renderer = new T.WebGLRenderer({ antialias: true }),
    el = renderer.domElement;
  container.prepend(el);
  renderer.setClearColor(0xf5f1e9);
  let scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 18000);
  camera.position.z = 9000;
  let zc = cv(1001, 751);
  zc.drawImage(height, 0, 0);
  let z = zc.getImageData(0, 0, 1001, 751).data;
  let g = new T.PlaneGeometry(W, H, 1000, 750),
    v = g.attributes.position;
  for (let i = 0; i < v.count; i++) v.setZ(i, z[4 * i]);
  if (map.width > renderer.capabilities.maxTextureSize) {
    let tmp = cv(W, H);
    tmp.drawImage(map, 0, 0, W, H);
    map = tmp.canvas;
  }
  let ctx = cv(W, H),
    texture = new T.Texture(map);
  texture.needsUpdate = true;
  texture.anisotropy = 4;
  let overlay = new T.CanvasTexture(ctx.canvas);
  ctx.lineJoin = "round";
  data.forEach(({ p }, i) => {
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#ffffffad";
    ctx.stroke(p);
  });
  ctx.strokeStyle = "#46647c";
  ctx.lineWidth = 3;
  for (const line of outlines) {
    ctx.beginPath();
    ctx.moveTo(...line[0]);
    for (const point of line.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  }
  const land = cv(2000, 1500);
  land.scale(0.5, 0.5);
  land.fillStyle = "white";
  for (const region of data) land.fill(region.p);
  const local = cv(1664, 1664),
    high = new T.CanvasTexture(local.canvas);
  const uniforms = {
    atlas: { value: texture },
    landMask: { value: new T.CanvasTexture(land.canvas) },
    night: { value: 0 },
    accent: { value: new T.Color(0.02, 0.46, 0.99) },
    borders: { value: overlay },
    area: { value: high },
    box: { value: new T.Vector4(0, 0, 1, 1) },
    fade: { value: 0 },
    mark: { value: 0 },
    lines: { value: 1 },
    terrain: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
varying vec2 uvMap;
void main(){uvMap=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,
    fragmentShader: `
varying vec2 uvMap;
uniform sampler2D atlas,borders,area,landMask;
uniform float night;
uniform vec3 accent;
uniform vec4 box;
uniform float fade,mark,lines,terrain;
void main(){
 vec3 paper=vec3(.966,.95,.92);
 vec3 base=mix(paper,texture2D(atlas,uvMap).rgb,.18+.82*terrain);
 if(night>.5){
   paper=vec3(.067,.118,.169);
   float shore=clamp((base.g-base.r)*2.8,0.,1.);
   vec3 ocean=paper+vec3(.01,.17,.2)*shore;
   vec3 terrainColor=base*vec3(.62,.73,.79)+vec3(.026,.04,.068);
   base=mix(ocean,terrainColor,texture2D(landMask,uvMap).a);
 }
 vec4 b=texture2D(borders,uvMap);
 base=mix(base,b.a>.95&&b.r<.55?b.rgb:vec3(1.),min(1.,lines*b.a*1.18));
 vec2 p=(uvMap-box.xy)/box.zw;
 vec3 mask=texture2D(area,p).rgb*mark;
 float inside=mask.r;
 float dim=fade*(1.-inside);
 vec3 muted=paper*(.53-.12*terrain)+base*.34+vec3(dot(base,vec3(.25,.63,.12)))*(.13+.12*terrain);
 base=mix(base,muted,dim);
 base=mix(base,accent,inside*.28*(1.-fade));
 base=mix(base,vec3(1.),mask.b*lines*fade*.69);
 base=mix(base,vec3(.86,.97,1.),min(1.,mask.g*1.6));
 base=mix(base,accent,smoothstep(.27,.92,mask.g));
 gl_FragColor=vec4(base,1.);
}`,
  });
  let mesh = new T.Mesh(g, material);
  scene.add(mesh);
  return {
    data,
    renderer,
    scene,
    el,
    camera,
    ctx,
    mesh,
    local,
    high,
    uniforms,
    z,
  };
}
