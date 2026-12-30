/* Cobranças por cliente e por repasse. O acesso pelo painel isola uma única ocorrência.
   A conciliação é restrita à construtora selecionada e à equipe do Radar. */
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
const diaProvisorio='Dia a confirmar · data de referência do mês';
const parcelaProgramada=p=>p.programado&&!p.boleto&&(p.idx>0||p.semEntrada);
const semEntrada=p=>p.semEntrada&&(p.fluxo||parcelaProgramada(p))&&!p.saldoFluxo;
const totalParcela=(ps,campo)=>moeda(S(ps,p=>moeda(p[campo])));
// A fila, a visão executiva e a ficha compartilham as parcelas do mês.
// Não modificar a linha original: ela também alimenta a carteira completa.
function recorteRepasse(x,mes,hoje){
  if(x.lista!=='falta')return x;
  const ps=mes?x.ps.filter(p=>mesRepasse(x.s,p)===mes):x.ps;
  if(!ps.length)return null;
  const p=ps[0],ref=valida(p.dataRecebimento);
  const pagou=valida(vinculaEntrada(p)?x.s.dataEntrada:x.s.clientePagou?.[p.idx]?.data)||
    valida(p.dataClientePagou)||(!parcelaProgramada(p)&&valida(p.dataCliente))||'';
  return {...x,ps,idx:p.idx,ref,dias:ref?dias(ref,hoje):0,pagou,
    com:totalParcela(ps,'comissao'),emp:totalParcela(ps,'empresa')};
}
function juntar(t,mes=''){
  const hoje = t.hoje(), m = t.motor, prazo = prazoEntrada(t.config()), fim = addD(hoje, HORIZONTE-1), L = {falta: [], vencida: [], avencer: []};
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const sc = m.schedule(s); if(sc.distrato) continue;
    const ab = sc.list.filter(p => !p.pago && !p.saldoFluxo && p.comissao > 0.005); if(!ab.length) continue;
    const x=(lista,grupo,tipo,ps,ref)=>{
      const k=lista+':'+s.id+(L[lista].at(-1)?.s===s?':'+tipo:'');
      L[lista].push({k,lista,grupo,tipo,s,sc,ps,ref,dias:ref?dias(ref,hoje):0,
        com:totalParcela(ps,'comissao'),emp:totalParcela(ps,'empresa')});
    };
    // A mesma classificação das linhas da conciliação. O período de repasse
    // nunca limita a fila de cobranças do cliente.
    const entrada=[], cli=[], pg=[], av=[];
    const dataCli=p=>valida(p.dataCliente)||valida(p.dataContrato);
    for(const p of ab){
      const sit=etapa(s,p,hoje);
      if(sit==='atraso'||sit==='espera')pg.push(p);
      else if(sit==='entrada')entrada.push(p);
      else if(sit==='parcela')cli.push(p);
      else if(sit==='futuro'&&dataCli(p)<=fim)av.push(p);
    }
    if(entrada.length){
      const v=vencEntrada(s,hoje,prazo),d=dias(v,hoje);
      if(d>0)x('vencida',d>VELHA?'velha':'recente','entrada',entrada,v);
      else if(v<=fim)x('avencer',semana(v,hoje),'entrada',entrada,v);
    }
    const porCliente=(a,b)=>dataCli(a).localeCompare(dataCli(b));
    if(cli.length){ cli.sort(porCliente); const d = dias(dataCli(cli[0]), hoje); x('vencida', d > VELHA ? 'velha' : 'recente', 'parcela', cli, dataCli(cli[0])); }
    if(av.length){ av.sort(porCliente); x('avencer', semana(dataCli(av[0]), hoje), 'parcela', av, dataCli(av[0])); }
    if(pg.length){
      const semData=m.regra?.(s.construtora)?.modo==='financiamento'||pg.some(p=>!valida(p.dataRecebimento)&&p.tipo==='Financiamento')?'financ':'cronograma';
      const grupos={atrasou:[],[semData]:[],prazo:[],depois:[]};
      for(const p of pg){
        const d=valida(p.dataRecebimento);
        grupos[!d?semData:d<hoje?'atrasou':d<=fim?'prazo':'depois'].push(p);
      }
      // Preservar a chave do grupo original. Filtrar suas parcelas antes
      // de calcular a soma, a data de referência e as ações da ficha.
      Object.entries(grupos).filter(([,ps])=>ps.length).forEach(([g,ps],i)=>{
        ps.sort((a,b)=>valida(a.dataRecebimento).localeCompare(valida(b.dataRecebimento)));
        const k='falta:'+s.id+(i?':'+g:'');
        const o=recorteRepasse({k,lista:'falta',grupo:g,tipo:'pago',s,sc,ps},mes,hoje);
        if(o)L.falta.push(o);
      });
    }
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
  const f=E.filtro, J=juntar(t,f?.executivo?f.mes:''), q=nz(E.q);
  const filtro=x=>!f||((!f.grupo||x.grupo===f.grupo)&&(!f.tipo||x.tipo===f.tipo)&&(!f.builder||nz(x.s.construtora)===nz(f.builder))&&(!f.id||String(x.s.id)===String(f.id))&&(!f.ref||x.ref===f.ref));
  const casa=x=>!q||nz([x.s.cliente, x.s.corretor, x.s.construtora, bonito(x.s.construtora), x.s.unidade, x.s.empreendimento].join(' | ')).includes(q);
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
// A mensagem e o registro da cobrança ficam limitados ao contrato aberto.
function daMensagem(x){
  const ys = x.varias || [x];
  return ys;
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
@media(max-width:820px){body[data-tela="receber"] .main{padding:0 0 96px}}
#raReceber .rc-work{
 --bg:#f3f5f9;--paper:#fff;--sub:#f6f8fb;--fg:#14223b;--mut:#54647b;--line:#dce3ee;--pick:#773f07;
 --red:#ae3031;--red-bg:#fdeaeb;--amber:#975900;--amber-bg:#fff2d8;--blue:#2a5ca1;--blue-bg:#e6f0ff;
 --green:#086754;--green-bg:#ddf5ea;--accent:#a27122;--gold:#e7bd6b;--shade:0 2px 5px #131d2a04;
 color:var(--fg);background:var(--bg);font:14px/1.4 var(--letra);font-variant-numeric:tabular-nums;
 padding:22px clamp(16px,2vw,36px) 34px;min-height:100vh;container-type:inline-size
}
:root[data-theme="dark"] #raReceber .rc-work{
 --bg:#0b1323;--paper:#141f33;--sub:#101a2d;--fg:#f2f5fb;--mut:#aebed4;--line:#2b3952;--pick:#edca85;
 --red:#ff9995;--red-bg:#402b38;--amber:#ffd08b;--amber-bg:#3d3427;--green:#78ddba;--green-bg:#183c38;
 --blue:#9ec7ff;--blue-bg:#223959;--accent:#e5b961;--shade:none
}
.rc-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;max-width:1640px;margin:auto}
.rc-top,.rc-top>div+div,.rc-bar,.rc-tot,.rc-nav,.rc-scope,.rc-export,.rc-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.rc-top>div>span{font-weight:700;font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:var(--accent)}
#raReceber .rc-top h1{font:700 clamp(25px,2vw,32px)/1.2 var(--letra);letter-spacing:-.8px;margin:4px 0 0}
#raReceber .rc-wrap :is(button,input,select){min-width:0;max-width:100%;font-family:var(--letra);-webkit-tap-highlight-color:transparent}
#raReceber .rc-wrap button:disabled{opacity:.5;cursor:default}
#raReceber .rc-btn,.rc-nav>button{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--line);border-radius:8px;font-size:13px;font-weight:600;padding:8px 12px;background:var(--paper);min-height:38px}
#raReceber .rc-primary{color:#192235;background:var(--gold);border-color:var(--gold);font-weight:700}
.rc-filtros{display:grid;grid-template-columns:1.05fr 1fr .82fr 1.45fr auto;gap:10px;align-items:end}
#raReceber .rc-wrap label{display:grid;gap:4px;min-width:0;color:var(--mut);font:600 12px/1.3 var(--letra);text-transform:none;letter-spacing:0}
#raReceber .rc-wrap :is(input,select){background:var(--paper);color:var(--fg);border:1px solid var(--line);height:38px;padding:0 9px;font-size:13px;border-radius:8px;text-overflow:ellipsis;width:100%}
#raReceber .rc-wrap input::placeholder{color:var(--mut)}
#raReceber .rc-wrap select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.rc-strip,.rc-cards{display:grid;grid-template-columns:minmax(0,1.32fr) repeat(4,minmax(0,1fr))}
.rc-strip{background:linear-gradient(110deg,#132a47 0%,#1d395b 56%,#1b3454);border-radius:14px;color:#f8fbff;border:1px solid #314e70;box-shadow:var(--shade);overflow:hidden}
.rc-cards{gap:10px;grid-template-columns:repeat(4,minmax(0,1fr))}
.rc-composicao{display:grid;gap:3px}
.rc-composicao span{display:flex;justify-content:space-between;gap:3px 8px;flex-wrap:wrap}
.rc-composicao span:last-child{border-top:1px solid #ffffff30;margin-top:2px;padding-top:4px}
.rc-composicao b{color:#fff;white-space:nowrap}
.rc-composicao .rc-vencido,.rc-composicao .rc-vencido b{color:#ffb5b1}
.rc-recortes{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#raReceber .rc-recortes button{font-size:12px;font-weight:600;border:1px solid var(--line);background:var(--paper);color:var(--fg);border-radius:7px;min-height:34px;padding:6px 10px}
#raReceber .rc-recortes button[aria-pressed=true]{border-color:var(--cor);color:var(--cor);background:var(--bgc)}
.rc-wrap [data-tom="red"]{--cor:var(--red);--bgc:var(--red-bg)}
.rc-wrap [data-tom="blue"]{--cor:var(--blue);--bgc:var(--blue-bg)}
.rc-wrap [data-tom="amber"]{--cor:var(--amber);--bgc:var(--amber-bg)}
.rc-wrap [data-tom="green"]{--cor:var(--green);--bgc:var(--green-bg)}
#raReceber :is(.rc-strip,.rc-cards)>button{display:grid;text-align:left;align-content:space-between;gap:5px;padding:16px clamp(12px,1.4vw,22px);position:relative;overflow-wrap:anywhere}
#raReceber :is(.rc-strip,.rc-cards)>button>span{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:13px;color:#d7e2f1}
#raReceber .rc-wrap i{font:400 20px/1 var(--letra);opacity:.8}
.rc-strip strong,.rc-cards strong{font-size:clamp(20px,1.7vw,29px);line-height:1.25;letter-spacing:-.65px}
.rc-strip small,.rc-cards small{font-size:12px;color:#c5d4e7;line-height:1.35}
.rc-strip button+button:before{content:"";position:absolute;inset:18px auto 18px 0;width:1px;background:#ffffff25}
.rc-strip button:first-child strong{color:#f6d692}
@container(min-width:901px){#raReceber .rc-strip>button{grid-template-rows:auto auto 1fr} .rc-strip small{align-self:end}}
#raReceber .rc-strip button[aria-pressed=true]{box-shadow:inset 0 -3px var(--gold);background:#ffffff09}
#raReceber .rc-cards button,.rc-box{border:1px solid var(--line);background:var(--paper);box-shadow:var(--shade);border-radius:12px}
#raReceber .rc-cards button{padding:12px 13px}
#raReceber .rc-cards button>span{color:var(--cor);font-weight:650;line-height:1.2}
.rc-cards strong{font-size:clamp(17px,1.46vw,25px)}
.rc-cards small,.rc-legenda,.rc-nav,.rc-export small,.rc-tot span{color:var(--mut);font-size:12px}
#raReceber .rc-cards button[aria-pressed=true]{border-color:var(--cor);box-shadow:0 0 0 1px var(--cor);background:var(--bgc)}
.rc-legenda{margin-top:-4px}
.rc-explica{padding:10px 14px;border-left:3px solid var(--cor);background:var(--bgc);color:var(--fg);font-size:13px;line-height:1.5}
.rc-bar,.rc-tot,.rc-foot{padding:12px 16px}
.rc-bar{border-bottom:1px solid var(--line);gap:12px}
.rc-bar>div{min-width:0;max-width:100%}
.rc-bar .rc-scope{align-items:end}
.rc-scope button{min-height:38px;color:var(--pick);font:600 13px var(--letra)}
.rc-export{gap:10px;justify-content:flex-end}
.rc-export>div{overflow-wrap:anywhere}
.rc-export small{display:block}
.rc-export span{font-size:12px;color:var(--pick);width:100%;text-align:right}
.rc-tot b,.rc-export b{font-size:14px}
.rc-tot span{margin-left:4px}
.rc-avisos{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}
#raReceber .rc-avisos .rc-btn{font-size:12px;padding:7px 10px;min-height:32px;color:var(--mut);background:var(--paper)}
#raReceber .rc-avisos .rc-btn[aria-pressed=true],#raReceber .rc-alerta{color:var(--amber);font-weight:650}
#raReceber .rc-avisos .rc-btn[aria-pressed=true]{border-color:currentColor;background:var(--amber-bg)}
.rc-atalhos{display:flex;flex-wrap:wrap;gap:5px}
#raReceber .rc-tot [data-previstos]{background:var(--amber-bg);color:var(--amber);border-color:transparent}
#raReceber .rc-tot [data-previstos]:hover{border-color:currentColor}
.rc-tot .rc-periodo{display:block;margin:3px 0 0;color:var(--fg);font-size:13px;font-weight:600}
#raReceber .rc-tot [data-repasses]{background:var(--blue-bg);color:var(--blue);border-color:transparent}
#raReceber .rc-tot [data-repasses]:hover{border-color:currentColor}
.rc-nav{gap:6px}
#raReceber .rc-nav button{padding:0 10px;min-height:30px;font:400 21px/1 var(--letra)}
.rc-foot{justify-content:flex-end;border-top:1px solid var(--line)}
#raReceber .rc-row{display:grid;align-items:center;grid-template-columns:1.45fr 1.22fr .95fr .94fr 1fr 1fr;gap:12px;width:100%;text-align:left;padding:13px 16px;font-size:13px;border-top:1px solid var(--line)}
.rc-row>span{min-width:0;overflow-wrap:anywhere}
.rc-row b{font-weight:650}
.rc-row small{display:block;margin-top:4px;color:var(--mut);font-size:12px;line-height:1.3}
.rc-data .rc-previsto{margin:0 0 2px;font-weight:600;color:var(--fg)}
.rc-pessoa b,.rc-valor b{font-size:14px}
.rc-etapa b{display:inline-block;border-radius:6px;padding:4px 7px;color:var(--cor);background:var(--bgc);font-size:12px;line-height:1.25}
.rc-valor,.rc-head>span:nth-last-child(-n+2){text-align:right}
.rc-acao{display:flex;align-items:center;justify-content:flex-end;gap:6px;color:var(--pick);font-weight:650;text-align:right}
#raReceber .rc-head{font-size:12px;color:var(--mut);background:var(--sub);font-weight:600;padding-block:9px}
.rc-zero{display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;padding:34px 16px}
#raReceber .rc-row[aria-expanded=true],.rc-detalhe{background:var(--sub)}
.rc-detalhe{padding:0 16px 4px}
.rc-detalhe dl{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;padding-block:12px;margin:0;border-top:1px solid var(--line)}
.rc-detalhe dt{font-size:12px;color:var(--mut)}
.rc-detalhe dd{margin:3px 0 0;font-size:13px;font-weight:600;overflow-wrap:anywhere}
.rc-detalhe .rb-bts{margin-bottom:12px}
.rc-detalhe .rb-bts>*,.rc-detalhe .rb-msg{border-radius:8px;font-size:13px}
@media(hover:hover){
 #raReceber .rc-wrap .rc-btn:hover,#raReceber .rc-cards button:hover,#raReceber .rc-nav button:enabled:hover{border-color:var(--accent)}
 #raReceber .rc-strip button:hover{background:#ffffff08}
 #raReceber button.rc-row:hover{background:var(--sub)}
}
@container(max-width:1140px){
 #raReceber .rc-strip>button{padding-inline:12px}
 #raReceber .rc-row{gap:9px;font-size:12px;padding-inline:12px}
 .rc-detalhe dl{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@container(max-width:900px){
 .rc-strip,.rc-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
 .rc-strip button:nth-child(even):before{display:none}
 .rc-strip button:first-child{grid-column:1/-1;grid-template-columns:1fr 1fr;align-items:center}
 .rc-strip button:first-child>span{grid-column:1/-1}
 .rc-strip button:first-child strong{font-size:clamp(17px,5cqi,26px)}
 .rc-strip button+button{border-top:1px solid #ffffff25}
 .rc-composicao{padding-left:10px;border-left:1px solid #ffffff25}
 .rc-composicao span{gap:0 5px}
 .rc-filtros{grid-template-columns:1fr 1fr 1fr}
 .rc-filtros label:nth-child(4){grid-column:1/3}
 .rc-export{justify-content:flex-start}
 .rc-export span{text-align:left}
 #raReceber .rc-head{display:none}
 #raReceber button.rc-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,.88fr);grid-template-areas:"pessoa etapa valor" "cliente data acao";gap:12px}
 .rc-pessoa{grid-area:pessoa}.rc-etapa{grid-area:etapa}.rc-cliente{grid-area:cliente}.rc-data{grid-area:data}.rc-valor{grid-area:valor}.rc-acao{grid-area:acao}
 .rc-valor b:before{content:"Comissão bruta";display:block;font-size:11px;color:var(--mut);font-weight:400}
}
@container(max-width:600px){
 .rc-wrap{gap:10px}
 .rc-top>div+div{justify-content:start;gap:5px}
 #raReceber .rc-btn{padding-inline:9px;font-size:12px}
 .rc-filtros button{justify-self:end}
 .rc-filtros label:nth-child(4){grid-column:1/3;grid-row:3;margin-right:84px}
 .rc-filtros>button{grid-column:2;grid-row:3}
 .rc-filtros{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 .rc-filtros label:first-child{grid-column:1/3}
 .rc-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 #raReceber :is(.rc-strip,.rc-cards)>button{padding:10px;gap:4px}
 #raReceber :is(.rc-strip,.rc-cards)>button>span{font-size:12px}
 .rc-cards small,.rc-strip small{font-size:11px}
 .rc-strip strong,.rc-cards strong{font-size:clamp(14px,4.4cqi,20px)}
 .rc-bar,.rc-foot,.rc-tot{padding:11px}
 .rc-tot span{display:block;margin:0}
 .rc-detalhe{padding-inline:12px}
 .rc-detalhe dl{grid-template-columns:repeat(2,minmax(0,1fr))}
 #raReceber button.rc-row{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);grid-template-areas:"pessoa valor" "etapa data" "cliente acao";gap:10px}
 .rc-data{text-align:right}
}
`;
const folha = document.createElement('style'); folha.textContent = CSS; document.head.appendChild(folha);

/* ---------- desenho ---------- */
const E = {aba: 'falta', q: '', aberto: '', abre: {}, copiou: '', filtro: null};
let R = null, ultimo = '';
// as planilhas (planilha.js): o fechamento de uma construtora e todas as comissões
const comPlanilha = () => !!(window.RadarPlanilha && RadarPlanilha.abrir && RadarPlanilha.pode());
const podeAgir = t => !!(t.acoes && t.acoes.pode && t.acoes.pode());
function baixa(x, p, rot){ return x.lista === 'falta' ? `<button type="button" class="ouro" data-faz="recebido" data-id="${esc(x.s.id)}" data-idx="${p.idx}">${rot || 'Recebi'}</button>` : `<button type="button" class="ouro" data-faz="${x.tipo === 'entrada' ? 'entradaPaga' : 'clientePagou'}" data-id="${esc(x.s.id)}" data-idx="${p.idx}">${rot || 'Cliente pagou'}</button>`; }
function aberta(x, t, emFicha=false){
  const conflito=x.alerta||(x.varias||[x]).some(y=>y.ps.some(p=>alertaData(y.s,y.tipo==='entrada'?'entrada':y.tipo==='parcela'?'parcela':'',valida(p.dataCliente),valida(p.dataRecebimento),valida(p.dataPago))));
  if(conflito){
    const p=x.ps[0], unico=x.tipo==='entrada'||x.ps.length===1;
    const conferir=podeAgir(t)&&unico&&x.lista!=='falta'?baixa(x,p,x.tipo==='entrada'?'Confirmar entrada':'Confirmar parcela'):'';
    return `<div class="rb-ab"><p class="rb-msg">Confira as datas de ${esc(x.tipo==='entrada'?'entrada':nomeDa(p))} no contrato antes de cobrar. O cronograma tem datas fora de ordem.</p><div class="rb-bts"><button type="button" data-venda="${esc(x.s.id)}:${p.idx}">Abrir a venda</button>${conferir}</div></div>`;
  }
  const ys = x.varias || [x], pode = podeAgir(t), msg = mensagem(x, t), p = x.ps[0], um = ys.length === 1 && (x.tipo === 'entrada' || x.ps.length === 1), semCrono = x.grupo === 'cronograma', cobra = x.lista === 'vencida' || x.grupo === 'atrasou', k = esc(x.k);
  const valorCli = x.tipo === 'entrada' ? S(ys, y => Number(y.s.entrada) || 0) : S(ys, y => S(y.ps, q => Number(q.valorCliente) || 0));
  const conta = [`Comissão de <b>${R2(x.com)}</b>${x.emp < x.com - 0.005 ? `, <b>${R2(x.emp)}</b> da Fortal` : ', toda da Fortal'}.`,
    x.lista !== 'falta' && valorCli > 0 ? `O cliente ${x.lista === 'vencida' ? 'deve' : 'paga'} ${R2(valorCli)}.` : '',
    ].filter(Boolean).join(' ');
  // mais de uma parcela ou mais de uma unidade: a baixa é uma por uma
  const cada = um ? '' : ys.flatMap(y => (x.tipo === 'entrada' ? [y.ps[0]] : y.ps).map(q => { const d = x.lista === 'falta' ? q.dataRecebimento : q.dataCliente, uni = ys.length > 1 ? `un. ${esc(unidade(y.s.unidade, y.s.construtora) || '?')}` : '';
    return `<div class="rb-cada"><span>${[uni, x.tipo === 'entrada' && uni ? '' : esc(nomeDa(q))].filter(Boolean).join(', ')}<small>${R2(x.tipo === 'entrada' ? y.com : moeda(q.comissao))}${x.tipo !== 'entrada' && d ? `, ${dia(d, R.hoje)}` : ''}${x.lista==='falta'&&q.diaAConfirmar===true?' · Dia a confirmar':''}</small></span>${pode ? baixa(y, q) : ''}</div>`; })).join('');
  const bts = [msg ? `<a class="cheia" data-zap href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button type="button" data-copia="${k}">${E.copiou === x.k ? 'Copiada' : 'Copiar'}</button>` : '',
    pode && semCrono ? `<button type="button" class="ouro" data-crono="${esc(x.s.id)}">Pôr o cronograma</button>` : '', pode && um ? baixa(x, p, semCrono ? 'Recebi uma parte' : '') : '',
    pode && um && x.lista === 'vencida' && !p.boleto ? `<button type="button" data-faz="novaData" data-id="${esc(x.s.id)}" data-idx="${p.idx}">Nova data</button>` : '',
    pode && cobra ? `<button type="button" data-faz="cobrado" data-k="${k}">Já cobrei</button>` : '', ys.length === 1 ? `<button type="button" data-venda="${esc(x.s.id)}:${p.idx}">Abrir a venda</button>` : '',
    x.lista === 'falta' && !FECHADOS.includes(x.grupo) && comPlanilha() ? `<button type="button" data-plan="${esc(RadarPlanilha.grupo(t.config(), x.s.construtora))}">Fechamento</button>` : ''].join('');
  return `<div class="rb-ab">${emFicha?'':`<p class="conta">${conta}</p>`}${msg ? `<p class="rb-msg">${esc(msg)}</p>` : ''}${cada}<div class="rb-bts">${bts}</div></div>`;
}
function ficha(t){
  const opcoes=R[E.aba].grupos.flatMap(g=>g.xs);
  const x=opcoes.find(y=>y.k===E.filtro?.selected) || (opcoes.length===1&&E.filtro?.id&&E.filtro?.grupo?opcoes[0]:null);
  const navegar=`<div class="rcm-filter"><button type="button" data-queue>‹ Voltar à fila</button><button type="button" data-limpar>Ver todas as cobranças</button></div>`;
  if(!x)return navegar+'<p class="rb-vazio" role="status">Esta ocorrência saiu da seleção. Volte à fila para ver as pendências atuais.</p>';
  const s=x.s, projeto=[bonito(s.construtora),nz(s.empreendimento)!==nz(s.construtora)?s.empreendimento:'',s.unidade?'Un. '+unidade(s.unidade,s.construtora):''].filter(Boolean).join(' · ');
  const aguardando=x.lista==='falta',emAtraso=x.lista==='vencida'||x.grupo==='atrasou';
  const rotulo=aguardando?({atrasou:'Repasse em atraso',cronograma:'Cronograma a definir',financ:'Financiamento',prazo:'Repasse no prazo',depois:'Repasse futuro'}[x.grupo]||'Repasse'):(x.tipo==='entrada'?'Entrada':'Parcela')+(emAtraso?' vencida':' a vencer');
  const vl=x.tipo==='entrada'?Number(s.entrada):x.ps.every(p=>Number(p.valorCliente)>0)?S(x.ps,p=>Number(p.valorCliente)):0;
  const dado=(titulo,valor)=>`<div><dt>${titulo}</dt><dd>${esc(valor)}</dd></div>`;
  const etapa=aguardando?dado('Repasse previsto',x.ref?dmy(x.ref):'Sem data'):dado(x.lista==='vencida'?'Valor vencido do cliente':'Valor do cliente',vl>0?R2(vl):'A conferir');
  const ajustes=aguardando?x.ps.map(p=>{
    const mes=mesRepasse(s,p);
    return mes&&mes!==p.dataRecebimento.slice(0,7)?'Fechamento de '+mesTxt(mes)+' · prazo original em '+dmy(p.dataRecebimento):'';
  }).filter(Boolean):[];
  if(aguardando&&x.ps.some(p=>p.diaAConfirmar===true))ajustes.push(diaProvisorio);
  return navegar+`<article class="rb-ficha" data-cli="${esc(x.k)}">
      <header><span class="${emAtraso?'al':'ou'}">${rotulo}</span><h1>${esc(bonito(s.cliente)||'Cliente sem nome')}</h1>
      <p>${esc(projeto||'Sem empreendimento')} · Corretor ${esc(bonito(s.corretor)||'não informado')}</p></header>
      <dl>${etapa}${dado('Comissão bruta',R2(x.com))}${dado('Parte da Fortal',R2(x.emp))}</dl>
      <div class="rb-etapa">${estado(x,t,R.hoje)}${[...new Set(ajustes)].map(a=>`<p><b>${esc(a)}</b></p>`).join('')}</div>
      ${aberta(x,t,true)}
    </article>`;
}
/* Uma linha de conciliação por lançamento. A lista agrupa entradas pendentes
   para a equipe tratar cada contrato uma única vez. */
const INICIO = {situacao:'tudo',grupo:'',base:'ref',mes:'',todosMeses:false,ultimoMes:'',pagina:0,q:'',aberto:'',copiou:'',filtro:null,nota:''};
Object.assign(E,INICIO);
const TAM = 12;
const CLASSES = {
  atraso:['Repasse em atraso','red','Cobrar construtora'],
  entrada:['Entrada a confirmar','amber','Conferir entrada'],
  parcela:['Parcela vencida','red','Conferir parcela'],
  espera:['Aguardando repasse','blue','Ver repasse'],
  programado:['Repasse programado','amber','Conferir fluxo'],
  futuro:['Parcelas a vencer','blue','Lembrar cliente'],
  recebido:['Comissão recebida','green','Ver recebimento'],
  revisar:['A revisar','amber','Revisar venda']
};
const FILTROS = {tudo:'Todas as situações',aberto:'Total em aberto',falta:'A receber',aConfirmar:'A confirmar',cliente:'Depende do cliente',vencida:'Vencidas do cliente',avencer:'A vencer em 30 dias',semdata:'Repasse sem data',sembaixa:'Recebidas sem data',datas:'Conferir datas',...Object.fromEntries(Object.entries(CLASSES).map(([k,v])=>[k,v[0]]))};
const DATAS = {ref:'Data da etapa',dc:'Parcela do cliente',cp:'Pagamento do cliente',pr:'Fechamento do repasse',cronograma:'Repasse previsto no cronograma',pg:'Comissão recebida'};
const EXPLICA = {
  aConfirmar:'Confira a entrada ou a parcela do cliente antes de cobrar o repasse. As datas são previsões.',
  atraso:'O cliente pagou. <b>A data prevista já passou</b> e a Fortal ainda não registrou o repasse.',
  espera:'O cliente pagou. O repasse está previsto <b>para hoje ou para uma data futura</b>. Se estiver <b>sem data</b>, confirme a previsão com a construtora.',
  programado:'A data vem do <b>cronograma da construtora</b>. O pagamento da parcela do cliente ainda precisa de confirmação. Se a data já passou, confira o repasse com a construtora.',
  falta:'O cliente pagou e a comissão ainda está em aberto. Os atrasados aparecem primeiro. “Aguardando” inclui os repasses sem data.',
  datas:'Há datas fora da ordem esperada. Compare o contrato e o comprovante antes de cobrar. Estes itens já estão nos totais das próprias situações.',
  sembaixa:'O Radar já registrou a comissão como recebida. Confira a data do crédito para incluí-la no mês correto.',
  semdata:'O cliente pagou. <b>Confirme a data do repasse</b> com a construtora.'
};
const moeda = n=>Math.round((Number(n)||0)*100+1e-6)/100;
const soma = xs=>moeda(S(xs,x=>x.com));
const somaFortal=xs=>moeda(S(xs,x=>x.emp));
const valida = s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s:'';
function deGrupo(cfg,s){
  const nome=window.RadarPlanilha?.grupo(cfg,s.construtora)||bonito(s.construtora)||'Sem construtora';
  return nz(nome)==='jra'?'JRA':nome;
}
// A entrada cobre apenas o primeiro repasse de um cronograma com entrada.
const vinculaEntrada=p=>!p.saldoFluxo&&!p.boleto&&!parcelaProgramada(p)&&((!p.semEntrada&&p.idx===0)||p.programado||p.aDefinir);
function confirmacao(s,p){
  if(p.saldoFluxo||(s.semEntrada&&vinculaEntrada(p)))return false;
  if(vinculaEntrada(p))return s.entradaPaga===true||s.entradaPaga!==false&&nz(s.statusEntrada)==='pago';
  const c=s.clientePagou?.[p.idx];
  return !!(c?.pago&&!c.auto);
}
// O fechamento muda apenas a competência de um repasse em aberto. Ao
// alterar o prazo, retirar a confirmação ou dar baixa, vale a data real.
function mesRepasse(s,p){
  const d=p.dataRecebimento;
  if(typeof d!=='string'||!valida(d))return '';
  const data=new Date(d+'T00:00:00Z');
  if(!Number.isFinite(data.getTime())||data.toISOString().slice(0,10)!==d)return '';
  const f=s.fechamentoRepasse?.[p.idx];
  return !p.pago&&f?.previsto===d&&typeof f.mes==='string'&&/^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/.test(f.mes)&&confirmacao(s,p)
    ?f.mes:d.slice(0,7);
}
const cliente = s=>(RG?.nomeLimpo ? RG.nomeLimpo(s.cliente) : String(s.cliente||'').trim())||'Sem nome';
const pagoCliente = x=>(x.sit==='atraso'||x.sit==='espera')&&x.confirmado;
const fechamentoAjustado=x=>pagoCliente(x)&&x.mesRepasse&&x.mesRepasse!==x.pr.slice(0,7);
const emCliente = x=>['entrada','parcela','futuro'].includes(x.sit);
const contas = xs=>pl(new Set(xs.map(x=>x.s.id)).size,'venda','vendas');
const duracao = x=>x.dias>0?pl(x.dias,'dia','dias')+' atrás':x.dias===0?'Hoje':'Em '+pl(-x.dias,'dia','dias');
const formatoMes = new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'});
const mesTxt = d=>d==='sem'?'Sem data':d?formatoMes.format(new Date(d+'-01T12:00:00Z')):'Todo o período';
// Fonte única das etapas visuais, inclusive no cronograma e nas carteiras.
function etapa(s,p,hoje){
  if(p.pago)return 'recebido';
  if(p.saldoFluxo)return 'revisar';
  if(!semEntrada(p)&&s.entradaPaga===false)return 'entrada';
  const dc=valida(p.dataCliente)||valida(p.dataContrato),pr=valida(p.dataRecebimento);
  if(confirmacao(s,p))return pr&&pr<hoje?'atraso':'espera';
  if(parcelaProgramada(p))return 'programado';
  if(s.semEntrada&&p.programado&&!p.boleto)return 'revisar';
  if(vinculaEntrada(p)||!dc||p.status==='aguardando'||p.clientePagou)return 'revisar';
  return dc<hoje?'parcela':'futuro';
}
// Alertas de conciliação são uma camada de revisão, sem criar ou alterar lançamentos.
function alertaData(s,sit,dc,pr,pg){
  const venda=valida(s.dataVenda),entrada=valida(s.dataEntrada);
  if(pg&&venda&&pg<venda)return 'Baixa anterior à venda';
  if(sit==='parcela'&&dc&&venda&&dc<venda)return 'Parcela anterior à venda';
  if(sit==='entrada'&&pr&&entrada&&pr<entrada)return 'Repasse antes da entrada prevista';
  return '';
}
function registros(t){
  const hoje=t.hoje(),cfg=t.config(),prazo=prazoEntrada(cfg),X=[];
  for(const s of t.vendas()||[]){
    if(!s||s.excluida)continue;
    const sc=t.motor.schedule(s),dona=deGrupo(cfg,s),ps=sc.list.slice();
    if(!sc.distrato && sc.restante>.005 && !ps.some(p=>p.saldoFluxo&&!p.pago)){
      ps.push({idx:-1,tipo:'Saldo sem parcelas',comissao:sc.restante,saldoFluxo:true});
    }
    const primeiro=ps.find(p=>p.comissao>.005&&!p.pago&&!p.saldoFluxo);
    for(const p of ps){
      if(!(p.comissao>.005)||(sc.distrato&&!p.pago))continue;
      const saldo=!!p.saldoFluxo, porEntrada=vinculaEntrada(p);
      const aguarda=!saldo&&!p.pago&&!semEntrada(p)&&s.entradaPaga===false;
      const ent=aguarda&&p===primeiro, venc=aguarda?valida(vencEntrada(s,hoje,prazo)):'';
      const confirmado=confirmacao(s,p);
      const cp=confirmado?valida(porEntrada?s.dataEntrada:s.clientePagou?.[p.idx]?.data):'';
      const dc=parcelaProgramada(p)?'':valida(p.dataContrato)||(ent?venc:valida(p.dataCliente));
      const pr=valida(p.dataRecebimento),pg=p.pago?valida(p.dataPago):'';
      const sit=etapa(s,p,hoje);
      const ref=sit==='entrada'?venc:sit==='recebido'?pg:sit==='revisar'?'':confirmado||sit==='programado'?pr:valida(p.dataCliente)||dc;
      const lista=sit==='programado'?'programado':sit==='atraso'||sit==='espera'?'falta':ref&&ref<hoje?'vencida':'avencer';
      const grupo=sit==='atraso'?'atrasou':sit==='espera'&&!pr?(p.tipo==='Financiamento'?'financ':'cronograma'):lista==='falta'?'prazo':lista==='vencida'?'recente':'semana';
      const tipo=lista==='programado'?'programado':lista==='falta'?'pago':sit==='entrada'?'entrada':'parcela';
      const nome=p.programado&&!p.boleto?'Repasse '+(p.idx+1):p.boleto?'Boleto '+(p.idx+1):p.tipo||'Parcela';
      const valor=parcelaProgramada(p)?0:moeda(p.valorCliente);
      const situacao=saldo?'Sem parcela vinculada':confirmado?(porEntrada?'Entrada paga':'Pagamento confirmado'):
        sit==='programado'?'Parcela sem confirmação':
        sit==='entrada'&&ent?'Entrada a confirmar':p.pago?'Sem confirmação separada':
        sit==='parcela'||sit==='entrada'&&!porEntrada&&dc&&dc<hoje?'Vencida sem confirmação':
        sit==='futuro'||sit==='entrada'&&!porEntrada&&dc?'A vencer':sit==='entrada'?'Aguarda entrada':'A conferir';
      X.push({k:'r:'+s.id+':'+p.idx,s,sc,p,ps:[p],alerta:alertaData(s,sit,dc,pr,pg),sit,dona,ref,dc,cp,pr,pg,valor,nome,situacao,confirmado,lista,grupo,tipo,pagou:cp,
        mesRepasse:mesRepasse(s,p),dias:ref?dias(ref,hoje):0,com:moeda(p.comissao),emp:moeda(p.empresa)});
    }
  }
  return X;
}
function combina(x,sit,hoje){
  switch(sit){
    case 'tudo':return true;
    case 'aberto':return x.sit!=='recebido';
    case 'falta':return pagoCliente(x);
    case 'aConfirmar':return !x.p.pago&&!x.p.saldoFluxo&&!pagoCliente(x);
    case 'cliente':return emCliente(x);
    case 'semdata':return pagoCliente(x)&&!x.pr;
    case 'datas':return !!x.alerta;
    case 'sembaixa':return x.sit==='recebido'&&!x.pg;
    case 'vencida':return emCliente(x)&&x.ref&&x.ref<hoje;
    case 'avencer':return emCliente(x)&&x.ref>=hoje&&x.ref<=addD(hoje,HORIZONTE-1);
    default:return x.sit===sit;
  }
}
function ordenadas(xs){
  const ordem=Object.keys(CLASSES), entradas=new Map(), agrupadas=[];
  for(const x of xs){
    if(x.sit!=='entrada'||E.situacao==='datas'||E.situacao==='aConfirmar'){agrupadas.push(x);continue;}
    let y=entradas.get(x.s.id);
    if(!y){y={...x,ps:[],com:0,emp:0};entradas.set(x.s.id,y);agrupadas.push(y);}
    if(x.alerta&&!y.alerta)y.alerta=x.alerta;
    y.ps.push(x.p);y.com+=x.com;y.emp+=x.emp;
  }
  return agrupadas.sort((a,b)=>ordem.indexOf(a.sit)-ordem.indexOf(b.sit)||
    (a.sit==='recebido'?b.ref.localeCompare(a.ref):(a.ref||'9').localeCompare(b.ref||'9'))||b.com-a.com);
}
const porRepasse=sit=>['falta','atraso','espera','semdata','aConfirmar'].includes(sit);
const rotuloCurto=mes=>C.fmt.MES3[Number(mes.slice(5))-1].toLowerCase()+'/'+mes.slice(2,4);
function mesAtalho(t){
  if(E.mes&&E.mes!=='sem')return E.mes;
  if(E.ultimoMes)return E.ultimoMes;
  const {ano,mes}=t.periodo?.()||{};
  return ano>=1900&&ano<2200&&mes>=1&&mes<=12?ano+'-'+String(mes).padStart(2,'0'):t.hoje().slice(0,7);
}
function modelo(t){
  const hoje=t.hoje(), q=nz(E.q);
  // Os nomes recebidos do executivo são os da venda, não o agrupamento
  // de construtoras usado para as planilhas. Conservar os dois recortes.
  const nome=s=>String(s??'').trim()||'Não informado';
  const tudo=registros(t).filter(x=>(!E.filtro?.broker||nome(x.s.corretor)===E.filtro.broker)&&
    (!E.filtro?.builder||nome(x.s.construtora)===E.filtro.builder));
  const grupos=[...new Set(tudo.map(x=>x.dona))].sort((a,b)=>(b==='JRA')-(a==='JRA')||a.localeCompare(b,'pt-BR'));
  const anos=new Set(C.anos(t,tudo));
  const dataBase=(x,base)=>base==='pr'&&pagoCliente(x)?x.mesRepasse:base==='cronograma'?x.pr:x[base];
  for(const d of [E.mes,...tudo.map(x=>dataBase(x,E.base))]){
    const ano=Number(d?.slice(0,4));
    if(ano>=1900&&ano<2200)anos.add(ano);
  }
  const meses=[...anos].sort((a,b)=>a-b).flatMap(ano=>Array.from({length:12},(_,i)=>ano+'-'+String(i+1).padStart(2,'0')));
  if(E.grupo&&!grupos.includes(E.grupo))grupos.push(E.grupo);
  const filtradas=tudo.filter(x=>(!E.grupo||x.dona===E.grupo)&&
    (!q||nz([x.s.cliente,x.s.corretor,x.dona,x.s.construtora,x.s.unidade,x.s.empreendimento,x.nome].join(' ')).includes(q)));
  const periodo=(base,mes)=>mes?filtradas.filter(x=>(dataBase(x,base).slice(0,7)||'sem')===mes):filtradas;
  const escopo=periodo(E.base,E.mes);
  const seleciona=sit=>escopo.filter(x=>combina(x,sit,hoje));
  const selecionadas=seleciona(E.situacao),linhas=ordenadas(selecionadas);
  // A aba começa com a carteira completa. Só o cartão de repasses já aponta
  // para o mês do painel. O clique reutiliza exatamente o recorte exibido.
  const mes=E.mes||(E.todosMeses?'':mesAtalho(t));
  const base=(porRepasse(E.situacao)||E.base==='cronograma')&&E.mes?E.base:'pr';
  const repasses={mes,base,linhas:periodo(base,mes).filter(pagoCliente)};
  return {hoje,grupos,meses,seleciona,selecionadas,linhas,repasses};
}

/* Planilha externa. Somente uma construtora, sem informações dos corretores,
   notas internas, telefones ou divisão da comissão. Valores em reais. */
function conciliacao(m){
  const X=m.selecionadas.slice().sort((a,b)=>(a.dc||'9').localeCompare(b.dc||'9')||a.sit.localeCompare(b.sit)||a.nome.localeCompare(b.nome));
  if(!E.grupo||!X.length||X.some(x=>x.dona!==E.grupo))return;
  const c=(v,e='tx',f)=>({v,e,f}),dt=v=>c(v,'dt'),din=v=>c(v,'din');
  const titulo='Fortal · Conciliação com '+E.grupo+' · '+dmy(m.hoje);
  const filtro=FILTROS[E.situacao]+' · '+mesTxt(E.mes)+(E.mes?' por '+DATAS[E.base].toLowerCase():'')+(E.q||E.filtro?.broker||E.filtro?.builder?' · seleção parcial':'');
  const cab=['Projeto','Unidade','Cliente','Lançamento','Data da parcela¹','Valor do cliente','Situação do cliente','Pago pelo cliente','Comissão bruta','Repasse previsto','Recebido pela Fortal','Etapa','Conferência da construtora','Observações da construtora'];
  const linhas=[[c(titulo,'titulo')],[c(filtro,'sub')],[c('¹ Data do contrato ou referência no Radar. A data pode ser estimada. Preencha as duas últimas colunas para a conferência.','sub')],cab.map(v=>c(v,'cab'))];
  X.forEach(x=>{
    const {s}=x;
    const projeto=[s.construtora,nz(s.construtora)!==nz(s.empreendimento)?s.empreendimento:''].filter(Boolean).join(' · ');
    linhas.push([c(projeto),c(unidade(s.unidade,s.construtora)),c(cliente(s)),c(x.nome),dt(x.dc),din(x.valor>0?x.valor:''),
      c(x.situacao),dt(x.cp),din(x.com),dt(x.pr),dt(x.pg),c(CLASSES[x.sit][0],['atraso','parcela'].includes(x.sit)?'al':'tx'),c(''),c('')]);
  });
  const fim=linhas.length;
  const resumo=[[c(titulo,'titulo')],[c(filtro,'sub')],[],[c('Etapa','cab'),c('Lançamentos','cabD'),c('Comissão bruta','cabD')]];
  const comPrograma=X.some(x=>x.sit==='programado');
  const abertas=['atraso','espera','entrada','parcela','futuro','revisar'];
  if(comPrograma)abertas.push('programado');
  for(const k of [...abertas,'recebido']){
    const xs=X.filter(x=>x.sit===k),a='A'+(resumo.length+1),intervalo='Parcelas!$L$5:$L$'+fim;
    resumo.push([c(CLASSES[k][0]),c(xs.length,null,'COUNTIF('+intervalo+','+a+')'),c(soma(xs),'din','SUMIF('+intervalo+','+a+',Parcelas!$I$5:$I$'+fim+')')]);
  }
  const total=(rot,teste,ini,f)=>{const xs=X.filter(teste);return [c(rot,'tot'),c(xs.length,'tot','SUM(B'+ini+':B'+f+')'),c(soma(xs),'totD','SUM(C'+ini+':C'+f+')')];};
  if(!comPrograma)resumo.push([]);
  resumo.push(total('A receber',pagoCliente,5,6),
    total('Depende do cliente',emCliente,7,9),total('Total em aberto',x=>x.sit!=='recebido',5,4+abertas.length),[],
    [c('O total em aberto inclui repasses programados, valores que dependem do cliente e itens a revisar.','sub')],
    [c('A primeira linha de totais inclui repasses em atraso, no prazo e sem data.','sub')],
    [c('O valor do cliente é o da parcela cadastrada. Confirme o pagamento com a construtora.','sub')]);
  return {abas:[{nome:'Resumo',larg:[38,18,23],linhas:resumo},
    {nome:'Parcelas',larg:[32,16,38,24,20,22,31,22,22,22,23,28,31,40],linhas,fixo:4,filtro:'A4:N'+fim,deitada:true}]};
}
function baixar(t){
  if(!comPlanilha()||!['admin','time'].includes(nivel()))return;
  if(!E.grupo){E.nota='Escolha uma construtora para baixar a conciliação.';pintar();$('rbGrupo')?.focus();$('rbGrupo')?.scrollIntoView({block:'center'});return;}
  try{
    const livro=conciliacao(modelo(t));
    if(!livro){E.nota='Nenhum lançamento para exportar com esses filtros.';pintar();return;}
    const blob=new Blob([RadarPlanilha.xlsx(livro)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='Fortal - '+E.grupo.replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,60)+' - '+t.hoje()+'.xlsx';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    E.nota='Download solicitado. Confira a planilha antes de compartilhar.';
  }catch(e){E.nota='Não foi possível gerar a planilha. Tente novamente.';}
  pintar();
}

const repasseMensal=()=>['pr','cronograma'].includes(E.base)&&E.mes&&E.mes!=='sem';
function cartao(m,k){
  const [rot,tom]=CLASSES[k]||[FILTROS[k],'blue'];
  if(k==='falta'){
    const {linhas,mes,base}=m.repasses, mensal=['pr','cronograma'].includes(base)&&mes&&mes!=='sem';
    const quando=mes==='sem'?'Sem data':mes?rotuloCurto(mes):'Todos os meses';
    const atrasos=linhas.filter(x=>x.sit==='atraso'), aguardando=linhas.filter(x=>x.sit==='espera');
    return `<button type="button" data-sit="falta" data-tom="blue" aria-pressed="${E.situacao===k}">
      <span>${rot} · ${quando}${mensal?(base==='pr'?' · Fechamento':' · Cronograma'):''}<i aria-hidden="true">›</i></span><strong>${R2(soma(linhas))}</strong>
      <small class="rc-composicao"><span class="${atrasos.length?'rc-vencido':''}">Em atraso <b>${R2(soma(atrasos))}</b></span>
      <span>${mensal?'No prazo':'Aguardando'} <b>${R2(soma(aguardando))}</b></span>
      <span>Parte da Fortal <b>${R2(somaFortal(linhas))}</b></span></small></button>`;
  }
  const linhas=m.seleciona(k);
  const texto=k==='entrada'?pl(new Set(linhas.filter(x=>x.dias>0).map(x=>x.s.id)).size,'vencida','vencidas'):
    k==='programado'?linhas.filter(x=>x.dias>0).length+' a conferir':
    pl(linhas.length,'lançamento','lançamentos');
  return `<button type="button" data-sit="${k}" data-tom="${tom}" aria-pressed="${E.situacao===k}">
    <span>${rot}<i aria-hidden="true">›</i></span><strong>${R2(soma(linhas))}</strong><small>${contas(linhas)} · ${texto}</small></button>`;
}
function mais(x,t){
  const programado=x.sit==='programado';
  const proximo=programado?(x.dias>0?'A data prevista passou. Confira com a construtora se houve repasse.':'Confira o cronograma da construtora e a confirmação individual da parcela.'):
    x.sit==='revisar'?'Confira o contrato e o cronograma desta venda.':x.sit==='recebido'?
    (x.sc.distrato?'Comissão recebida antes do distrato.':'Recebimento registrado no Radar.'):estado(x,t,R.hoje);
  const detalhe=(k,v)=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
  const btn=`<div class="rb-bts"><button type="button" data-venda="${esc(x.s.id)}:${Math.max(x.p.idx,0)}">${programado?'Ver cronograma':'Abrir a venda'}</button></div>`;
  const inativo=programado||['recebido','revisar'].includes(x.sit);
  return `<div class="rc-detalhe"><dl>
    ${x.alerta?detalhe('Venda',valida(x.s.dataVenda)?dmy(x.s.dataVenda):'Sem data'):''}
    ${detalhe('Corretor',x.s.corretor||'Não informado')}
    ${detalhe('Construtora',x.dona)}
    ${detalhe('Parcela do cliente',x.dc?dmy(x.dc):'Sem data')}
    ${detalhe('Pagamento do cliente',x.cp?dmy(x.cp):x.situacao)}
    ${detalhe('Repasse previsto',(x.pr?dmy(x.pr):'Sem data')+(x.p.diaAConfirmar===true?' · '+diaProvisorio:''))}
    ${fechamentoAjustado(x)?detalhe('Mês de fechamento',mesTxt(x.mesRepasse)):''}
    ${detalhe('Recebido pela Fortal',x.pg?dmy(x.pg):x.p.pago?'Sem data':'Em aberto')}
    </dl>${x.alerta?`<p><b>${esc(x.alerta)}.</b> Confira a data no contrato antes de cobrar ou dar baixa.</p>`:`<p>${proximo}</p>`}${inativo?btn:aberta(x,t)}</div>`;
}
function item(x,t){
  const {s,p}=x,[rot,tom,acao]=CLASSES[x.sit],on=E.aberto===x.k,consulta=x.sit==='entrada',valor=consulta?Number(s.entrada):x.valor;
  const data=x.ref?dmy(x.ref):'Sem data', obs=consulta?(x.dias>0?'Há '+pl(x.dias,'dia','dias'):duracao(x)):
    x.sit==='programado'?(x.dias>0?'Data passada · conferir':x.pr?duracao(x):'Confirmar data'):
    x.sit==='atraso'||x.sit==='parcela'?pl(x.dias,'dia','dias')+' de atraso':
    x.sit==='recebido'?'Recebida':x.sit==='revisar'?p.saldoFluxo?'Saldo sem parcelas':'Conferir cadastro':
    x.sit==='futuro'||x.ref?duracao(x):x.grupo==='financ'?'Financiamento':'Falta cronograma';
  const nome=consulta?'Entrada':x.sit==='revisar'&&p.saldoFluxo?'Saldo a definir':x.nome;
  const info=consulta?'Sem confirmação':x.confirmado?x.situacao+(x.cp?' · '+dmy(x.cp):''):x.situacao;
  const repasse=x.sit==='espera'||x.sit==='atraso'||x.sit==='programado';
  const quem=repasse?quemPaga(t,s)||x.dona:curtoNome(s.corretor);
  const valorCom=consulta&&x.ps.length>1?pl(x.ps.length,'lançamento','lançamentos'):quem;
  const projeto=[obra(s),s.empreendimento&&nz(s.empreendimento)!==nz(s.construtora)?s.empreendimento:''].filter(Boolean).join(' · ');
  return `<li data-cli="${esc(x.k)}" data-tom="${tom}" data-com="${x.com.toFixed(2)}" data-etapa="${x.sit}">
    <button class="rc-row" type="button" data-abre="${esc(x.k)}" aria-expanded="${on}">
      <span class="rc-pessoa"><b>${esc(cliente(s))}</b><small>${esc(projeto)}</small></span>
      <span class="rc-etapa"><b>${x.sit==='espera'&&repasseMensal()?'Repasse no prazo':rot}</b><small>${esc(info)}</small>${x.alerta?`<small class="rc-alerta">${esc(x.alerta)}</small>`:''}</span>
      <span class="rc-cliente"><b>${esc(nome)}</b><small>${x.sit==='programado'?'Cronograma da construtora':valor>0?R2(valor):'Valor a conferir'}</small></span>
      <span class="rc-data">${repasse?'<small class="rc-previsto">Repasse previsto</small>':''}<b>${data}</b><small>${esc(obs)}</small>
        ${fechamentoAjustado(x)?`<small class="rc-alerta">Fechamento · ${rotuloCurto(x.mesRepasse)}</small>`:''}
        ${repasse&&p.diaAConfirmar===true?`<small class="rc-alerta">${diaProvisorio}</small>`:''}</span>
      <span class="rc-valor"><b>${R2(x.com)}</b><small>${esc(valorCom)}</small></span>
      <span class="rc-acao">${on?'Fechar':x.alerta?'Conferir datas':acao} <i aria-hidden="true">${on?'−':'+'}</i></span>
    </button>${on?mais(x,t):''}</li>`;
}
const opcao=(v,n,a)=>`<option value="${esc(v)}"${a===v?' selected':''}>${esc(n)}</option>`;
const selecao=(k,n,op,extra='')=>`<label>${n}<select data-selecao="${k}" ${extra}>${op.map(([v,l])=>opcao(v,l,E[k])).join('')}</select></label>`;
const repassesDoMes=(mes,sit='falta')=>E.base==='pr'&&E.situacao===sit&&E.mes===mes;
function painel(t){
  const m=R=modelo(t), total=m.linhas.length;
  const avisos=[['datas','Conferir datas'],['sembaixa','Recebidas sem data']].map(([k,n])=>{
    const casos=m.seleciona(k);if(!casos.length)return '';
    return `<button type="button" data-sit="${k}" class="rc-btn" aria-pressed="${E.situacao===k}">${n} · ${pl(casos.length,'lançamento','lançamentos')}</button>`;
  }).join('');
  const mesAtual=mesAtalho(t),rotuloMes=rotuloCurto(mesAtual);
  const periodo=E.mes?mesTxt(E.mes)+' · '+DATAS[E.base]:'Todos os meses';
  const recorte=[E.filtro?.broker&&'Corretor · '+E.filtro.broker,E.filtro?.builder&&'Construtora · '+E.filtro.builder].filter(Boolean).join('   /   ');
  const explica=E.situacao==='falta'&&repasseMensal()
    ?'O cliente pagou. A Fortal ainda não registrou o recebimento dos repasses '+(E.base==='pr'?'do fechamento de ':'previstos no cronograma para ')+'<b>'+esc(mesTxt(E.mes))+'</b>. O prazo original determina o atraso.'
    :E.situacao==='espera'&&repasseMensal()?'O cliente pagou. O prazo original de repasse vence hoje ou em uma data futura.'
    :EXPLICA[E.situacao];
  const recortes=[['falta','A receber','blue'],['atraso','Em atraso','red'],['espera',repasseMensal()?'No prazo':'Aguardando','blue'],['semdata','Sem data','amber']];
  const atalhos=recortes.some(([k])=>k===E.situacao)?`<div class="rc-recortes" role="group" aria-label="Filtrar repasses">${recortes.map(([k,nome,cor])=>{
    const linhas=m.seleciona(k);
    if(k==='semdata'&&!linhas.length&&E.situacao!==k)return '';
    return `<button type="button" data-recorte="${k}" data-tom="${cor}" aria-pressed="${E.situacao===k}">${nome} · ${linhas.length}</button>`;
  }).join('')}</div>`:'';
  const pags=Math.max(1,Math.ceil(total/TAM));
  E.pagina=Math.max(0,Math.min(E.pagina,pags-1));
  const ini=E.pagina*TAM,visiveis=m.linhas.slice(ini,ini+TAM);
  if(!visiveis.some(x=>x.k===E.aberto))E.aberto='';
  const nAv=CEL.matches&&t.avisos?t.avisos():0;
  const exportar=comPlanilha()?`<div class="rc-export">
    <div><b>${E.grupo?'Conciliação · '+esc(E.grupo):'Conciliação por construtora'}</b><small>${E.grupo?pl(m.selecionadas.length,'lançamento selecionado','lançamentos selecionados')+' · Todas as páginas · Sem dados de corretores':'Escolha uma construtora para baixar a seleção em Excel.'}</small></div>
    <button type="button" class="rc-btn rc-primary" data-conc ${E.grupo&&!m.selecionadas.length?'disabled':''}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 15v5h16v-5"/></svg>Baixar conciliação</button>
    ${E.nota?`<span role="status">${esc(E.nota)}</span>`:''}</div>`:'';
  const txt=total?`${ini+1}–${Math.min(ini+TAM,total)} de ${total}`:'Sem resultados';
  const paginacao=`<div class="rc-nav"><span>${txt}</span><button type="button" aria-label="Página anterior" data-pag="-1" ${!ini?'disabled':''}>‹</button><button type="button" aria-label="Próxima página" data-pag="1" ${E.pagina>=pags-1?'disabled':''}>›</button></div>`;
  return `<div class="rc-work"><div class="rc-wrap">
    <header class="rc-top"><div><span>Fortal · Comissão bruta</span><h1>Receber e cobrar</h1></div><div>
      <button type="button" class="rc-btn" data-ir="installments">Todos os lançamentos</button>
      <button type="button" class="rc-btn" data-ir="entradas">Régua da entrada</button>
      ${comPlanilha()?'<button type="button" class="rc-btn" data-plan="">Planilhas internas</button>':''}
      ${CEL.matches?`<button type="button" class="rc-btn" data-ir="alerts" aria-label="Ver avisos">${P.icone('avisos',18)} ${nAv}</button>`:''}</div>
    </header>
    ${recorte?`<div class="rc-avisos"><button type="button" class="rc-btn" data-remover-equipe>${esc(recorte)} · Remover filtros da visão executiva</button></div>`:''}
    <div class="rc-filtros">
      ${selecao('grupo',E.nota&&!E.grupo?'Escolha a construtora da planilha':'Construtora',[['','Todas as construtoras'],...m.grupos.map(g=>[g,g])],'id="rbGrupo"')}
      ${selecao('base','Filtrar por',Object.entries(DATAS))}
      ${selecao('mes','Período',[['','Todo o período'],...m.meses.map(a=>[a,mesTxt(a)]),['sem','Sem data']])}
      <label>Buscar<input type="search" data-busca value="${esc(E.q)}" placeholder="Cliente, unidade, projeto ou corretor" autocomplete="off"></label>
      <button type="button" class="rc-btn" data-limpar>Limpar</button>
    </div>
    <div class="rc-strip" role="group" aria-label="Comissão bruta em aberto">${['falta','programado','cliente','revisar','aberto'].map(k=>cartao(m,k)).join('')}</div>
    <div class="rc-cards" role="group" aria-label="Comissão bruta por situação">${['entrada','parcela','futuro','recebido'].map(k=>cartao(m,k)).join('')}</div>
    <div class="rc-legenda">Os indicadores mostram a comissão bruta. “A receber” também mostra a parte da Fortal. Para conferir os prazos originais, filtre por “Repasse previsto no cronograma”.</div>
    ${avisos?`<div class="rc-avisos" role="group" aria-label="Conferência do período">${avisos}</div>`:''}
    <section class="rc-box">
      <div class="rc-bar">
        <div class="rc-scope">${selecao('situacao','Situação',Object.entries(repasseMensal()?{...FILTROS,espera:'Repasse no prazo'}:FILTROS))}
        ${E.situacao!=='tudo'?'<button type="button" data-sit="tudo">Ver todas</button>':''}</div>
        ${atalhos}
        ${exportar}
      </div>
      ${explica?`<div class="rc-explica" role="status" data-tom="${CLASSES[E.situacao]?.[1]||'blue'}">${explica}</div>`:''}
      <div class="rc-tot">
        <div aria-live="polite"><b>${contas(m.selecionadas)} · ${R2(soma(m.selecionadas))}</b> <span>Comissão bruta na seleção</span>${porRepasse(E.situacao)?`<span>Parte da Fortal <b>${R2(somaFortal(m.selecionadas))}</b></span>`:''}<span class="rc-periodo">${esc(periodo)}</span></div>
        <div class="rc-atalhos" role="group" aria-label="Repasses do mês">
          <button type="button" class="rc-btn" data-repasses>${repassesDoMes(mesAtual)?'Todos os meses':'A receber · '+rotuloMes}</button>
          <button type="button" class="rc-btn" data-previstos>${repassesDoMes(mesAtual,'programado')?'Todos os meses':'Programados · '+rotuloMes}</button>
        </div>
        ${paginacao}
      </div>
      <div class="rc-row rc-head"><span>Cliente e unidade</span><span>Situação</span><span>Parcela do cliente</span><span>Data da etapa</span><span>Comissão bruta</span><span>Ação</span></div>
      ${total?`<ul>${visiveis.map(x=>item(x,t)).join('')}</ul>`:'<div class="rc-zero"><b>Nenhum lançamento nesta seleção.</b><button type="button" class="rc-btn" data-limpar>Ver todos os lançamentos</button></div>'}
      ${pags>1?`<div class="rc-foot">${paginacao}</div>`:''}
    </section>
  </div></div>`;
}

function pintar(){
  const t=telas(),el=$('raReceber');
  if(!t||!el||!['admin','time'].includes(nivel()))return;
  if(E.filtro?.executivo)R=listas(t);
  const html=E.filtro?.executivo?ficha(t):painel(t);
  if(html === ultimo && el.firstChild) return;
  const a = document.activeElement; let foco = '', pos = null;
  if(a && el.contains(a)){ const at = ['data-busca', 'data-abre', 'data-sit', 'data-recorte', 'data-selecao', 'data-conc', 'data-copia', 'data-fecha', 'data-ir', 'data-venda', 'data-crono', 'data-plan'].find(k => a.hasAttribute(k)); if(at){ foco = `[${at}="${String(a.getAttribute(at)).replace(/["\\]/g, '\\$&')}"]`; if(at === 'data-busca') pos = a.selectionStart; } }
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
const acha = k => { if(R.linhas)return R.linhas.find(x=>x.k===k); for(const [a] of ABAS) for(const g of R[a].grupos) for(const x of g.xs) if(x.k === k) return x; return null; };
function ligar(el){
  el.addEventListener('click', e => {
    const q = s => e.target.closest(s), t = telas(); let b; if(!t) return;
    if(q('[data-queue]')){ Object.assign(E,INICIO); t.ir('overview'); return; }

    if(q('[data-limpar]')){ Object.assign(E,INICIO);pintar();return; }
    if(q('[data-remover-equipe]')){ ajustar('filtro',{mes:E.filtro?.mes});return; }
    if(q('[data-previstos]')){
      const mes=mesAtalho(t), todos=repassesDoMes(mes,'programado');
      E.base='pr';E.situacao='programado';ajustar('mes',todos?'':mes);
      el.querySelector('[data-previstos]')?.focus({preventScroll:true});return;
    }
    if(q('[data-repasses]')){
      const mes=mesAtalho(t), todos=repassesDoMes(mes);
      E.base='pr';E.situacao='falta';
      ajustar('mes',todos?'':mes);
      el.querySelector('[data-repasses]')?.focus({preventScroll:true});
      return;
    }
    if((b=q('[data-recorte]'))){
      ajustar('situacao',b.dataset.recorte);
      return;
    }
    if((b=q('[data-sit]'))){
      ajustar('situacao',b.dataset.sit);
      if(CEL.matches)el.querySelector('.rc-box')?.scrollIntoView({block:'start'});
      return;
    }
    if((b=q('[data-pag]'))){
      E.pagina+=Number(b.dataset.pag);E.aberto='';pintar();
      const topo=el.querySelector('.rc-tot');
      topo?.scrollIntoView({block:'start'});
      topo?.querySelector('button:enabled')?.focus({preventScroll:true});
      return;
    }
    if(q('[data-conc]')){baixar(t);return;}
    if((b = q('[data-abre]'))){ E.aberto = E.aberto === b.dataset.abre ? '' : b.dataset.abre; E.copiou = ''; pintar(); mostrarAberta(el); return; }

    if((b = q('[data-copia]'))){ const k = b.dataset.copia, p = b.closest('.rb-ab').querySelector('.rb-msg'); if(p && t.copiar) t.copiar(p.textContent); E.copiou = k; pintar(); setTimeout(() => { if(E.copiou === k){ E.copiou = ''; if($('raReceber')) pintar(); } }, 2500); return; }
    if(q('[data-faz],[data-crono]')&&!podeAgir(t))return;
    if((b = q('[data-faz="cobrado"]'))){ const x = acha(b.dataset.k); if(x && t.acoes.cobradoLote) t.acoes.cobradoLote(daMensagem(x).map(y => ({id: y.s.id, idx: y.ps[0].idx}))); return; }
    if((b = q('[data-faz]'))){ const f = t.acoes && t.acoes[b.dataset.faz]; if(f) f.call(t.acoes,b.dataset.id, Number(b.dataset.idx)); return; }
    if((b = q('[data-crono]'))){ if(window.RadarCronograma && RadarCronograma.cronograma) RadarCronograma.cronograma(b.dataset.crono); return; }
    if((b = q('[data-venda]'))){ const [id, idx] = b.dataset.venda.split(':'); if(window.RadarCronograma) RadarCronograma.detalhe(id, Number(idx) || 0, `#raReceber [data-venda="${b.dataset.venda.replace(/["\\]/g, '\\$&')}"], #raReceber [data-abre]`); return; }
    if((b = q('[data-plan]'))){ if(comPlanilha()) RadarPlanilha.abrir(b.dataset.plan); return; }
    if((b = q('[data-ir]'))) t.ir(b.dataset.ir);
  });
  function ajustar(k,v){
    if(k==='situacao'&&v==='semdata'){
      // O botão "Sem data" filtra a situação, sem travar o período em
      // "Sem data". Assim o botão "A receber" recupera toda a carteira.
      E.base='pr';
      if(E.mes!=='sem'){
        if(E.mes)E.ultimoMes=E.mes;
        E.mes='';E.todosMeses=true;
      }
    }else if(k==='situacao'&&porRepasse(v)){
      E.base=R.repasses.base;
      E.mes=R.repasses.mes;
    }
    if(k==='mes'){
      if(E.mes&&E.mes!=='sem')E.ultimoMes=E.mes;
      E.todosMeses=!v;
    }
    Object.assign(E,{[k]:v,aberto:'',copiou:'',pagina:0,nota:''});pintar();
  }
  el.addEventListener('input', e => { if(e.target.matches('[data-busca]'))ajustar('q',e.target.value); });
  el.addEventListener('change',e=>{ const k=e.target.dataset.selecao; if(['grupo','mes','base','situacao'].includes(k))ajustar(k,e.target.value); });
}
CEL.addEventListener('change', () => { if($('raReceber') && document.body.dataset.tela === 'receber') pintar(); });

window.RadarReceber = {
  etapa, confirmacao, mesRepasse, recorteRepasse,
  registrosIA(){ const t=telas(); return ['admin','time'].includes(nivel())&&t?.motor ? registros(t) : null; },
  desenhar(){ try{ desenhar(); }catch(e){ console.error(e); } },
  // abre a tela já numa lista ('falta', 'vencida' ou 'avencer'), com a busca preenchida se vier um nome
  abrir(aba,q,filtro){
    Object.assign(E,INICIO,{situacao:FILTROS[aba]?aba:'tudo',q:q||'',filtro:filtro||null});
    if(ABAS.some(a=>a[0]===aba))E.aba=aba;
    if(filtro?.executivo){
      E.aberto=filtro.selected||'';
      if(filtro.grupo)E.abre[filtro.grupo]=true;
    }else if(filtro){
      E.base=DATAS[filtro.base]?filtro.base:'ref';
      E.mes=filtro.mes||'';
    }
    // O atalho legado “Ver todas as cobranças” solicita a carteira inteira.
    E.todosMeses=!E.mes&&!filtro?.executivo&&(porRepasse(aba)||filtro?.mes==='');
    telas()?.ir?.('receber');
  },
  fila(t,mes=''){ return juntar(t,mes); },
  limparSelecao(){ if(E.filtro||porRepasse(E.situacao))Object.assign(E,INICIO); },
  // quantas vendas pedem cobrança agora (o número do menu)
  pedem(){ const c = this.contas(); return c ? c.falta.grupos[0].xs.length + c.vencida.n : 0; },
  // os números das três listas, para o menu e para os testes
  contas(){ const t = telas(); if(!t || !t.motor) return null; const q = E.q, f=E.filtro; E.q = ''; E.filtro=null; try{ return listas(t); }finally{ E.q = q; E.filtro=f; } }
};
})();
