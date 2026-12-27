/* Cobranças por cliente e por repasse. O acesso pelo painel isola uma única ocorrência.
   As listas gerais preservam as cobranças agrupadas por construtora. */
(function(){
'use strict';
const C = window.RadarContas, P = window.RadarPredios, RG = window.RadarRegras;
const {R0, pl, dm, dmy, dias, addD, domingo, nz, cap} = C.fmt;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const telas = () => window.RadarTelas || null;
const nivel = () => (window.RadarApp && typeof window.RadarApp.nivel === 'function') ? window.RadarApp.nivel() : null;
const CEL = window.matchMedia('(max-width: 820px)');
const BRL2 = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}), R2 = v => BRL2.format(Math.round((v || 0) * 100) / 100 || 0);
const S = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
const rm = v => R0(v).replace('−', '-');
const HORIZONTE = 30, VELHA = 30;
const bonito = n => { const t = String(n || '').trim(), u = t.toUpperCase(), l = t.toLowerCase(); if(t.length < 5 || (t !== u && t !== l) || t === l && t === u) return t; return l.replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, x => x.toLowerCase()); };
// "RAJ 2 · 222" na Raj 2 é a 222; se o projeto escrito na unidade é outro, fica à mostra
const unidade = (u, projeto) => { const t = String(u || '').replace(/\s*·\s*/g, ' · ').trim(), m = /^(.+?) · (.+)$/.exec(t); return m && nz(m[1]) === nz(projeto) ? m[2] : t; };
const obra = s => { const u = unidade(s.unidade, s.construtora); return [bonito(s.construtora) || 'Sem projeto', u ? 'un. ' + u : ''].filter(Boolean).join(' '); };
const curtoNome = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0] || 'sem corretor'; };
// ano só quando não é o de hoje
const dia = (d, hoje) => !d ? 'sem data' : d.slice(0, 4) === hoje.slice(0, 4) || dias(hoje, d) >= 0 && dias(hoje, d) < 90 ? dm(d) : dmy(d);

