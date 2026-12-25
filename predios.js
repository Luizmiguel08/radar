/* Radar de Comissões · prédios, guindaste e ícones feitos de janelas (visual "Cidade acesa")
   Só desenho: não conhece venda, valor nem data. Quem chama diz quantas janelas e de que cor.
   Cores pelo nome da variável do tema: ouro (entrou, da Fortal), frio (entrou, do corretor), atraso (contorno), apagada (falta entrar),
   gasto. As janelas acesas saem em três tons de ouro, sempre nas mesmas posições. */
(function(){
'use strict';
const n = v => String(+v.toFixed(2));

// caminho SVG de `qtd` janelas a partir da de número `ini`, de baixo para cima e da esquerda para a direita
function janelas(ini, qtd, cols, w, h, gx, gy, x0, yb){
  let d = '';
  for(let k = ini; k < ini + qtd; k++) d += `M${n(x0 + (k % cols) * (w + gx))} ${n(yb - Math.floor(k / cols) * (h + gy) - h)}h${n(w)}v${n(h)}h-${n(w)}z`;
  return d;
}
// prédio com a base em yb. grupos = [[cor, quantas janelas]], de baixo para cima. Devolve o desenho, a largura e a altura do telhado
function predio({x, yb, cols, grupos, w, h, gx, gy, pad, corpo = 'predio', extra = 0}){
  const total = grupos.reduce((a, g) => a + Math.max(0, g[1]), 0), andares = Math.max(1, Math.ceil(total / cols)) + extra;
  const larg = cols * w + (cols - 1) * gx + 2 * pad, alt = andares * (h + gy) - gy + 2 * pad;
  let s = `<rect x="${n(x)}" y="${n(yb - alt)}" width="${n(larg)}" height="${n(alt)}" fill="var(--${corpo})"/>`, ini = 0;
  for(const [cor, q] of grupos){
    if(!(q > 0)) continue;
    if(cor === 'atraso'){
      const t = Math.max(1, Math.min(w, h) * .22);
      s += `<path class="jan atraso" d="${janelas(ini, q, cols, w - t, h - t, gx + t, gy + t, x + pad + t / 2, yb - pad - t / 2)}" fill="none" stroke="var(--atraso)" stroke-width="${n(t)}"/>`;
    } else if(cor === 'ouro'){
      const tons = {ouro: '', ouro2: '', ouro3: ''};
      for(let k = ini; k < ini + q; k++){ const r = (k * 7919 + Math.floor(x) * 31 + Math.floor(k / cols) * 17) % 11; tons[r === 1 || r === 6 || r === 9 ? 'ouro2' : r === 3 || r === 7 ? 'ouro3' : 'ouro'] += janelas(k, 1, cols, w, h, gx, gy, x + pad, yb - pad); }
      for(const tom in tons) if(tons[tom]) s += `<path class="jan ${tom}" d="${tons[tom]}" fill="var(--${tom})"/>`;
    } else s += `<path class="jan ${cor}" d="${janelas(ini, q, cols, w, h, gx, gy, x + pad, yb - pad)}" fill="var(--${cor})"/>`;
    ini += q;
  }
  return {svg: s, larg, topo: yb - alt};
}
// guindaste de torre em linha: mastro em x (base em y), braço para a esquerda. carga = [distância do mastro, cabo, lado da janela]
function guindaste(x, y, alt, braco, contra, {passo = 9, carga = null, cor = 'linha-obra', esp = 1.3} = {}){
  const m = passo * .8, t = y - alt, c = `var(--${cor})`; let p = `M${n(x)} ${n(y)}V${n(t)}M${n(x + m)} ${n(y)}V${n(t)}`;
  for(let k = y, ida = true; k - passo >= t - .1; k -= passo, ida = !ida) p += `M${n(ida ? x : x + m)} ${n(k)}L${n(ida ? x + m : x)} ${n(k - passo)}`;
  const cx = x + m / 2, pico = t - passo * 2.1, a = passo * .62;
  p += `M${n(x)} ${n(t)}L${n(cx)} ${n(pico)}L${n(x + m)} ${n(t)}M${n(x - braco)} ${n(t)}H${n(x + m + contra)}M${n(x - braco + passo)} ${n(t - a)}H${n(x)}M${n(x - braco)} ${n(t)}L${n(x - braco + passo)} ${n(t - a)}`;
  for(let k = x, sobe = true; k - passo >= x - braco + passo - .1; k -= passo, sobe = !sobe) p += `M${n(k)} ${n(t - (sobe ? 0 : a))}L${n(k - passo)} ${n(t - (sobe ? a : 0))}`;
  p += `M${n(cx)} ${n(pico)}L${n(x - braco * .62)} ${n(t - a)}M${n(cx)} ${n(pico)}L${n(x + m + contra)} ${n(t)}`;
  let s = `<path d="${p}" fill="none" stroke="${c}" stroke-width="${esp}" stroke-linecap="round" stroke-linejoin="round"/><rect x="${n(x + m + contra - passo * 1.1)}" y="${n(t)}" width="${n(passo * 1.1)}" height="${n(passo * .95)}" fill="${c}"/>`;
  if(carga){
    const [dist, cabo, lado] = carga, q = x - dist, l = lado * .62, b = t + cabo + lado * .45;
    s += `<path d="M${n(q)} ${n(t)}V${n(t + cabo)}M${n(q - l)} ${n(b)}L${n(q)} ${n(t + cabo)}L${n(q + l)} ${n(b)}" fill="none" stroke="${c}" stroke-width="${esp}" stroke-linecap="round"/><rect x="${n(q - l)}" y="${n(b)}" width="${n(lado * 1.24)}" height="${n(lado)}" fill="var(--apagada)" stroke="${c}" stroke-width="${esp}"/>`;
  }
  return s;
}
// ícones: uma fachada de 5 x 5 janelas, as acesas formando o desenho
const ICONES = {
  inicio: '...xx xx.xx xx.xx xxxxx xxxxx', receber: '..x.. ..x.. x.x.x .xxx. ..x..', vendas: '..x.. .xxx. xxxxx .x.x. .x.x.', mais: '..... ..... x.x.x ..... .....',
  corretores: '.xx.. .xx.. ..... xxxx. xxxx.', caixa: 'xxxxx x...x x.x.x x...x xxxxx', ajustes: 'x.x.x .xxx. xx.xx .xxx. x.x.x', novo: '..x.. ..x.. xxxxx ..x.. ..x..',
  avisos: '..x.. .xxx. .xxx. xxxxx ..x..', ano: '....x ..x.x ..x.x x.x.x x.x.x', crm: 'xxxxx .xxx. ..x.. ..x.. ..x..', repasses: '.xxxx ...xx ..x.x .x..x x....', distratos: 'x...x .x.x. ..x.. .x.x. x...x',
  fechamento: '....x ...x. x.x.. .x... .....', historico: 'xxxxx ..... xxxxx ..... xxx..', tema: '.xxx. xxx.x xxx.x xxx.x .xxx.', aparelho: '.xxx. .x.x. .x.x. .xxx. .xxx.', entradas: '..x.. ...x. xxxxx ...x. ..x..', extrato: 'xxxx. x.... xxx.. x.... xxxx.'
};
function icone(nome, lado = 20){
  const g = ICONES[nome].split(' '), gap = lado * .055, w = (lado - gap * 4) / 5; let d = '';
  for(let y = 0; y < 5; y++) for(let x = 0; x < 5; x++) if(g[y][x] === 'x') d += `M${n(x * (w + gap))} ${n(y * (w + gap))}h${n(w)}v${n(w)}h-${n(w)}z`;
  return `<svg width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}
// linha de janelas num prédio deitado: partes = [[cor, valor]], uma janela a cada `vale`, a mesma medida em todas as linhas
function tira(partes, vale, {lado = 7, g = 2.1, alto = 14, borda = 3, minimo = 1} = {}){
  const total = partes.reduce((a, p) => a + Math.max(0, p[1]), 0); let x = borda, s = '', acum = 0, k = 0;
  const cheias = total > 0 ? Math.max(minimo, Math.round(total / vale)) : 0;
  partes.forEach(([cor, v], i) => {
    acum += Math.max(0, v); const ate = i === partes.length - 1 ? cheias : Math.min(cheias, total > 0 ? Math.round(acum / total * cheias) : 0); let d = '';
    for(; k < ate; k++){ d += `M${n(x)} ${borda}h${lado}v${alto}h-${lado}z`; x += lado + g; }
    if(d) s += cor === 'atraso' ? `<path d="${d}" fill="none" stroke="var(--atraso)" stroke-width="1.6"/>` : `<path d="${d}" fill="var(--${cor})"/>`;
  });
  const w = Math.max(1, x - g + borda), h = alto + 2 * borda;
  return `<svg width="${n(w)}" height="${h}" viewBox="0 0 ${n(w)} ${h}" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><rect width="${n(w)}" height="${h}" fill="var(--predio)"/>${s}</svg>`;
}
// porcentagem em dez janelas; a última pode acender pela metade. cor: '' ouro, 'r' atraso, 'b' azul
function dez(pct, cor = ''){
  let s = '';
  for(let i = 0; i < 10; i++){ const q = Math.max(0, Math.min(1, pct / 10 - i)); s += `<i>${q > .02 ? `<u style="width:${Math.round(q * 100)}%"></u>` : ''}</i>`; }
  return `<div class="dez${cor ? ' ' + cor : ''}" aria-hidden="true">${s}</div>`;
}
window.RadarPredios = {janelas, predio, guindaste, icone, tira, dez};
})();
