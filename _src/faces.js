// Тексеру: await faces('bake', [{open:1},{smile:1}], 3) — бет мимикасын бір параққа жинайды (viewer.html ішінде)
window.faces = async (name, list, cols = 3, opt = {}) => {
  const c = chefs[name], r = S.renderer, gl = r.domElement, cam = opt.cam || [0, 0, 3.4], w = opt.w || 420, h = opt.h || 420; let out = document.getElementById('__f');
  if (!out) { out = document.createElement('canvas'); out.id = '__f'; out.style.cssText = 'position:fixed;left:0;top:0;z-index:9;background:#fff;width:100vw'; document.body.append(out); }
  out.width = w * cols; out.height = h * Math.ceil(list.length / cols); const x = out.getContext('2d'); const T = new THREE.PerspectiveCamera(opt.fov || 17, w / h, .1, 50);
  window.stop = true; for (const k in chefs) chefs[k].p.vis = k === name ? 1 : 0; for (const k in chefs) chefs[k].apply(0, 0);
  const H = c.meta.H, k = c.meta.mouth.s; r.setSize(w, h, false);
  for (let i = 0; i < list.length; i++) {
    const { t = 0, act = null, pose = 'idle', ...o } = list[i]; c.p.x = 0; c.p.soot = 0; c.p.ry = 0; c.set(pose, o); c.act = act; c.fresh = true; c.blinkAt = 99; c.blink = 0; c.gz.t = 99; c.gz.kind = 0; c.gz.x = c.gz.y = 0;
    const cy = opt.y ?? H[1] - .02; T.position.set(cam[0] * k, cy + cam[1], H[2] + cam[2] * (opt.k ?? k)); T.lookAt(0, cy, opt.z ?? H[2] + .1); c.eyeT.set(...(opt.eye || [0, cy, 9]));
    c.apply(0, t); if (act) for (let j = 0; j < 40; j++) c.apply(.016, t + j * .016); else c.apply(1e-4, t); r.setClearColor(0xffffff, 1); r.clear(); r.render(S.scene, T); x.drawImage(gl, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    x.fillStyle = '#080'; x.font = '15px sans-serif'; x.fillText(JSON.stringify(list[i]).slice(1, 60), (i % cols) * w + 6, Math.floor(i / cols) * h + 16);
  }
  return [out.width, out.height];
};
// Канвасты жергілікті қабылдағышқа (127.0.0.1:5299) жіберу — тек тексеру кезінде
window.save = async (name, id = '__f') => { const c = document.getElementById(id), b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9)); return (await fetch('http://127.0.0.1:5299/' + name, { method: 'POST', body: b })).status; };
// Дененің толық бойы: await acts('bake', 'proud', 'hips', [0,1,2,3]) — істі уақыт бойынша көрсетеді
window.acts = async (name, act, pose, ts, o = {}) => { const h = chefs[name].meta.height; return faces(name, ts.map((t) => ({ pose, act, t, ...o })), ts.length, { w: 300, h: 420, y: h * .56, z: 0, cam: [1.2, .3, h * 3.4], k: 1, fov: 21 }); };