/* ---------- contas: em que lista cada venda está ---------- */
const prazoEntrada = cfg => { const n = Math.round(Number(cfg && cfg.prazoEntrada)); return n >= 1 && n <= 60 ? n : 7; };
const vencEntrada = (s, hoje, p) => (s.entradaCombinada && s.entradaCombinada.data) || s.dataEntrada || addD(s.dataVenda || hoje, p);
const quemPaga = (t, s) => { const f = RG ? RG.ficha(t.config(), s.construtora) : null; return f && f.quem && (s.programado && s.programado.length || s.jeito === 'cronograma') ? f.quem : ''; };
const nomeDa = p => p.idx === 0 && !p.semEntrada ? 'Entrada' : p.tipo;
function juntar(t){
  const hoje = t.hoje(), m = t.motor, prazo = prazoEntrada(t.config()), fim = addD(hoje, HORIZONTE), L = {falta: [], vencida: [], avencer: []};
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const sc = m.schedule(s); if(sc.distrato) continue;
    const ab = sc.list.filter(p => !p.pago && p.comissao > 0.005); if(!ab.length) continue;
    const x = (lista, grupo, tipo, ps, ref, extra) => { const o = Object.assign({k: `${lista}:${s.id}`, lista, grupo, tipo, s, sc, ps, ref, dias: ref ? dias(ref, hoje) : 0, com: S(ps, p => p.comissao), emp: S(ps, p => p.empresa)}, extra); L[lista].push(o); return o; };
    if(s.entradaPaga === false){ // a comissão toda da venda espera a entrada
      const v = vencEntrada(s, hoje, prazo), d = dias(v, hoje);
      if(d > 0) x('vencida', d > VELHA ? 'velha' : 'recente', 'entrada', ab, v);
      else if(v <= fim) x('avencer', semana(v, hoje), 'entrada', ab, v);
      continue;
    }
    const cli = ab.filter(p => p.status === 'cliente').sort((a, b) => a.dataCliente.localeCompare(b.dataCliente));
    if(cli.length){ const d = dias(cli[0].dataCliente, hoje); x('vencida', d > VELHA ? 'velha' : 'recente', 'parcela', cli, cli[0].dataCliente); }
    const pg = ab.filter(p => p.clientePagou).sort((a, b) => (a.dataRecebimento || '9').localeCompare(b.dataRecebimento || '9'));
    if(pg.length){
      // cada pagamento no seu grupo: quem tem um atrasado e outro no prazo aparece nos dois, e o total conta os dois
      const G = [['atrasou', p => p.status === 'atrasado'], [m.regra && m.regra(s.construtora).modo === 'financiamento' || pg.some(p => !p.dataRecebimento && p.tipo === 'Financiamento') ? 'financ' : 'cronograma', p => !p.dataRecebimento], ['prazo', p => p.dataRecebimento <= fim], ['depois', () => true]];
      let resto = pg; const vao = G.map(([g, f]) => { const ps = resto.filter(f); resto = resto.filter(p => !ps.includes(p)); return [g, ps]; }).filter(y => y[1].length);
      vao.forEach(([g, ps], i) => { const o = x('falta', g, 'pago', ps, ps[0].dataRecebimento || '', {pagou: ps[0].dataClientePagou || ps[0].dataCliente || ''}); if(i) o.k += ':' + g; });
    }
    const av = ab.filter(p => !p.clientePagou && p.status !== 'cliente' && p.dataCliente && p.dataCliente >= hoje && p.dataCliente <= fim).sort((a, b) => a.dataCliente.localeCompare(b.dataCliente));
    if(av.length) x('avencer', semana(av[0].dataCliente, hoje), 'parcela', av, av[0].dataCliente);
  }
  return {hoje, fim, L};
}
function semana(d, hoje){ const dom = domingo(hoje); return d <= hoje ? 'hoje' : d <= dom ? 'semana' : d <= addD(dom, 7) ? 'proxima' : 'mes'; }
// o mesmo cliente com várias unidades na mesma obra e na mesma data vira uma linha só
function agrupar(xs){
  const G = new Map();
  xs.forEach(x => { const k = [x.lista, x.grupo, x.tipo, nz(x.s.cliente), nz(x.s.construtora), x.ref].join('|'); if(!G.has(k)) G.set(k, []); G.get(k).push(x); });
  return [...G.values()].map(ys => ys.length === 1 ? ys[0] : Object.assign({}, ys[0], {k: ys[0].k + '+', varias: ys, com: S(ys, y => y.com), emp: S(ys, y => y.emp)}));
}
const GRUPOS = {
  falta: [['atrasou', 'Passou do prazo'], ['cronograma', 'Falta o cronograma'], ['prazo', 'Próximos 30 dias'], ['financ', 'No financiamento'], ['depois', 'Mais para a frente']],
  vencida: [['recente', 'Até 30 dias'], ['velha', 'Mais de 30 dias']],
  avencer: [['hoje', 'Hoje'], ['semana', 'Esta semana'], ['proxima', 'Semana que vem'], ['mes', 'Depois disso']]
};
const FECHADOS = ['financ', 'depois']; // não pedem nada agora: ficam recolhidos e fora do total
const ABAS = [['falta', 'Pagou, falta receber'], ['vencida', 'Vencida'], ['avencer', 'A vencer']];
const ordem = {falta: (a, b) => a.grupo === 'atrasou' ? b.com - a.com : (a.ref || '').localeCompare(b.ref || '') || b.com - a.com, vencida: (a, b) => a.grupo === 'velha' ? b.com - a.com : b.dias - a.dias || b.com - a.com, avencer: (a, b) => a.ref.localeCompare(b.ref) || b.com - a.com};
function listas(t){
  const J = juntar(t), q = nz(E.q), f=E.filtro, filtro=x=>!f||((!f.grupo||x.grupo===f.grupo)&&(!f.tipo||x.tipo===f.tipo)&&(!f.builder||nz(x.s.construtora)===nz(f.builder))&&(!f.id||String(x.s.id)===String(f.id))&&(!f.ref||x.ref===f.ref)), casa = x => !q || nz([x.s.cliente, x.s.corretor, x.s.construtora, bonito(x.s.construtora), x.s.unidade, x.s.empreendimento].join(' | ')).includes(q);
  const R = {hoje: J.hoje, fim: J.fim};
  for(const [a] of ABAS){ const todos = agrupar(J.L[a]).sort(ordem[a]), xs = agrupar(J.L[a].filter(filtro)).sort(ordem[a]).filter(casa); R[a] = {grupos: GRUPOS[a].map(([id, rot]) => { const g = xs.filter(x => x.grupo === id); return {id, rot, xs: g, todos: todos.filter(x => x.grupo === id), com: S(g, x => x.com), emp: S(g, x => x.emp)}; })}; const conta = R[a].grupos.filter(g => !FECHADOS.includes(g.id) || (f && f.grupo === g.id)); R[a].n = new Set(conta.flatMap(g => g.xs.map(x => nz(x.s.cliente) ? nz(x.s.cliente) + '|' + nz(x.s.construtora) : x.s.id))).size; R[a].com = S(conta, g => g.com); R[a].emp = S(conta, g => g.emp); }
  return R;
}

