// Тексеру құралы: тарихтың бірнеше сәтін бір параққа жинайды. Консольден: await sheet([1,2,3])
window.sheet = async (ts, cols = 3, wait = 700) => {
  const VW = innerWidth, VH = innerHeight, w = (VW / cols) | 0, h = (w * VH / VW) | 0, gl = document.getElementById('gl');
  let c = document.getElementById('__s'); if (!c) { c = document.createElement('canvas'); c.id = '__s'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#888'; document.body.appendChild(c); }
  c.width = w * cols; c.height = h * Math.ceil(ts.length / cols); const x = c.getContext('2d'), f = w / VW;
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  for (let i = 0; i < ts.length; i++) {
    qamyr.goto(ts[i]); await new Promise((r) => setTimeout(r, wait));
    const X = (i % cols) * w, Y = ((i / cols) | 0) * h, b = 255 * (1 - qamyr.story.s.bg) | 0;
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = `rgb(${b},${b},${b})`; x.fillRect(X, Y, w, h);
    document.querySelectorAll('.beat').forEach((n) => { if (getComputedStyle(n).visibility === 'hidden') return; n.querySelectorAll('.duo span,.duo em,p').forEach((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); x.globalAlpha = +s.opacity; x.fillStyle = s.color; x.font = `${s.fontStyle} ${s.fontWeight} ${parseFloat(s.fontSize) * f}px ${s.fontFamily}`; x.textBaseline = 'middle'; x.fillText(e.textContent, X + r.left * f, Y + (r.top + r.height / 2) * f); }); });
    x.globalAlpha = 1; await new Promise((r) => { qamyr.after = () => { qamyr.after = null; x.drawImage(gl, X, Y, w, h); r(); }; }); x.restore(); x.fillStyle = '#0a0'; x.font = 'bold 15px sans-serif'; x.textBaseline = 'top'; x.fillText(ts[i].toFixed(2), X + w - 48, Y + 4); x.strokeStyle = '#ccc'; x.strokeRect(X, Y, w, h);
  }
  return c.height;
};
window.saveSheet = async (name) => { const b = await new Promise((r) => document.getElementById('__s').toBlob(r, 'image/jpeg', .88)); return (await fetch('http://127.0.0.1:5299/' + name, { method: 'POST', body: b })).status; };
