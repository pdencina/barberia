// Año nuevo: confeti dorado que cae lento y, de vez en cuando, un fuego artificial suave en la parte alta. Lo usan el tótem y la página de reservas.
export const TONOS_ANO_NUEVO = ["232,200,114", "255,255,255", "201,209,217"];

/** n = cantidad de confeti (0 = quieto, para «reducir movimiento»). Devuelve la función que lo detiene. */
export function animarAnoNuevo(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, n: number, tonos: string[] = TONOS_ANO_NUEVO): () => void {
  const copos = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 1.6, v: 0.35 + Math.random() * 0.6, d: Math.random() * 6 }));
  let chispas: { x: number; y: number; vx: number; vy: number; vida: number; color: string }[] = [];
  let espera = 10, raf = 0;
  const cuadro = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    copos.forEach((f, i) => {
      f.y += (f.v * 0.8) / c.height; f.d += 0.02;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.save(); ctx.translate(f.x * c.width + Math.sin(f.d) * 8, f.y * c.height); ctx.rotate(f.d);
      ctx.fillStyle = `rgba(${tonos[i % tonos.length]},0.75)`; ctx.fillRect(-f.r * 2, -f.r * 0.8, f.r * 4, f.r * 1.6); ctx.restore();
    });
    if (n && --espera <= 0) {
      espera = 55 + Math.random() * 45;
      const x = c.width * (0.1 + Math.random() * 0.8), y = c.height * (0.08 + Math.random() * 0.22), color = tonos[Math.floor(Math.random() * tonos.length)];
      for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2, v = 1.8 + Math.random() * 1.8; chispas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, color }); }
    }
    chispas = chispas.filter((p) => p.vida > 0);
    for (const p of chispas) {
      p.x += p.vx; p.y += p.vy; p.vx *= 0.98; p.vy = p.vy * 0.98 + 0.02; p.vida -= 0.012;
      ctx.fillStyle = `rgba(${p.color},${Math.max(0, p.vida) * 0.9})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, 7); ctx.fill();
    }
    raf = requestAnimationFrame(cuadro);
  };
  cuadro();
  return () => cancelAnimationFrame(raf);
}