/* ---------- textos de cada linha ---------- */
// a última cobrança depois que venceu: a da parcela, a da construtora ou o contato da régua da entrada
function ultimaCobranca(x){
  const ds = (x.varias || [x]).flatMap(y => y.tipo === 'entrada' ? (Array.isArray(y.s.entradaContatos) ? y.s.entradaContatos : []).map(c => c.data) : y.ps.map(p => ((y.s.cobrancas || {})[p.idx] || {}).data));
  return ds.filter(d => d && d >= (x.ref || '')).sort().pop() || '';
}
// quem entra na mensagem: na cobrança da construtora, todos os clientes atrasados dela
function daMensagem(x){
  const ys = x.varias || [x];
  if(E.filtro?.executivo || x.lista !== 'falta' || x.grupo !== 'atrasou') return ys;
  return R.falta.grupos[0].todos.flatMap(y => y.varias || [y]).filter(y => nz(y.s.construtora) === nz(x.s.construtora));
}
function estado(x, t, hoje){
  const p = x.ps[0], nd = pl(Math.abs(x.dias), 'dia', 'dias'), quem = quemPaga(t, x.s), quandoCob = ultimaCobranca(x), cobrado = quandoCob ? ` <span class="t2">Cobrado em ${dm(quandoCob)}.</span>` : '';
  if(x.lista === 'falta'){
    const pagou = x.pagou ? `Pagou em ${dia(x.pagou, hoje)}` : 'Já pagou', prog = p.programado && !p.boleto, n = x.ps.length;
    if(x.grupo === 'atrasou') return `<span class="al">${n > 1 ? `${n} pagamentos atrasados, o mais antigo há ${nd}.` : prog ? `Programado para ${dia(x.ref, hoje)}, atrasou ${nd}.` : `${pagou}, ${quem ? `a ${esc(quem)}` : 'a construtora'} atrasou ${nd}.`}</span>${cobrado}`;
    if(x.grupo === 'financ') return `${pagou}. Cai quando sair o financiamento.`;
    if(x.grupo === 'cronograma') return `${pagou}, falta o cronograma${quem ? ` da ${esc(quem)}` : ''}.`;
    if(prog){ const ult = x.ps[n - 1].dataRecebimento; return `${n > 1 && ult === x.ref ? `${n} pagamentos programados` : 'Programado'} para ${x.ref === hoje ? 'hoje' : dia(x.ref, hoje)}${ult !== x.ref ? `, e mais ${n - 1} até ${dia(ult, hoje)}` : ''}.`; }
    return `${pagou}, ${x.ref === hoje ? 'o prazo é hoje' : `cai até ${dia(x.ref, hoje)}`}${n > 1 ? `, e mais ${n - 1} até ${dia(x.ps[n - 1].dataRecebimento, hoje)}` : ''}.`;
  }
  const n = x.ps.length, bol = p.boleto ? `Boleto${quem ? ` da ${esc(quem)}` : ''}` : '', que = x.tipo === 'entrada' ? 'Entrada' : bol || esc(nomeDa(p));
  if(x.lista === 'vencida') return `<span class="al">${x.tipo !== 'entrada' && n > 1 ? `${n} ${bol ? 'boletos vencidos, o mais antigo' : 'parcelas vencidas, a mais antiga'} há ${nd}.` : `${que} venceu em ${dia(x.ref, hoje)}, há ${nd}.`}</span>${cobrado}`;
  return `${que} ${x.ref === hoje ? 'vence hoje' : `vence em ${dia(x.ref, hoje)}`}${x.tipo !== 'entrada' && n > 1 ? `, e mais ${n - 1} ${x.ps[n - 1].dataCliente === x.ref ? 'no mesmo dia' : `até ${dia(x.ps[n - 1].dataCliente, hoje)}`}` : ''}.`;
}
// a mensagem pronta: para o cliente nas vencidas e a vencer, para a construtora ou a pagadoria no que falta receber
function mensagem(x, t){
  const M = t.mensagens; if(!M) return '';
  const ys = daMensagem(x), linhas = ys.flatMap(y => y.ps.map(p => Object.assign({}, p, {venda: y.s})));
  if(x.lista === 'falta'){
    if(x.grupo === 'atrasou') return t.msgConstrutora(x.s.construtora, linhas, quemPaga(t, x.s));
    return x.grupo === 'cronograma' ? M.pedirCronograma(ys.map(y => y.s), quemPaga(t, x.s)) : '';
  }
  if(x.tipo === 'entrada') return M.entradas(ys.map(y => y.s));
  return x.lista === 'vencida' ? M.parcelas(linhas) : M.lembretes(linhas);
}

