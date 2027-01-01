// Año nuevo: confeti dorado que cae lento y fuegos artificiales suaves. Lo usan el tótem y la página de reservas.
// El movimiento va por tiempo (se ve igual a 60 o 120 cuadros) y todo se mide según el tamaño de la pantalla.
export const TONOS_ANO_NUEVO = ["232,200,114", "255,255,255", "201,209,217"];

interface Fuego { x: number; y: number; color: string; edad: number; dura: number; radio: number; chispas: { a: number; r: number }[] }

const abrir = (t: number) => 1 - Math.pow(1 - t, 3); // sale rápido y frena de a poco

/** n = cantidad de confeti (0 = quieto, para «reducir movimiento»). Devuelve la función que lo detiene. */
export function animarAnoNuevo(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, n: number, tonos: string[] = TONOS_ANO_NUEVO): () => void {
  const copos = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 1.6, v: 0.35 + Math.random() * 0.6, d: Math.random() * 6 }));
  let fuegos: Fuego[] = [];
  let espera = 400, antes = 0, raf = 0, lado = Math.random() < 0.5 ? 0 : 1;
  const nuevo = (W: number, H: number): Fuego => {
    lado = 1 - lado; // uno a cada lado, para que no se amontonen
    const radio = Math.max(45, Math.min(150, Math.min(W, H) * (0.12 + Math.random() * 0.06)));
    const cuantas = W < 640 ? 26 : 40;
    return {
      x: W * (lado ? 0.62 + Math.random() * 0.28 : 0.1 + Math.random() * 0.28), y: H * (0.12 + Math.random() * 0.24),
      color: tonos[Math.floor(Math.random() * tonos.length)], edad: 0, dura: 2300 + Math.random() * 700, radio,
      chispas: Array.from({ length: cuantas }, (_, k) => ({ a: ((k + Math.random() * 0.5) / cuantas) * Math.PI * 2, r: k % 2 ? 0.62 + Math.random() * 0.12 : 0.88 + Math.random() * 0.12 })),
    };
  };
  const cuadro = (ahora: number) => {
    const ms = antes ? Math.min(50, ahora - antes) : 16.7;
    antes = ahora;
    const paso = ms / 16.7, W = c.clientWidth || c.width, H = c.clientHeight || c.height;
    ctx.clearRect(0, 0, W, H);
    copos.forEach((f, i) => {
      f.y += (f.v * 0.8 * paso) / H; f.d += 0.02 * paso;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.save(); ctx.translate(f.x * W + Math.sin(f.d) * 8, f.y * H); ctx.rotate(f.d);
      ctx.fillStyle = `rgba(${tonos[i % tonos.length]},0.75)`; ctx.fillRect(-f.r * 2, -f.r * 0.8, f.r * 4, f.r * 1.6); ctx.restore();
    });
    if (n && (espera -= ms) <= 0) { fuegos.push(nuevo(W, H)); espera = 1100 + Math.random() * 900; }
    fuegos = fuegos.filter((f) => (f.edad += ms) < f.dura);
    ctx.lineCap = "round";
    for (const f of fuegos) {
      const t = f.edad / f.dura;
      const luz = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.4); // aparece y se apaga sin cortes
      const cabeza = abrir(t), cola = abrir(Math.max(0, t - 0.09)), caida = f.radio * 0.45;
      if (t < 0.35) { // destello al abrir
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radio * 0.6);
        g.addColorStop(0, `rgba(${f.color},${0.22 * (1 - t / 0.35)})`); g.addColorStop(1, `rgba(${f.color},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.radio * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of f.chispas) {
        const cos = Math.cos(p.a) * f.radio * p.r, sen = Math.sin(p.a) * f.radio * p.r;
        const x = f.x + cos * cabeza, y = f.y + sen * cabeza + caida * t * t;
        const x0 = f.x + cos * cola, y0 = f.y + sen * cola + caida * Math.max(0, t - 0.09) ** 2;
        ctx.strokeStyle = `rgba(${f.color},${luz * 0.35})`; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = `rgba(${f.color},${luz})`;
        ctx.beginPath(); ctx.arc(x, y, 1.9 * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
      }
    }
    raf = requestAnimationFrame(cuadro);
  };
  raf = requestAnimationFrame(cuadro);
  return () => cancelAnimationFrame(raf);
}