/* ---------- aparência ---------- */
const CSS = `
body[data-tela="receber"] .topbar,body[data-tela="receber"] #subnav{display:none!important}
body[data-tela="receber"] .main{padding:0}
#raReceber{color:var(--tx);font-size:15px;line-height:1.42;font-variant-numeric:tabular-nums}
:where(#raReceber) :is(p,h1,h2,h3,ul){margin:0;padding:0;list-style:none}
:where(#raReceber) :is(button,a){font:inherit;color:inherit;background:none;border:0;padding:0;text-align:inherit;text-decoration:none;cursor:pointer}
#raReceber :is(button,a,input):focus-visible{outline:2px solid var(--ouro-t);outline-offset:2px;border-radius:4px}
#raReceber .t2{color:var(--tx2)}#raReceber .t3{color:var(--tx3)}#raReceber .al{color:var(--alerta)}#raReceber .ou{color:var(--ouro-t)}
.rb-ceu{background:linear-gradient(180deg,var(--ceu1),var(--ceu2));border-bottom:1px solid var(--fio)}
.rb-topo{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:22px 40px 0}
.rb-topo h1{font-size:36px;line-height:1.1;flex:1 1 260px}
.rb-bt{min-height:44px;padding:0 16px;border:1px solid var(--massa);border-radius:4px;display:inline-flex;align-items:center;gap:8px;font-weight:600}
.rb-busca{min-height:44px;min-width:0;width:280px;border:1px solid var(--fio2);border-radius:4px;background:var(--piso);color:var(--tx);padding:0 14px;font-size:15px}
.rb-busca::placeholder{color:var(--tx3)}
.rb-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 44px;padding:0 40px}
.rb-aba{display:grid;align-content:end;gap:0;min-width:0}
.rb-aba svg{display:block;max-width:100%;height:auto}
.rb-aba .n{font-weight:600}
.rb-cab{padding:16px 0 2px}
.rb-cab h2{font-size:17px;font-family:var(--letra);font-weight:600;line-height:1.3}
.rb-cab .v{font:400 44px/1.05 var(--letra-t);font-variant-numeric:normal;display:block;margin:4px 0 5px}
.rb-cab p{color:var(--tx2);font-size:14.5px;line-height:1.4;min-height:41px}
.rb-g{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:24px 0 9px}
.rb-g h3{font-family:var(--letra-t);font-weight:400;font-size:21px;line-height:1.15}
.rb-g span{color:var(--tx3);font-size:13.5px;white-space:nowrap}
.rb-g button{display:flex;justify-content:space-between;align-items:baseline;gap:12px;width:100%;min-height:44px}
.rb-l{border-top:1px solid var(--fio)}
.rb-lin{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 14px;width:100%;padding:12px 0 13px;min-height:60px}
@media (hover:hover){.rb-lin:hover{background:var(--piso2);box-shadow:-10px 0 0 var(--piso2),10px 0 0 var(--piso2)}}
.rb-lin b{font-weight:600;overflow-wrap:anywhere}
.rb-lin .vl{text-align:right;font-weight:600;white-space:nowrap}
.rb-lin .ob{color:var(--tx3);font-size:13.5px}
.rb-lin .ac{text-align:right;color:var(--ouro-t);font-weight:600;font-size:13.5px}
.rb-lin .es{grid-column:1/-1;font-size:14px;color:var(--tx2);margin-top:2px}
.rb-ab{padding:0 0 18px}
.rb-ab .conta{font-size:14px;color:var(--tx2);padding-bottom:11px}
.rb-ab .conta b{color:var(--tx);font-weight:600}
.rb-msg{background:var(--piso);border:1px solid var(--fio);border-radius:4px;padding:12px 14px;font-size:14px;color:var(--tx2);white-space:pre-line;overflow-wrap:anywhere;max-height:280px;overflow:auto}
.rb-bts{display:flex;flex-wrap:wrap;gap:9px;margin-top:10px}
.rb-bts>*{flex:1 1 138px;min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-weight:600;border:1px solid var(--fio2);text-align:center;padding:0 10px}
#raReceber .rb-bts .cheia{background:var(--bt);color:var(--bt-tx);border-color:transparent}
#raReceber .rb-bts .ouro{border-color:var(--marca);color:var(--ouro-t)}
.rb-cada{border-top:1px solid var(--fio);padding:9px 0;display:flex;align-items:center;gap:12px;justify-content:space-between;font-size:14px}
.rb-cada:first-of-type{margin-top:4px}
.rb-cada button{min-height:44px;padding:0 14px;border:1px solid var(--marca);border-radius:4px;color:var(--ouro-t);font-weight:600;flex:none}
.rb-cada small{display:block;color:var(--tx3);font-size:13px}
.rb-vazio{color:var(--tx3);padding:18px 0;border-top:1px solid var(--fio);margin-top:22px}
.rb-fim{padding:44px 40px 48px;display:flex;flex-wrap:wrap;gap:10px}
.rb-corpo .rb-col{min-width:0}
@media (min-width:821px) and (max-width:1120px){.rb-cols{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 26px;padding:0 28px}.rb-topo{padding:22px 28px 0}.rb-fim{padding:40px 28px}.rb-cab .v{font-size:34px}.rb-lin{grid-template-columns:minmax(0,1fr)}.rb-lin .vl,.rb-lin .ac{text-align:left}.rb-lin .ac{order:9}}
@media (max-width:820px){
body[data-tela="receber"] .main{padding:0 0 96px}
.rb-topo{padding:calc(16px + env(safe-area-inset-top,0px)) 20px 0;flex-wrap:nowrap}
.rb-topo h1{font-size:28px;flex:1}
.rb-sino{width:44px;height:44px;display:flex;align-items:center;justify-content:center;position:relative;flex:none;margin-right:-8px}
.rb-sino b{position:absolute;top:1px;right:-1px;min-width:19px;height:19px;border-radius:10px;background:var(--alerta);color:var(--piso);font-size:12px;line-height:19px;font-weight:600;text-align:center;padding:0 4px}
.rb-ceu .rb-cols{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 6px;padding:14px 14px 0}
.rb-ceu .rb-aba{padding:8px 6px 0;border-radius:4px 4px 0 0;grid-template-rows:1fr auto;min-height:172px;text-align:left;position:relative}
.rb-ceu .rb-aba[aria-pressed="true"]{background:var(--luz)}
.rb-ceu .rb-aba[aria-pressed="true"]::after{content:"";position:absolute;left:6px;right:6px;bottom:0;height:2px;background:var(--ouro-t)}
.rb-aba .pe{border-top:1px solid var(--fio);padding:8px 0 10px;font-size:13px;line-height:1.25;color:var(--tx2);min-height:78px}
.rb-aba[aria-pressed="true"] .pe{color:var(--tx)}
.rb-aba .pe b{display:block;font:400 25px/1.05 var(--letra-t);color:var(--tx);font-variant-numeric:normal}
.rb-corpo{padding:0 20px}
.rb-busca{width:100%;margin-top:14px}
.rb-cab{padding:20px 0 0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:center}.rb-cab h2{display:none}.rb-cab .v{font-size:42px;margin:0 0 4px}.rb-cab p{min-height:0;grid-column:1/-1}
.rb-fim{padding:34px 20px 0}.rb-fim .rb-bt{flex:1 1 46%;justify-content:center;padding:0 6px;text-align:center}
}
`;
const folha = document.createElement('style'); folha.textContent = CSS; document.head.appendChild(folha);

/* ---------- desenho ---------- */
const E = {aba: 'falta', q: '', aberto: '', abre: {}, copiou: '', filtro: null};
let R = null, ultimo = '';
function frase(a){
  const g = Object.fromEntries(R[a].grupos.map(x => [x.id, x]));
  
  if(a === 'falta') return !R[a].n ? (R[a].grupos.some(g=>g.xs.length)?'Há recebimentos futuros ou ligados a financiamento.':'Nenhum recebimento nesta seleção.') : `O cliente pagou e a comissão não chegou.${g.atrasou.com ? ` <span class="al">${R0(g.atrasou.com)} ${g.atrasou.xs.length === 1 ? 'passou' : 'passaram'} do prazo.</span>` : ''}`;
  if(a === 'vencida') return !R[a].n ? 'Nenhum cliente atrasado.' : `Comissão parada porque o cliente atrasou.${g.velha.com ? ` <span class="al">${R0(g.velha.com)} há mais de 30 dias.</span>` : ''}`;
  return !R[a].n ? 'Nada vence nos próximos 30 dias.' : `Comissão dos clientes que vencem até ${dm(R.fim)}, se pagarem em dia.`;
}
const ACAO = {falta: 'Cobrar', vencida: 'Cobrar', avencer: 'Lembrar'};
const acaoDe = x => x.grupo === 'cronograma' ? 'Pedir' : x.lista === 'falta' && x.grupo !== 'atrasou' ? 'Ver' : ACAO[x.lista];
function linha(x, t){
  const on = E.aberto === x.k, ys = x.varias, s = x.s;
  return `<li class="rb-l" data-cli="${esc(x.k)}" data-grupo="${x.grupo}" data-com="${x.com.toFixed(2)}"><button type="button" class="rb-lin" data-abre="${esc(x.k)}" aria-expanded="${on}"><b>${esc(s.cliente || 'Sem nome')}</b><span class="vl">${R0(x.com)}</span>`
    + `<span class="ob">${ys ? `${esc(bonito(s.construtora))}, ${ys.length} unidades` : esc(obra(s))}, ${esc(curtoNome(s.corretor))}</span><span class="ac">${on ? 'Fechar' : acaoDe(x)}</span><span class="es">${estado(x, t, R.hoje)}</span></button>${on ? aberta(x, t) : ''}</li>`;
}
// as planilhas (planilha.js): o fechamento de uma construtora e todas as comissões
const comPlanilha = () => !!(window.RadarPlanilha && RadarPlanilha.abrir && RadarPlanilha.pode());
const podeAgir = t => !!(t.acoes && t.acoes.pode && t.acoes.pode());
function baixa(x, p, rot){ return x.lista === 'falta' ? `<button type="button" class="ouro" data-faz="recebido" data-id="${esc(x.s.id)}" data-idx="${p.idx}">${rot || 'Recebi'}</button>` : `<button type="button" class="ouro" data-faz="${x.tipo === 'entrada' ? 'entradaPaga' : 'clientePagou'}" data-id="${esc(x.s.id)}" data-idx="${p.idx}">${rot || 'Cliente pagou'}</button>`; }
function aberta(x, t, emFicha=false){
  const ys = x.varias || [x], pode = podeAgir(t), msg = mensagem(x, t), p = x.ps[0], um = ys.length === 1 && (x.tipo === 'entrada' || x.ps.length === 1), semCrono = x.grupo === 'cronograma', cobra = x.lista === 'vencida' || x.grupo === 'atrasou', k = esc(x.k);
  const valorCli = x.tipo === 'entrada' ? S(ys, y => Number(y.s.entrada) || 0) : S(ys, y => S(y.ps, q => Number(q.valorCliente) || 0)), juntos = daMensagem(x).length;
  const conta = [`Comissão de <b>${R2(x.com)}</b>${x.emp < x.com - 0.005 ? `, <b>${R2(x.emp)}</b> da Fortal` : ', toda da Fortal'}.`,
    x.lista !== 'falta' && valorCli > 0 ? `O cliente ${x.lista === 'vencida' ? 'deve' : 'paga'} ${R2(valorCli)}.` : '',
    x.lista === 'falta' && juntos > ys.length ? `A mensagem junta os ${juntos} atrasados da ${esc(bonito(x.s.construtora))}.` : ''].filter(Boolean).join(' ');
  // mais de uma parcela ou mais de uma unidade: a baixa é uma por uma
  const cada = um ? '' : ys.flatMap(y => (x.tipo === 'entrada' ? [y.ps[0]] : y.ps).map(q => { const d = x.lista === 'falta' ? q.dataRecebimento : q.dataCliente, uni = ys.length > 1 ? `un. ${esc(unidade(y.s.unidade, y.s.construtora) || '?')}` : '';
    return `<div class="rb-cada"><span>${[uni, x.tipo === 'entrada' && uni ? '' : esc(nomeDa(q))].filter(Boolean).join(', ')}<small>${R2(x.tipo === 'entrada' ? y.com : q.comissao)}${x.tipo !== 'entrada' && d ? `, ${dia(d, R.hoje)}` : ''}</small></span>${pode ? baixa(y, q) : ''}</div>`; })).join('');
  const bts = [msg ? `<a class="cheia" data-zap href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button type="button" data-copia="${k}">${E.copiou === x.k ? 'Copiada' : 'Copiar'}</button>` : '',
    pode && semCrono ? `<button type="button" class="ouro" data-crono="${esc(x.s.id)}">Pôr o cronograma</button>` : '', pode && um ? baixa(x, p, semCrono ? 'Recebi uma parte' : '') : '',
    pode && um && x.lista === 'vencida' && !p.boleto ? `<button type="button" data-faz="novaData" data-id="${esc(x.s.id)}" data-idx="${p.idx}">Nova data</button>` : '',
    pode && cobra ? `<button type="button" data-faz="cobrado" data-k="${k}">Já cobrei</button>` : '', ys.length === 1 ? `<button type="button" data-venda="${esc(x.s.id)}:${p.idx}">Abrir a venda</button>` : '',
    x.lista === 'falta' && !FECHADOS.includes(x.grupo) && comPlanilha() ? `<button type="button" data-plan="${esc(RadarPlanilha.grupo(t.config(), x.s.construtora))}">Fechamento</button>` : ''].join('');
  return `<div class="rb-ab">${emFicha?'':`<p class="conta">${conta}</p>`}${msg ? `<p class="rb-msg">${esc(msg)}</p>` : ''}${cada}<div class="rb-bts">${bts}</div></div>`;
}
function coluna(a, t){
  const D = R[a], gs = D.grupos.filter(g => g.xs.length);
  return `<section class="rb-col" data-lista="${a}" data-n="${D.n}" data-com="${D.com.toFixed(2)}"><div class="rb-cab"><h2>${ABAS.find(x => x[0] === a)[1]}${D.n ? `<span class="t3">, ${pl(D.n, 'cliente', 'clientes')}</span>` : ''}</h2><span class="v">${rm(D.com)}</span><small class="t2">Comissão bruta · Fortal: ${R2(D.emp)}</small>${CEL.matches && comPlanilha() ? '<button type="button" class="rb-bt" data-plan="">Planilhas</button>' : ''}<p>${frase(a)}</p></div>`
    + (gs.length ? gs.map(g => { const fecha = FECHADOS.includes(g.id), on = !fecha || !!E.abre[g.id], tit = `<h3>${g.rot}</h3><span>${pl(g.xs.length, 'cliente', 'clientes')}, ${R0(g.com)}</span>`;
      return `<div class="rb-g" data-g="${g.id}">${fecha ? `<button type="button" data-fecha="${g.id}" aria-expanded="${on}">${tit}</button>` : tit}</div>${on ? `<ul>${g.xs.map(x => linha(x, t)).join('')}</ul>` : ''}`; }).join('') : `<p class="rb-vazio">${E.q ? 'Ninguém com esse nome nesta lista.' : a === 'falta' ? 'Nada a receber agora.' : a === 'vencida' ? 'Nenhum cliente atrasado.' : 'Nada a vencer.'}</p>`) + '</section>';
}
function ficha(t){
  const x=R[E.aba].grupos.flatMap(g=>g.xs)[0];
  const navegar=`<div class="rcm-filter"><button type="button" data-queue>‹ Voltar à fila</button><button type="button" data-limpar>Ver todas as cobranças</button></div>`;
  if(!x)return navegar+'<p class="rb-vazio" role="status">Esta ocorrência saiu da seleção. Volte à fila para ver as pendências atuais.</p>';
  const s=x.s, projeto=[bonito(s.construtora),nz(s.empreendimento)!==nz(s.construtora)?s.empreendimento:'',s.unidade?'Un. '+unidade(s.unidade,s.construtora):''].filter(Boolean).join(' · ');
  const aguardando=x.lista==='falta',emAtraso=x.lista==='vencida'||x.grupo==='atrasou';
  const rotulo=aguardando?({atrasou:'Repasse em atraso',cronograma:'Cronograma a definir',financ:'Financiamento',prazo:'Repasse no prazo',depois:'Repasse futuro'}[x.grupo]||'Repasse'):(x.tipo==='entrada'?'Entrada':'Parcela')+(emAtraso?' vencida':' a vencer');
  const vl=x.tipo==='entrada'?Number(s.entrada):x.ps.every(p=>Number(p.valorCliente)>0)?S(x.ps,p=>Number(p.valorCliente)):0;
  const dado=(titulo,valor)=>`<div><dt>${titulo}</dt><dd>${esc(valor)}</dd></div>`;
  const etapa=aguardando?dado('Repasse previsto',x.ref?dmy(x.ref):'Sem data'):dado(x.lista==='vencida'?'Valor vencido do cliente':'Valor do cliente',vl>0?R2(vl):'A conferir');
  return navegar+`<article class="rb-ficha" data-cli="${esc(x.k)}">
      <header><span class="${emAtraso?'al':'ou'}">${rotulo}</span><h1>${esc(bonito(s.cliente)||'Cliente sem nome')}</h1>
      <p>${esc(projeto||'Sem empreendimento')} · Corretor ${esc(bonito(s.corretor)||'não informado')}</p></header>
      <dl>${etapa}${dado('Comissão bruta',R2(x.com))}${dado('Parte da Fortal',R2(x.emp))}</dl>
      <div class="rb-etapa">${estado(x,t,R.hoje)}</div>
      ${aberta(x,t,true)}
    </article>`;
}
function pintar(){
  const t = telas(), el = $('raReceber'); if(!t || !el) return;
  R = listas(t); if(E.aberto && !acha(E.aberto)) E.aberto = ''; const cel = CEL.matches, nAv = t.avisos ? t.avisos() : 0;
  const busca = `<input type="search" class="rb-busca" data-busca value="${esc(E.q)}" placeholder="Cliente, corretor ou construtora" aria-label="Procurar cliente, corretor ou construtora" autocomplete="off">`;
  const fim = `<div class="rb-fim"><button type="button" class="rb-bt" data-ir="installments">Todos os lançamentos</button><button type="button" class="rb-bt" data-ir="entradas">Régua da entrada</button></div>`;
  const filtrado=!!E.filtro;
  const titFiltro=filtrado ? (E.filtro.builder || (E.filtro.kind==='atraso'?'Construtora em atraso':E.filtro.kind==='entrada'?'Entrada vencida':E.filtro.kind==='parcela'?'Parcela vencida':E.filtro.kind==='semdata'?'Sem cronograma':'Pagamento / comissão')) : '';
  const header = `<div class="rb-ceu"><div class="rb-topo"><h1>Cobranças e comissões</h1>${cel?`<button type="button" class="rb-sino" data-ir="alerts" aria-label="${pl(nAv, 'aviso', 'avisos')}">${P.icone('avisos', 22)}${nAv?`<b>${nAv}</b>`: ''}</button>`: ''}${!cel?busca:''}${!cel&&comPlanilha()?'<button type="button" class="rb-bt" data-plan="">Planilhas</button>':''}</div><div class="rb-cols" role="group" aria-label="Listas de cobrança">${ABAS.map(([a,rot])=>`<button type="button" class="rb-aba rcm" data-aba="${a}" aria-pressed="${E.aba===a}"><b>${R[a].n}</b><span>${rot}</span><span>${rm(R[a].com)}</span></button>`).join('')}</div></div>`;
  const tag = filtrado ? `<div class="rcm-filter"><span><b>${esc(titFiltro)}</b></span><button type="button" data-limpar>Ver todas</button></div>`:'';
  const html = E.filtro?.executivo ? ficha(t) : header + tag + `<div class="rb-corpo rcm-one">${cel?busca:''}${coluna(E.aba,t)}</div>` + fim;
  if(html === ultimo && el.firstChild) return;
  const a = document.activeElement; let foco = '', pos = null;
  if(a && el.contains(a)){ const at = ['data-busca', 'data-abre', 'data-aba', 'data-copia', 'data-fecha', 'data-ir', 'data-venda', 'data-crono', 'data-plan'].find(k => a.hasAttribute(k)); if(at){ foco = `[${at}="${String(a.getAttribute(at)).replace(/["\\]/g, '\\$&')}"]`; if(at === 'data-busca') pos = a.selectionStart; } }
  ultimo = html; el.innerHTML = html;
  if(foco){ const f = el.querySelector(foco); if(f){ f.focus({preventScroll: true}); if(pos != null && f.setSelectionRange) try{ f.setSelectionRange(pos, pos); }catch(e){} } }
}
function desenhar(){
  const t = telas(), sec = $('sec-receber'); if(!t || !t.motor || !sec) return;
  let el = $('raReceber'); if(nivel() !== 'admin' && nivel() !== 'time'){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'raReceber'; sec.appendChild(el); ligar(el); ultimo = ''; }
  pintar();
}
function mostrarAberta(el){
  const li = E.aberto && [...el.querySelectorAll('[data-cli]')].find(x => x.dataset.cli === E.aberto); if(!li) return;
  const c = li.getBoundingClientRect(), pe = CEL.matches ? 76 : 0, sobra = innerHeight - pe - c.bottom; if(sobra >= 0 && c.top >= 0) return;
  const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches; window.scrollTo({top: scrollY + Math.max(Math.min(-sobra + 10, c.top - 10), c.top < 0 ? c.top - 10 : 0), behavior: calmo ? 'auto' : 'smooth'});
}
const acha = k => { for(const [a] of ABAS) for(const g of R[a].grupos) for(const x of g.xs) if(x.k === k) return x; return null; };
function ligar(el){
  el.addEventListener('click', e => {
    const q = s => e.target.closest(s), t = telas(); let b; if(!t) return;
    if(q('[data-queue]')){ E.filtro=null; E.aberto=''; E.q=''; t.ir('overview'); return; }
    if((b = q('[data-limpar]'))){ E.filtro=null; E.aberto=''; E.q=''; pintar(); return; }
    if((b = q('[data-aba]'))){ E.aba = b.dataset.aba; E.filtro=null; E.aberto = ''; pintar(); return; }
    if((b = q('[data-abre]'))){ E.aberto = E.aberto === b.dataset.abre ? '' : b.dataset.abre; E.copiou = ''; pintar(); mostrarAberta(el); return; }
    if((b = q('[data-fecha]'))){ E.abre[b.dataset.fecha] = !E.abre[b.dataset.fecha]; pintar(); return; }
    if((b = q('[data-copia]'))){ const k = b.dataset.copia, p = b.closest('.rb-ab').querySelector('.rb-msg'); if(p && t.copiar) t.copiar(p.textContent); E.copiou = k; pintar(); setTimeout(() => { if(E.copiou === k){ E.copiou = ''; if($('raReceber')) pintar(); } }, 2500); return; }
    if((b = q('[data-faz="cobrado"]'))){ const x = acha(b.dataset.k); if(x && t.acoes.cobradoLote) t.acoes.cobradoLote(daMensagem(x).map(y => ({id: y.s.id, idx: y.ps[0].idx}))); return; }
    if((b = q('[data-faz]'))){ const f = t.acoes && t.acoes[b.dataset.faz]; if(f) f(b.dataset.id, Number(b.dataset.idx)); return; }
    if((b = q('[data-crono]'))){ if(window.RadarCronograma && RadarCronograma.cronograma) RadarCronograma.cronograma(b.dataset.crono); return; }
    if((b = q('[data-venda]'))){ const [id, idx] = b.dataset.venda.split(':'); if(window.RadarCronograma) RadarCronograma.detalhe(id, Number(idx) || 0, `#raReceber [data-venda="${b.dataset.venda.replace(/["\\]/g, '\\$&')}"], #raReceber [data-abre]`); return; }
    if((b = q('[data-plan]'))){ if(comPlanilha()) RadarPlanilha.abrir(b.dataset.plan); return; }
    if((b = q('[data-ir]'))) t.ir(b.dataset.ir);
  });
  el.addEventListener('input', e => { if(e.target.matches('[data-busca]')){ E.q = e.target.value; E.aberto = ''; pintar(); } });
}
CEL.addEventListener('change', () => { if($('raReceber') && document.body.dataset.tela === 'receber') pintar(); });

window.RadarReceber = {
  desenhar(){ try{ desenhar(); }catch(e){ console.error(e); } },
  // abre a tela já numa lista ('falta', 'vencida' ou 'avencer'), com a busca preenchida se vier um nome
  abrir(aba, q, filtro){ if(ABAS.some(a => a[0] === aba)) E.aba = aba; E.q = q || ''; E.filtro=filtro||null; E.aberto = filtro&&filtro.selected||''; if(filtro&&filtro.grupo)E.abre[filtro.grupo]=true; const t = telas(); if(t && t.ir) t.ir('receber'); },
  fila(t){ return juntar(t); },
  limparSelecao(){ if(E.filtro?.executivo){ E.filtro=null; E.aberto=''; E.q=''; } },
  // quantas vendas pedem cobrança agora (o número do menu)
  pedem(){ const c = this.contas(); return c ? c.falta.grupos[0].xs.length + c.vencida.n : 0; },
  // os números das três listas, para o menu e para os testes
  contas(){ const t = telas(); if(!t || !t.motor) return null; const q = E.q, f=E.filtro; E.q = ''; E.filtro=null; try{ return listas(t); }finally{ E.q = q; E.filtro=f; } }
};
})();
