/* Radar de Comissões · lançar a venda que vem do CRM e ficha da construtora (25/12/2026), visual "Cidade acesa"
   O cartão da fila já chega conferido (obra, corretor, comissão, como a comissão chega e entrada). A folha de lançamento só pergunta o que
   falta, mostra como a venda vai ficar e, ao lançar, abre a próxima. A venda entra pelo mesmo caminho do formulário (RadarTelas.salvarVenda)
   e a aprovação na fila pelo mesmo caminho de sempre (radar-app.js). As regras estão no regras.js: aqui só tem tela.
   Também desenha o CRM x Radar do mês (por que os dois números são diferentes) e a ficha de cada construtora (Ajustes). */
(function(){
'use strict';
const RG = window.RadarRegras; if(!RG) return;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const telas = () => window.RadarTelas || null;
const nz = RG.nz, num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const BRL = (d) => new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d}), F0 = BRL(0), F2 = BRL(2);
const rs = v => { const n = Math.round(num(v) * 100) / 100; return Number.isInteger(n) ? F0.format(n) : F2.format(n); };
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const pct = v => String(Math.round(num(v) * 100) / 100).replace('.', ',');
const dm = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '', dma = d => d ? `${dm(d)}/${d.slice(0, 4)}` : '';
const dia = d => { const h = telas().hoje(); return !d ? 'sem data' : d.slice(0, 4) === h.slice(0, 4) ? dm(d) : dma(d); };
const bonito = n => { const t = String(n || '').trim(), u = t.toUpperCase(), l = t.toLowerCase(); return t.length < 5 || (t !== u && t !== l) ? t : l.replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, x => x.toLowerCase()); };
const primeiro = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0] || ''; };
// aceita 3,5 e 3.5, 1.234,56 e 1234.56
const lerNum = t => { let s = String(t == null ? '' : t).replace(/[^\d,.-]/g, ''); if(!s) return NaN; if(s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return parseFloat(s); };
const campoNum = v => v === '' || v == null || !isFinite(Number(v)) ? '' : String(Math.round(Number(v) * 100) / 100).replace('.', ',');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const EXPLICA = {cliente: 'Metade da entrada e metade de cada parcela, como na JRA', vista: 'Tudo depois que o cliente paga a entrada', cronograma: 'A pagadoria ou a construtora manda as datas e os valores', financiamento: 'Sem data, até o banco liberar'};
const CURTO = {cliente: 'Acompanha o cliente', vista: 'De uma vez', cronograma: 'Parcelada, com cronograma', financiamento: 'No financiamento', ato: 'O tamanho do ato decide'};
let A = null; // ajudantes do radar-app.js (fila, corretor, parecido, aprovar, noFormulario)

/* ---------- aparência ---------- */
const CSS = `
.lc-conf{list-style:none;margin:6px 0 2px;padding:0;display:grid;gap:0}
.lc-conf li{display:grid;grid-template-columns:12px 92px minmax(0,1fr);gap:2px 10px;align-items:baseline;padding:8px 0;border-top:1px solid var(--fio);font-size:14px;line-height:1.35;color:var(--tx)}
.lc-conf i{width:10px;height:10px;align-self:center;background:var(--destaque);display:block}
.lc-conf li[data-estado="ver"] i{background:none;box-shadow:inset 0 0 0 2px var(--ouro-t)}
.lc-conf li[data-estado="falta"] i{background:none;box-shadow:inset 0 0 0 2px var(--alerta)}
.lc-conf li[data-estado="depois"] i{background:var(--apagada)}
.lc-conf .k{color:var(--tx2)}
.lc-conf .v{font-weight:600;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.lc-conf small{grid-column:3;font-size:13px;color:var(--tx2);font-weight:400}
.lc-conf li[data-estado="falta"] small{color:var(--alerta)}
.lc-cv details{font-size:13.5px;color:var(--tx2)}
.lc-cv details>summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--tx2);font-weight:400;font-size:14px;list-style:none}
.lc-cv summary b{margin-left:auto;color:var(--ouro-t);font-weight:600}
.lc-contra + .lc-contra{margin-top:0}
.lc-contra .leg{margin:0 0 12px;font-size:13px;color:var(--tx3)}
.lc-cv details p{margin:0 0 8px;line-height:1.45;overflow-wrap:anywhere;white-space:pre-line}
.lc-contra{border:1px solid var(--fio);border-radius:4px;background:var(--piso);padding:16px 16px 6px;color:var(--tx);font-variant-numeric:tabular-nums}
.lc-contra h3{font:400 21px/1.15 var(--letra-t);margin:0 0 12px;color:var(--tx)}
.lc-contra svg{display:block;max-width:100%;height:auto;margin-bottom:10px}
.lc-contra dl{display:grid;grid-template-columns:auto 1fr auto;gap:3px 12px;margin:0 0 12px;font-size:14px;align-items:baseline}
.lc-contra dt{color:var(--tx2)}.lc-contra dd{margin:0}.lc-contra dd.v{font-weight:600;text-align:right}.lc-contra dd.n{color:var(--tx3);font-size:13px;text-align:right}
.lc-contra dl .dif{color:var(--alerta)}
.lc-contra details{border-top:1px solid var(--fio)}
.lc-contra details>summary{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:52px;cursor:pointer;font-size:14px;list-style:none;padding:6px 0}
.lc-contra summary::-webkit-details-marker,.lc-cv summary::-webkit-details-marker{display:none}
.lc-contra summary i{width:10px;height:10px;display:block;box-shadow:inset 0 0 0 2px var(--alerta)}
.lc-contra [data-motivo="lancar"] summary i{box-shadow:none;background:var(--apagada)}
.lc-contra summary small{display:block;color:var(--tx3);font-size:13px}
.lc-contra summary b{font-weight:600}
.lc-contra details p{margin:0 0 6px;padding-left:22px;font-size:13.5px;color:var(--tx2);line-height:1.4}
.lc-contra ul{list-style:none;margin:0 0 10px;padding:0 0 0 22px}
.lc-contra li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 12px;padding:8px 0;border-top:1px solid var(--fio);font-size:14px}
.lc-contra li small{color:var(--tx3);font-size:13px;grid-column:1}
.lc-contra li button,.lc-contra .lc-pedido{grid-column:1/-1;justify-self:start;min-height:44px;background:none;border:0;color:var(--ouro-t);font:inherit;font-weight:600;font-size:13.5px;padding:0;cursor:pointer}
.lc-contra .lc-pedido{margin:-4px 0 4px 22px}
#lcFolha{width:min(560px,100%);height:100%;overflow:hidden;background:var(--chao);border-left:1px solid var(--fio);display:flex;flex-direction:column;color:var(--tx);font-size:15px;line-height:1.4;font-variant-numeric:tabular-nums;animation:ra-lado .26s cubic-bezier(.2,.7,.3,1)}
:where(#lcFolha) :is(h2,h3,p,ul){margin:0;padding:0;list-style:none}
#lcFolha .ra-x,#raCrmFundo .ra-x{width:44px;height:44px;flex:none}
#lcFolha :is(button,input,select,textarea,label,summary):focus-visible{outline:2px solid var(--ouro-t);outline-offset:2px}
#lcFolha input[type=radio]:focus-visible{outline:none}
.lc-cab{padding:18px 22px 16px;border-bottom:1px solid var(--fio);background:linear-gradient(180deg,var(--ceu1),var(--ceu2));display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;align-items:start}
.lc-cab h2{font:400 28px/1.12 var(--letra-t);overflow-wrap:anywhere}
.lc-cab .sub{grid-column:1/-1;color:var(--tx2);font-size:14.5px}
.lc-fila{display:flex;gap:4px 16px;align-items:center;color:var(--tx2);font-size:14px;min-height:44px}
.lc-fila button,.lc-liga{background:none;border:0;padding:0;font:inherit;font-weight:600;color:var(--ouro-t);min-height:44px;cursor:pointer;text-align:left}
.lc-corpo{flex:1;overflow:auto;padding:0 22px 26px;overscroll-behavior:contain}
.lc-sec{padding:20px 0 4px}
.lc-sec + .lc-sec{border-top:1px solid var(--fio);margin-top:18px}
.lc-sec h3{font:400 21px/1.15 var(--letra-t);margin-bottom:10px}
.lc-sec .por{color:var(--tx2);font-size:14px;margin:-4px 0 12px}
.lc-par{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.lc-c{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--tx2);min-width:0}
.lc-c input,.lc-c select,.lc-c textarea,.lc-vezes input{width:100%;min-width:0;min-height:46px;border:1px solid var(--fio2);border-radius:4px;background:var(--piso);color:var(--tx);font:inherit;font-size:16px;padding:0 12px;font-variant-numeric:tabular-nums}
.lc-c textarea{padding:10px 12px;min-height:84px;resize:vertical;line-height:1.4;font-size:15px}
.lc-c input.ruim,.lc-c select.ruim{border-color:var(--alerta)}
.lc-pct{display:grid;grid-template-columns:104px minmax(0,1fr);gap:14px;align-items:center}
.lc-pct .tot{font:400 32px/1.05 var(--letra-t);font-variant-numeric:normal}
.lc-pct .tot small{display:block;font:400 13.5px/1.35 var(--letra);color:var(--tx2);margin-top:3px}
.lc-dica{border-left:2px solid var(--marca);padding:4px 0 4px 12px;margin-top:12px;font-size:14px;color:var(--tx2)}
.lc-dica button{display:block}
.lc-ck{display:flex;gap:10px;align-items:center;min-height:44px;font-size:14px;color:var(--tx);cursor:pointer}
.lc-ck input{width:20px;height:20px;accent-color:var(--ouro);flex:none}
.lc-ops{display:grid;gap:8px}
.lc-op{position:relative;display:grid;grid-template-columns:14px minmax(0,1fr);gap:0 12px;align-items:center;min-height:56px;padding:9px 14px;border:1px solid var(--fio);border-radius:4px;cursor:pointer}
.lc-op input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.lc-op i{width:12px;height:12px;background:var(--apagada)}
.lc-op b{font-weight:600}.lc-op small{grid-column:2;color:var(--tx2);font-size:13.5px}
.lc-op:has(input:checked){border-color:var(--ouro-t);background:var(--piso2)}
.lc-op:has(input:checked) i{background:var(--destaque)}
.lc-op:has(input:focus-visible){outline:2px solid var(--ouro-t);outline-offset:2px}
.lc-ops.dois{grid-template-columns:1fr 1fr}
.lc-dentro{margin:12px 0 0;display:grid;gap:12px}
.lc-vezes{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;font-size:14px;color:var(--tx2)}
.lc-vezes input:first-of-type{width:64px}.lc-vezes input[type=date]{width:156px}
.lc-bt{min-height:46px;border-radius:4px;border:1px solid var(--fio2);background:none;color:var(--tx);font:inherit;font-weight:600;padding:0 16px;cursor:pointer}
.lc-previa{background:var(--piso);border:1px solid var(--fio);border-radius:4px;padding:14px 16px}
.lc-previa li{display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14.5px;color:var(--tx2)}
.lc-previa li b{font-weight:600;color:var(--tx);white-space:nowrap}
.lc-previa .res{font-size:15px;color:var(--tx);padding-bottom:6px}
.lc-previa .al{color:var(--alerta)}
.lc-sec summary{min-height:44px;display:flex;align-items:center;gap:10px;cursor:pointer;color:var(--tx2);font-size:14px;list-style:none}
.lc-sec summary::-webkit-details-marker{display:none}
.lc-sec summary b{color:var(--ouro-t);font-weight:600;margin-left:auto}
.lc-sec details .lc-par{padding:2px 0 10px}
.lc-anot{white-space:pre-line;overflow-wrap:anywhere;font-size:14px;color:var(--tx2);padding-bottom:10px}
.lc-alerta{margin-top:16px;border:1px solid var(--alerta);border-radius:4px;padding:11px 14px;font-size:14px;color:var(--tx)}
.lc-pe{border-top:1px solid var(--fio);background:var(--piso);padding:12px 22px calc(12px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 10px}
.lc-pe .lc-erro{grid-column:1/-1;color:var(--alerta);font-weight:600;font-size:14px}
.lc-pe .lc-erro:empty{display:none}
.lc-pe .cheia{background:var(--bt);color:var(--bt-tx);border-color:transparent;min-height:50px}
.lc-pe .cheia[disabled]{opacity:.6;cursor:progress}
#lcFicha{width:min(460px,100%)}
.lc-fc{display:grid;gap:4px;font-size:13.5px}
.lc-fc span{color:var(--tx2)}
.lc-fc .pc{display:none}
@media (max-width:820px){
#lcFolha{height:100dvh;border-left:0;animation:ra-sobe .26s cubic-bezier(.2,.7,.3,1)}
.lc-cab{padding:calc(12px + env(safe-area-inset-top,0px)) 20px 14px}.lc-corpo{padding:0 20px 24px}.lc-pe{padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px))}
#raCrmFundo .ra-cv .ra-linha .ra-btn,#raCrmFundo .ra-lig button,#raCrmFundo .ra-hist button,#raCrmFundo .ra-sec details>summary{min-height:44px}
#tblCfgBuilders :is(th,td):is(:nth-child(2),:nth-child(4)){display:none}
#tblCfgBuilders :is(th,td){padding-left:0;padding-right:10px}
#tblCfgBuilders :is(th,td):last-child{padding-right:0}
#tblCfgBuilders .rowbtns{flex-direction:column;align-items:center;gap:4px}
#tblCfgBuilders .rowbtns .btn{min-height:44px}
.lc-fc b .pc{display:inline}
}
@media (prefers-reduced-motion: reduce){#lcFolha{animation:none}}
`;
const folhaCss = document.createElement('style'); folhaCss.textContent = CSS; document.head.appendChild(folhaCss);

/* ---------- a conferência no cartão da fila ---------- */
const mapaDe = () => { const f = A && A.fila(); return (f && f.mapa && f.mapa.construtora) || {}; };
function conferir(item){ const t = telas(); return RG.conferir(item, {cfg: t.config(), vendas: t.vendas(), mapa: mapaDe(), hoje: t.hoje(), corretor: A.corretor, parecido: A.parecido}); }
const nomeCrm = v => RG.nomeLimpo(v.lead && v.lead.nome) || 'Cliente sem nome';
const cad = (v, p) => num(v.comissaoManual != null ? v.comissaoManual : num(v.valorImovel) * num(p == null ? v.pct : p) / 100);
function porQue(i, F){
  const ato = pct(Math.round(i.ato * 10) / 10);
  if(!i.valor) return 'Construtora nova: diga como ela paga.';
  if(F.jeito !== 'ato') return F.certa ? `Pela ficha da ${bonito(F.nome)}.` : '';
  return i.valor === 'vista' ? `O ato é ${ato}% do imóvel. De ${pct(F.atoMin)}% para cima, costuma cair de uma vez.` : i.estado === 'ver' ? `O ato é ${ato}% do imóvel, perto do limite: já aconteceu dos dois jeitos.` : `O ato é ${ato}% do imóvel. Abaixo de ${pct(F.atoMin)}%, costuma vir parcelada.`;
}
function linhasDaConferencia(C){
  const I = Object.fromEntries(C.itens.map(i => [i.id, i])), v = C.venda, F = C.ficha, L = [];
  const li = (i, k, val, nota) => L.push(`<li data-item="${i.id}" data-estado="${i.estado}"><i aria-hidden="true"></i><span class="k">${k}</span><span class="v">${val}</span>${nota ? `<small>${nota}</small>` : ''}</li>`);
  if(I.cliente.estado !== 'ok') li(I.cliente, 'Cliente', esc(I.cliente.valor || 'sem nome'), esc(I.cliente.nota) + '.');
  if(I.projeto.estado !== 'ok') li(I.projeto, 'Construtora', esc(bonito(I.projeto.valor) || 'sem projeto'), I.projeto.estado === 'falta' ? 'Ainda não está no Radar: entra junto com a venda.' : `No CRM veio "${esc(I.projeto.veio)}", que já virou ${I.projeto.opcoes.map(o => `${esc(bonito(o.nome))} (${o.n})`).join(', ')}. Confirme qual é.`);
  if(I.corretor.estado !== 'ok') li(I.corretor, 'Corretor', esc(I.corretor.veio || 'sem corretor'), 'Ainda não está no Radar: escolha ou cadastre na hora de lançar.');
  const c = I.comissao; li(c, 'Comissão', c.valor == null ? 'falta o %' : `${pct(c.valor)}%, ${rs(cad(v))}`, c.estado === 'falta' ? 'A construtora não tem o % no Radar.' : c.sugestao != null ? `As últimas vendas da ${esc(bonito(F.nome))} saíram com ${pct(c.sugestao)}%, ${rs(cad(v, c.sugestao))}.` : '');
  const j = I.jeito, quem = F.quem && j.valor === 'cronograma' ? `, pela ${esc(F.quem)}` : '';
  li(j, 'Como chega', j.valor ? CURTO[j.valor] + quem : 'falta dizer', j.estado === 'depois' ? (j.valor === 'financiamento' ? 'Entra sem data, até sair o financiamento.' : 'Falta o cronograma. Dá para lançar sem ele.') : j.estado === 'falta' ? 'Construtora nova: diga como ela paga.' : esc(porQue(j, F)));
  const e = I.entrada; li(e, 'Entrada', `${e.valor ? rs(e.valor) : 'sem valor'}${e.data ? ` em ${dia(e.data)}` : ''}`, esc(e.nota || (e.passou ? 'A data já passou. O cliente pagou?' : 'Ainda não venceu.')));
  return L.join('');
}
function card(item, avisos, botoes){
  const v = item.dados || {}, C = conferir(item), q = C.venda, anot = [v.condicaoDePagamento, v.observacao, v.financiamentoCents ? `Financiamento de ${rs(v.financiamentoCents / 100)}` : '', v.parcelas && !v.semParcelas ? `${v.parcelas} parcelas de ${rs(v.parcelaCents / 100)}${v.primeiraParcelaEm ? `, a primeira em ${dma(v.primeiraParcelaEm)}` : ''}` : ''].filter(Boolean).join('\n');
  return `<article class="ra-cv lc-cv" data-crm="${esc(item.crmId)}" data-pronta="${C.pronta ? 1 : 0}"><div class="ra-cv-topo"><div class="ra-cv-cli">${esc(nomeCrm(v))}</div><div class="ra-cv-valor">${rs(q.valorImovel)}</div></div>`
    + `<div class="ra-cv-l">${esc(bonito(RG.projetoDe(v)) || 'Projeto não informado')}${q.unidade ? ` un. ${esc(q.unidade.replace(/\s*·\s*/g, ' '))}` : ''}, ${esc(q.corretor || (v.corretor && v.corretor.nome) || 'sem corretor')}, venda de ${dia(q.dataVenda)}</div>`
    + `<ul class="lc-conf">${linhasDaConferencia(C)}</ul>${anot ? `<details><summary>O que veio anotado do CRM<b>Ler</b></summary><p>${esc(anot)}</p></details>` : ''}${avisos || ''}<div class="ra-linha">${botoes || ''}</div></article>`;
}

/* ---------- CRM x Radar do mês ---------- */
const MOTIVOS = {
  lancar: ['Esperando você lançar', 'Estão logo abaixo, já conferidas.'],
  distrato: ['Distrato no Radar, ativa no CRM', 'Se caiu mesmo, falta cancelar no CRM. O número de lá baixa sozinho.'],
  recusada: ['Recusada aqui, ativa no CRM', 'Cancele no CRM ou volte a venda para a fila.'],
  fora: ['Saiu da fila sem entrar', 'Se a venda vale, volte para a fila e lance.'],
  valor: ['Valor ou mês diferente', 'O mesmo imóvel está com valor ou data diferente nos dois.'],
  soRadar: ['Só no Radar', 'Lançada aqui e sem venda no CRM.']
};
const linhaContra = (x, id) => {
  const s = x.venda, d = (x.item && x.item.dados) || {}, un = s ? s.unidade : [d.bloco, d.unidade].filter(Boolean).join(' '), val = x.item ? num(d.valorCents) / 100 : num(s.valorImovel);
  return `<li><b>${esc(primeiro(s ? s.cliente : nomeCrm(d)))}</b><b>${rs(val)}</b><small>${esc(bonito(s ? s.construtora : RG.projetoDe(d)))}${un ? ` un. ${esc(String(un).replace(/\s*·\s*/g, ' '))}` : ''}, ${esc(s ? s.corretor : (d.corretor && d.corretor.nome) || 'sem corretor')}${id === 'valor' && s ? `. No Radar, ${rs(s.valorImovel)}` : ''}${x.item && x.item.motivo ? `. Motivo: ${esc(x.item.motivo)}` : ''}</small>${id === 'recusada' || id === 'fora' ? `<button type="button" data-acao="reabrir" data-id="${esc(x.item.crmId)}">Voltar para a fila</button>` : ''}</li>`;
};
// na primeira semana o mês que fechou continua no quadro (a fila guarda 30 dias de decisões: depois disso a conta dele ficaria pela metade)
function mesesDoQuadro(){ const h = telas().hoje(), [y, m, d] = h.split('-').map(Number), antes = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; return d <= 7 ? [antes, h.slice(0, 7)] : [h.slice(0, 7)]; }
const contra = itens => telas() && itens ? mesesDoQuadro().map(m => quadroDoMes(itens, m)).join('') : '';
function quadroDoMes(itens, mes){
  const t = telas(), K = RG.contra(itens, t.vendas(), mes), P = window.RadarPredios; if(!K.crm.n && !K.radar.n) return '';
  const g = Object.fromEntries(K.grupos.map(x => [x.id, x])), falta = g.lancar ? g.lancar.n : 0, ruins = ['distrato', 'recusada', 'fora'].reduce((a, k) => a + (g[k] ? g[k].n : 0), 0), no = Math.max(0, K.crm.n - falta - ruins);
  let predio = ''; if(P && K.crm.n){ const cols = Math.min(24, Math.max(8, Math.ceil(K.crm.n / 3))), r = P.predio({x: 0, yb: 60, cols, grupos: [['ouro', no], ['apagada', falta], ['atraso', ruins]], w: 9.4, h: 9.4, gx: 3.6, gy: 3.6, pad: 5}); predio = `<svg width="${r.larg.toFixed(0)}" height="${(60 - r.topo).toFixed(0)}" viewBox="0 ${r.topo.toFixed(1)} ${r.larg.toFixed(1)} ${(60 - r.topo).toFixed(1)}" role="img" aria-label="Das ${K.crm.n} vendas do CRM no mês, ${no} já estão no Radar, ${falta} esperam lançamento e ${ruins} pedem acerto">${r.svg}</svg>`; }
  const cancelar = ['distrato', 'recusada'].flatMap(k => g[k] ? g[k].itens : []);
  return `<section class="lc-contra" data-contra data-mes="${mes}" data-crm-n="${K.crm.n}" data-crm-v="${K.crm.vgv.toFixed(2)}" data-radar-n="${K.radar.n}" data-radar-v="${K.radar.vgv.toFixed(2)}" data-dif="${K.dif.toFixed(2)}"><h3>${MESES[+mes.slice(5) - 1][0].toUpperCase() + MESES[+mes.slice(5) - 1].slice(1)}, CRM e Radar</h3>${predio}${predio ? '<p class="leg">Cada janela é uma venda do CRM no mês. As acesas já estão no Radar.</p>' : ''}`
    + `<dl><dt>No CRM</dt><dd class="n">${pl(K.crm.n, 'venda', 'vendas')}</dd><dd class="v">${F0.format(K.crm.vgv)}</dd><dt>No Radar</dt><dd class="n">${pl(K.radar.n, 'venda', 'vendas')}</dd><dd class="v">${F0.format(K.radar.vgv)}</dd>${Math.abs(K.dif) > 0.005 ? `<dt>Diferença</dt><dd class="n"></dd><dd class="v dif">${F0.format(K.dif)}</dd>` : '<dt>Os dois estão iguais.</dt><dd></dd><dd></dd>'}</dl>`
    + K.grupos.map(x => `<details data-motivo="${x.id}" data-n="${x.n}" data-vgv="${x.vgv.toFixed(2)}"><summary><i aria-hidden="true"></i><span>${MOTIVOS[x.id][0]}<small>${pl(x.n, 'venda', 'vendas')}</small></span><b>${F0.format(x.vgv)}</b></summary><p>${MOTIVOS[x.id][1]}</p><ul>${x.itens.map(y => linhaContra(y, x.id)).join('')}</ul></details>`).join('')
    + (cancelar.length ? `<button type="button" class="lc-pedido" data-pedido="${mes}" style="margin-left:0">Copiar o pedido de cancelamento no CRM</button>` : '') + '</section>';
}
function pedidoDeCancelamento(mes){
  const t = telas(), f = A.fila(); if(!f) return ''; const K = RG.contra(f.itens, t.vendas(), mes || t.hoje().slice(0, 7)), xs = K.grupos.filter(g => g.id === 'distrato' || g.id === 'recusada').flatMap(g => g.itens.map(x => [x, g.id]));
  return `Oi, pode cancelar no CRM ${xs.length === 1 ? 'esta venda' : 'estas vendas'}? Aqui no financeiro já ${xs.length === 1 ? 'saiu' : 'saíram'} e ${xs.length === 1 ? 'ela continua ativa' : 'elas continuam ativas'} aí:\n${xs.map(([x, id]) => { const d = x.item.dados || {}; return `• ${nomeCrm(d)} · ${RG.projetoDe(d)}${d.unidade ? ` un. ${[d.bloco, d.unidade].filter(Boolean).join(' ')}` : ''} · ${rs(num(d.valorCents) / 100)} · ${(d.corretor && d.corretor.nome) || ''}${id === 'distrato' ? ' · distrato' : ''}`; }).join('\n')}`;
}

/* ---------- a folha de lançamento ---------- */
const S = {item: null, v: null, C: null, pagou: '', jeitoMao: false, pctMao: false, gravar: false, colar: '', prog: [], vezes: '', vezesDe: '', erro: '', campo: '', mesma: false, novo: false, detalhe: false, puladas: new Set(), gravando: false};
const pendentes = () => { const f = A.fila(); return ((f && f.itens) || []).filter(i => i.status === 'pendente').sort((a, b) => String(a.dados && a.dados.registradaEm).localeCompare(String(b.dados && b.dados.registradaEm))); };
const NOVA = '__nova', NOVO = '__novo';
function abrir(item){
  const t = telas(); if(!t || !A || !t.salvarVenda) return false;
  const C = conferir(item);
  Object.assign(S, {contrato:null, antes:null, item, C, v: C.venda, pagou: '', jeitoMao: false, pctMao: false, gravar: false, colar: '', prog: [], vezes: '', vezesDe: '', erro: '', campo: '', mesma: false, novo: false, detalhe: C.itens.some(i => i.id === 'cliente' && i.estado !== 'ok'), gravando: false});
  S.parecida = A.parecida ? A.parecida(item) : null;
  if(!$('lcFolha')){
    const f = document.createElement('div'); f.className = 'ra-fundo'; f.id = 'lcFundo'; f.style.zIndex = '75';
    f.innerHTML = '<aside id="lcFolha" role="dialog" aria-modal="true" aria-labelledby="lcTit"></aside>'; document.body.appendChild(f);
    f.addEventListener('click', e => { if(e.target === f) fechar(); else clicou(e); }); f.addEventListener('input', mudou); f.addEventListener('change', mudou); document.addEventListener('keydown', tecla, true);
  }
  pintar(); const h = $('lcTit'); if(h) h.focus({preventScroll: true});
  return true;
}
function fechar(){ const f = $('lcFundo'); if(f) f.remove(); document.removeEventListener('keydown', tecla, true); const id = S.item && S.item.crmId; S.item = null; S.antes=null; S.contrato=null; const b = id && document.querySelector(`#raCrmFundo .ra-cv[data-crm="${CSS_esc(id)}"] [data-acao="lancar"]`); if(b) b.focus(); }
const CSS_esc = s => String(s).replace(/["\\]/g, '\\$&');
function tecla(e){ if($('fcDialog'))return; if(e.key === 'Escape' && $('lcFolha') && !$('lcFichaFundo')){ e.preventDefault(); e.stopPropagation(); fechar(); } }
const F = () => RG.ficha(telas().config(), S.v.construtora);
// a construtora, o valor ou a entrada mudou: o que não foi escolhido à mão volta a seguir a ficha
function recalcular(){
  const f = F(), J = RG.jeitoDaVenda(f, S.v.valorImovel, S.v.entrada);
  if(!S.pctMao) S.v.pct = f.pct == null ? '' : f.pct;
  if(!S.jeitoMao) S.v.jeito = J.jeito;
  S.v.integral = S.v.jeito === 'vista'; S.v.formaPagamento = S.v.jeito === 'cronograma' && f.boleto ? 'Pagadoria' : 'Pix';
}
// a venda como ela será gravada
function rascunho(){
  const v = Object.assign({}, S.v), f = F();
  v.pct = num(v.pct); v.valorImovel = num(v.valorImovel); v.entrada = num(v.entrada);
  v.entradaPaga = !!v.semEntrada || S.pagou === 'sim'; v.statusEntrada = v.semEntrada ? 'Sem entrada' : S.pagou === 'sim' ? 'Pago' : 'Em aberto'; v.integral = v.jeito === 'vista'; v.formaPagamento = v.jeito === 'cronograma' && f.boleto ? 'Pagadoria' : 'Pix';
  if(v.jeito !== 'cliente'){ v.parcela = 0; v.dataPrimeiraParcela = ''; } else v.parcela = num(v.parcela);
  if(v.jeito === 'cronograma' && S.prog.length) v.programado = S.prog.map(x => ({data: x.data, valor: x.valor})); else delete v.programado;
  return v;
}
function resumoFluxo(v){
  const n=(v.fluxoCliente||[]).length;
  return [rs(v.comissaoManual)+' de comissão bruta',n?pl(n,'parcela do cliente','parcelas do cliente'):'',v.jeito==='cliente'?'Abatimento de '+pct(v.pctAbatimento)+'%':S.prog.length?pl(S.prog.length,'repasse','repasses'):'Repasses sem data'].filter(Boolean).join(' · ');
}
function contrato(){
  const item=S.item;
  window.FortalContrato.abrir(rascunho(),telas().motor,S.contrato,(v,estado)=>{
    if(!S.item||item!==S.item)return;
    if(!S.antes)S.antes={v:S.v,prog:S.prog,pagou:S.pagou,pctMao:S.pctMao,jeitoMao:S.jeitoMao,gravar:S.gravar};
    Object.assign(S,{v,contrato:estado,pagou:'',prog:v.programado||[],pctMao:true,jeitoMao:true,gravar:false,erro:'',campo:''});
    pintarE('','[data-contrato]');
    $('lcFolha').querySelector('.lc-corpo').scrollTop=0;
  });
}
const opcao = (v, r, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(r)}</option>`;
function pintar(){
  const el = $('lcFolha'); if(!el || !S.item) return;
  const t = telas(), cfg = t.config(), v = S.v, C = S.C, f = F(), I = Object.fromEntries(C.itens.map(i => [i.id, i])), d = S.item.dados || {}, n = pendentes().length;
  const nomes = (cfg.construtoras || []).map(c => c.nome).sort((a, b) => a.localeCompare(b, 'pt-BR', {sensitivity: 'base'})), usadas = (I.projeto.opcoes || []).map(o => o.nome).filter(x => nomes.includes(x)), proj = RG.projetoDe(d), nova = !f.existe;
  const cor = (cfg.corretores || []).map(c => c.nome), nCor = I.corretor.veio;
  const J = RG.jeitoDaVenda(f, v.valorImovel, v.entrada), sug = f.existe ? RG.pctSugerida(t.vendas(), f.nome, num(v.pct)) : null, motivo = S.jeitoMao && v.jeito !== J.jeito ? '' : porQue({valor: J.jeito, ato: J.ato, estado: J.duvida ? 'ver' : 'ok'}, f);
  const anot = [d.condicaoDePagamento, d.observacao, d.financiamentoCents ? `Financiamento de ${rs(d.financiamentoCents / 100)}` : '', d.semParcelas ? 'Sem parcelas mensais no CRM' : d.parcelas ? `${d.parcelas} parcelas de ${rs(d.parcelaCents / 100)}${d.primeiraParcelaEm ? `, a primeira em ${dma(d.primeiraParcelaEm)}` : ''}` : '', d.comissaoPercentual ? `O corretor digitou ${pct(d.comissaoPercentual)}% de comissão (é a parte dele, não a da construtora)` : ''].filter(Boolean).join('\n');
  const c = (id, rot, extra) => `<label class="lc-c">${rot}<input id="${id}" ${extra}${S.campo === id ? ' class="ruim"' : ''}></label>`, corpo = el.querySelector('.lc-corpo'), topo = corpo && el.dataset.crm === S.item.crmId ? corpo.scrollTop : 0;
  el.dataset.crm = S.item.crmId;
  el.innerHTML = `<header class="lc-cab"><div class="lc-fila"><span>${n > 1 ? `Faltam ${n} para lançar` : 'É a última da fila'}</span>${n > 1 ? '<button type="button" data-pular>Pular esta</button>' : ''}</div><button class="ra-x" type="button" data-fechar aria-label="Fechar">×</button><h2 id="lcTit" tabindex="-1">${esc(v.cliente || 'Cliente sem nome')}</h2><p class="sub">${esc(bonito(proj) || 'Projeto não informado')}${v.unidade ? ` un. ${esc(v.unidade.replace(/\s*·\s*/g, ' '))}` : ''}, ${rs(v.valorImovel)}, venda de ${dia(v.dataVenda)}</p></header>`
    + `<div class="lc-corpo">${C.cancelada ? '<p class="lc-alerta">Esta venda está cancelada no CRM. Confira com o corretor antes de lançar.</p>' : ''}${S.parecida ? `<p class="lc-alerta">Parece já estar no Radar: <b>${esc(primeiro(S.parecida.cliente))}</b>, ${esc(bonito(S.parecida.construtora))}${S.parecida.unidade ? ` un. ${esc(S.parecida.unidade)}` : ''}. Se for a mesma, feche e toque em "Já está no Radar".</p>` : ''}`
    + `<section class="lc-doc"><div><b>${S.contrato?'Contrato revisado':'Fluxo do contrato'}</b><p>${S.contrato?resumoFluxo(v):'Leia as parcelas do cliente e os repasses da Fortal.'}</p></div><div><button type="button" class="lc-bt" data-contrato>${S.contrato?'Revisar fluxo':'Ler contrato'}</button>${S.contrato?'<button type="button" class="lc-liga" data-limpar-fluxo>Desfazer</button>':''}</div></section>`
    + `<section class="lc-sec"><h3>Obra e corretor</h3>${I.projeto.estado === 'ver' ? `<p class="por">No CRM veio "${esc(proj)}", que já virou ${I.projeto.opcoes.map(o => `${esc(bonito(o.nome))} (${o.n})`).join(', ')}.</p>` : ''}<div class="lc-par"><label class="lc-c">Construtora<select id="lc_cons"${S.campo === 'lc_cons' ? ' class="ruim"' : ''}>${nova && nz(v.construtora) !== nz(proj) || !nova && !I.projeto.valor ? opcao('', 'Escolha', !v.construtora) : ''}${proj && !nomes.some(x => nz(x) === nz(proj)) ? opcao(NOVA, `Nova: ${proj}`, nova && nz(v.construtora) === nz(proj)) : ''}${usadas.length > 1 ? `<optgroup label="Já usadas neste projeto">${usadas.map(x => opcao(x, x, x === v.construtora)).join('')}</optgroup><optgroup label="Todas">` : ''}${nomes.filter(x => usadas.length < 2 || !usadas.includes(x)).map(x => opcao(x, x, x === v.construtora)).join('')}${usadas.length > 1 ? '</optgroup>' : ''}</select></label>`
    + `<label class="lc-c">Corretor<select id="lc_cor"${S.campo === 'lc_cor' ? ' class="ruim"' : ''}>${v.corretor && !S.novo ? '' : opcao('', 'Escolha o corretor', !v.corretor)}${nCor && !cor.some(x => nz(x) === nz(nCor)) ? opcao(NOVO, `Cadastrar ${nCor}`, S.novo) : ''}${cor.map(x => opcao(x, x, !S.novo && x === v.corretor)).join('')}</select></label></div>`
    + `<details data-detalhe${S.detalhe ? ' open' : ''}><summary>${rs(v.valorImovel)}, un. ${esc(v.unidade || '?')}, venda de ${dia(v.dataVenda)}<b>Acertar</b></summary><div class="lc-par">${c('lc_valor', 'Valor do imóvel (R$)', `inputmode="decimal" value="${campoNum(v.valorImovel)}"`)}${c('lc_data', 'Data da venda', `type="date" value="${esc(v.dataVenda)}"`)}${c('lc_uni', 'Unidade', `value="${esc(v.unidade)}"`)}${c('lc_cli', 'Cliente', `value="${esc(v.cliente)}"`)}</div></details>`
    + (I.cliente.estado !== 'ok' ? `<p class="por" style="margin:0 0 6px">${esc(I.cliente.nota)}.</p>` : '') + (anot ? `<details><summary>O que veio anotado do CRM<b>Ler</b></summary><p class="lc-anot">${esc(anot)}</p></details>` : '') + '</section>'
    + `<section class="lc-sec"><h3>Comissão</h3><div class="lc-pct">${c('lc_pct', '% da construtora', `inputmode="decimal" value="${campoNum(v.pct)}" placeholder="0"`)}<div class="tot" data-tot></div></div>${sug != null ? `<div class="lc-dica">As últimas vendas da ${esc(bonito(f.nome))} saíram com ${pct(sug)}%, que aqui dão ${rs(cad(v, sug))}.<button type="button" class="lc-liga" data-pct-usar="${sug}">Usar ${pct(sug)}%</button></div>` : ''}<label class="lc-ck" data-gravar hidden><input type="checkbox" id="lc_gravar"${S.gravar ? ' checked' : ''}><span></span></label></section>`
    + (S.contrato?'':`<section class="lc-sec"><h3>Como a comissão chega</h3>${motivo ? `<p class="por">${esc(motivo)}</p>` : ''}<div class="lc-ops" role="radiogroup" aria-label="Como a comissão chega">${Object.keys(EXPLICA).map(k => `<label class="lc-op"><input type="radio" name="lcJeito" value="${k}"${v.jeito === k ? ' checked' : ''}><i aria-hidden="true"></i><b>${CURTO[k]}${k === 'cronograma' && f.quem ? `, pela ${esc(f.quem)}` : ''}</b><small>${EXPLICA[k]}</small></label>`).join('')}</div>`
    + (v.jeito === 'cliente' ? `<div class="lc-dentro"><div class="lc-par">${c('lc_parc', 'Parcela do cliente (R$)', `inputmode="decimal" value="${campoNum(v.parcela || '')}" placeholder="0"`)}${c('lc_parc1', '1ª parcela', `type="date" value="${esc(v.dataPrimeiraParcela)}"`)}</div></div>` : '')
    + (v.jeito === 'cronograma' ? `<div class="lc-dentro"><label class="lc-c">Já tem o cronograma? Cole o texto do portal ou do contrato<textarea id="lc_colar" rows="3" placeholder="25/01/2027  4.155,60" spellcheck="false">${esc(S.colar)}</textarea></label><div class="lc-vezes"><span>Ou em</span><input id="lc_vezes" inputmode="numeric" value="${esc(S.vezes)}" placeholder="4" aria-label="Quantos pagamentos iguais"><span>iguais, a partir de</span><input id="lc_vezesDe" type="date" value="${esc(S.vezesDe)}" aria-label="Data do primeiro"><button type="button" class="lc-bt" data-dividir>Montar</button></div></div>` : '')
    + `<button type="button" class="lc-liga" data-ficha>${nova ? '' : `Mudar a ficha da ${esc(bonito(f.nome))}`}</button></section>`)
    + (v.semEntrada?'<section class="lc-sec">Venda sem entrada</section>':`<section class="lc-sec"><h3>O cliente já pagou a entrada?</h3><div class="lc-ops dois" role="radiogroup" aria-label="O cliente já pagou a entrada?">${[['sim', 'Já pagou'], ['nao', 'Ainda não']].map(([k, r]) => `<label class="lc-op"><input type="radio" name="lcPagou" value="${k}"${S.pagou === k ? ' checked' : ''}><i aria-hidden="true"></i><b>${r}</b></label>`).join('')}</div>${S.pagou ? `<div class="lc-dentro"><div class="lc-par">${c('lc_ent', 'Entrada (R$)', `inputmode="decimal" value="${campoNum(v.entrada)}" placeholder="0"`)}${c('lc_entData', S.pagou === 'sim' ? 'Pagou em' : 'Vence em', `type="date" value="${esc(v.dataEntrada)}"${S.pagou === 'sim' ? ` max="${t.hoje()}"` : ''}`)}</div></div>` : `<p class="por" style="margin:10px 0 0">${S.contrato?"Na revisão":"No CRM"}, ${v.entrada ? rs(v.entrada) : 'sem valor'}${v.dataEntrada ? ` com data de ${dia(v.dataEntrada)}` : ' e sem data'}.${!S.contrato && I.entrada.nota ? ' ' + esc(I.entrada.nota) + '.' : ''}</p>`}</section>`)
    + '<section class="lc-sec"><h3>Como fica no Radar</h3><div class="lc-previa" data-previa></div></section></div>'
    + `<footer class="lc-pe"><p class="lc-erro" role="alert">${esc(S.erro)}</p><button type="button" class="lc-bt cheia" data-lancar${S.gravando ? ' disabled' : ''}>${S.gravando ? 'Lançando…' : 'Lançar no Radar'}</button><button type="button" class="lc-bt" data-cheio>Formulário</button></footer>`;
  if(S.contrato){
    for(const id of ['lc_cons','lc_valor','lc_cli','lc_uni','lc_pct'])if($(id))$(id).disabled=true;
    const entrada=S.v.fluxoCliente?.find(x=>x.tipo==='entrada');
    if(entrada&&$('lc_ent')){$('lc_ent').readOnly=true;$('lc_entData').readOnly=S.pagou!=='sim';}
    for(const x of el.querySelectorAll('[data-cheio],.lc-dica'))x.remove();
    $('lc_pct').value=String(v.pct).replace('.',',');
  }
  if(topo) el.querySelector('.lc-corpo').scrollTop = topo;
  contas();
}
// o que muda a cada tecla: o valor da comissão, a caixinha da ficha e a prévia
function contas(){
  const el = $('lcFolha'), t = telas(); if(!el) return; const v = rascunho(), f = F(), tot = cad(v);
  el.querySelector('[data-tot]').innerHTML = tot > 0 ? `${rs(tot)}<small>de ${rs(v.valorImovel)}</small>` : '<small>Diga o % da construtora</small>';
  const ck = el.querySelector('[data-gravar]'), muda = !S.contrato && f.existe && num(v.pct) > 0 && f.pct !== num(v.pct); ck.hidden = !muda; if(muda) ck.querySelector('span').textContent = `Gravar ${pct(v.pct)}% na ficha da ${bonito(f.nome)}, para as próximas`;
  const bf = el.querySelector('[data-ficha]'); if(bf) bf.hidden = !f.existe;
  const P = el.querySelector('[data-previa]'); if(!v.jeito || !(tot > 0)){ P.innerHTML = '<p>Falta o % e como a comissão chega.</p>'; return; }
  const sc = t.motor.schedule(v), L = sc.list, emp = L.reduce((a, p) => a + p.empresa, 0), quem = S.novo ? S.C.itens[1].veio : v.corretor;
  const cab = `<p class="res">Comissão de <b>${rs(sc.total)}</b>${sc.semParcela ? '' : `, ${rs(emp)} para a Fortal${sc.total - emp > 0.005 ? ` e ${rs(sc.total - emp)} para ${quem ? esc(primeiro(quem)) : 'o corretor'}` : ''}`}.</p>`;
  const espera = S.pagou === 'nao' ? `<p class="res">${v.dataEntrada && v.dataEntrada < t.hoje() ? `A entrada venceu em ${dia(v.dataEntrada)}. A comissão só anda quando o cliente pagar.` : `A comissão só anda quando o cliente pagar a entrada${v.dataEntrada ? `, que vence em ${dia(v.dataEntrada)}` : ''}.`}</p>` : '';
  let corpo = '';
  if(L[0] && L[0].aDefinir) corpo = `<p>${v.jeito === 'financiamento' ? 'Fica em aberto, sem data, até sair o financiamento.' : 'Fica em aberto, sem data, até você pôr o cronograma.'}</p>`;
  else {
    const nome = p => p.fluxo ? esc(p.tipo) : v.programado ? `Pagamento ${p.idx + 1}` : p.idx === 0 && !p.semEntrada ? (v.jeito === 'vista' ? 'De uma vez' : 'Entrada') : p.tipo, q = L.length > 5 ? 4 : L.length;
    corpo = `${v.programado ? `<p>${pl(L.length, 'pagamento', 'pagamentos')} no cronograma, ${rs(L.reduce((a, p) => a + p.comissao, 0))}.</p>` : ''}<ul>${L.slice(0, q).map(p => `<li><span>${nome(p)}${p.dataRecebimento ? `, ${v.programado ? 'em' : 'até'} ${dia(p.dataRecebimento)}` : ''}</span><b>${rs(p.comissao)}</b></li>`).join('')}${L.length > q ? `<li><span>e mais ${L.length - q}, ${L[L.length-1].dataRecebimento?"até "+dia(L[L.length-1].dataRecebimento):"com saldo sem data"}</span><b>${rs(L.slice(q).reduce((a, p) => a + p.comissao, 0))}</b></li>` : ''}</ul>`;
    if(sc.semParcela) corpo += `<p class="al">Faltam ${rs(sc.restante)}: diga a parcela do cliente ou escolha outro jeito de receber.</p>`;
    else if(v.programado && Math.abs(L.reduce((a, p) => a + p.comissao, 0) - sc.total) > 0.05) corpo += `<p class="al">O cronograma soma ${rs(L.reduce((a, p) => a + p.comissao, 0))} e a comissão é ${rs(sc.total)}. Confira o %.</p>`;
  }
  if(sc.saldoFluxo>0)corpo+=`<p class="al">Saldo sem cobertura de ${rs(sc.saldoFluxo)}. Confirme o restante com a construtora.</p>`;
  P.innerHTML = cab + espera + corpo;
}
function mudou(e){
  const x = e.target, id = x.id, v = S.v; if(!S.item || !x.closest('#lcFolha')) return; S.erro = ''; const er = $('lcFolha').querySelector('.lc-erro'); if(er) er.textContent = ''; x.classList.remove('ruim'); S.campo = '';
  const sel = x.tagName === 'SELECT' || x.type === 'radio' || x.type === 'checkbox'; if(sel && e.type !== 'change') return; if(!sel && e.type === 'change' && x.type !== 'date') return;
  if(id === 'lc_cons'){ v.construtora = x.value === NOVA ? RG.projetoDe(S.item.dados) : x.value; S.jeitoMao = false; S.pctMao = false; recalcular(); return pintarE(id); }
  if(id === 'lc_cor'){ S.novo = x.value === NOVO; v.corretor = S.novo ? S.C.itens[1].veio : x.value; return contas(); }
  if(id === 'lc_gravar'){ S.gravar = x.checked; return; }
  if(x.name === 'lcJeito'){ v.jeito = x.value; S.jeitoMao = true; if(x.value === 'cronograma' && !S.vezesDe && v.dataEntrada) S.vezesDe = RG.maisMeses(v.dataEntrada, 1); return pintarE('', `[name=lcJeito][value=${x.value}]`); }
  if(x.name === 'lcPagou'){ S.pagou = x.value; if(S.pagou === 'sim' && (!v.dataEntrada || v.dataEntrada > telas().hoje())) v.dataEntrada = telas().hoje(); else if(S.pagou === 'nao') v.dataEntrada = v.fluxoCliente?.find(z=>z.tipo==='entrada')?.data || (S.item.dados || {}).entradaEm || v.dataEntrada || ''; return pintarE('', `[name=lcPagou][value=${x.value}]`); }
  if(id === 'lc_pct'){ const n = lerNum(x.value); v.pct = isFinite(n) && n > 0 && n <= 100 ? n : ''; S.pctMao = true; }
  else if(id === 'lc_valor' || id === 'lc_ent'){ const n = lerNum(x.value); v[id === 'lc_ent' ? 'entrada' : 'valorImovel'] = isFinite(n) && n >= 0 ? n : ''; }
  else if(id === 'lc_data') v.dataVenda = x.value; else if(id === 'lc_uni') v.unidade = x.value.trim(); else if(id === 'lc_cli') v.cliente = x.value.trim();
  else if(id === 'lc_entData') v.dataEntrada = x.value;
  else if(id === 'lc_parc'){ const n = lerNum(x.value); v.parcela = isFinite(n) && n > 0 ? n : 0; } else if(id === 'lc_parc1') v.dataPrimeiraParcela = x.value;
  else if(id === 'lc_vezes') S.vezes = x.value; else if(id === 'lc_vezesDe') S.vezesDe = x.value;
  else if(id === 'lc_colar'){ S.colar = x.value; const r = RG.lerCronograma(x.value, cad(rascunho())); S.prog = r ? r.linhas : []; }
  contas();
}
function pintarE(id, seletor){ pintar(); const x = id ? $(id) : $('lcFolha').querySelector(seletor); if(x) x.focus({preventScroll: true}); }
function clicou(e){
  const q = s => e.target.closest(s); let b;
  if(q('[data-contrato]')&&!S.gravando)return contrato();
  if(q('[data-limpar-fluxo]')&&S.antes&&!S.gravando){
    Object.assign(S,S.antes,{antes:null,contrato:null,erro:'',campo:''});return pintarE('','[data-contrato]');
  }
  if(q('[data-fechar]')) return fechar();
  if(q('[data-pular]')){ S.puladas.add(S.item.crmId); return proxima(S.item.crmId) || fechar(); }
  if((b = q('[data-pct-usar]'))){ S.v.pct = Number(b.dataset.pctUsar); S.pctMao = true; return pintarE('lc_pct'); }
  if(q('[data-dividir]')){ const n = Math.round(lerNum(S.vezes)), v = rascunho(); if(!(n >= 1 && n <= 120) || !DATA.test(S.vezesDe)) return falhou('Diga em quantas vezes e a data do primeiro pagamento.', 'lc_vezes'); S.colar = ''; S.prog = RG.iguais(n, cad(v), S.vezesDe); return pintarE('', '[data-dividir]'); }
  if(q('[data-ficha]')) return ficha(S.v.construtora, () => { recalcular(); pintar(); });
  if(q('[data-cheio]')){ const v = rascunho(), item = S.item, mapa = aprender(v); if(S.pagou === '') v.entradaPaga = !!(v.dataEntrada && v.dataEntrada <= telas().hoje()); ['pct', 'entrada', 'valorImovel'].forEach(k => { if(!v[k]) v[k] = ''; }); fechar(); return A.noFormulario(item, v, mapa); }
  if(q('[data-lancar]')) return lancar();
  if((b = q('summary')) && b.parentElement.hasAttribute('data-detalhe')) S.detalhe = !b.parentElement.open;
}
function falhou(msg, campo){ S.erro = msg; S.campo = campo || ''; S.gravando = false; if(campo && /^lc_(valor|data|uni|cli)$/.test(campo)) S.detalhe = true; pintar(); const x = campo && $(campo); if(x) x.focus(); return false; }
// o que o Radar aprende para a próxima: projeto duvidoso não vira regra
function aprender(v){ const d = S.item.dados || {}, I = S.C.itens, m = {corretor: [(d.corretor && d.corretor.nome) || '', v.corretor || '']}; if(I[0].estado !== 'ver') m.construtora = [RG.projetoDe(d), v.construtora || '']; return m; }
async function lancar(){
  if(S.gravando) return; const t = telas(), v = rascunho(), f = F();
  if(!v.cliente) return falhou('Falta o nome do cliente.', 'lc_cli'); if(!v.construtora) return falhou('Escolha a construtora.', 'lc_cons'); if(!v.corretor) return falhou('Escolha o corretor que leva a comissão.', 'lc_cor');
  if(!(v.valorImovel > 0)) return falhou('Falta o valor do imóvel.', 'lc_valor'); if(!(v.pct > 0)) return falhou('Falta o % de comissão da construtora.', 'lc_pct'); if(!v.jeito) return falhou('Diga como a comissão chega.');
  if(!v.semEntrada&&!S.pagou) return falhou('Diga se o cliente já pagou a entrada.'); if(!v.semEntrada&&!DATA.test(v.dataEntrada || '')) return falhou(S.pagou === 'sim' ? 'Diga o dia em que o cliente pagou.' : 'Diga quando a entrada vence.', 'lc_entData');
  if(S.pagou === 'sim' && v.dataEntrada > t.hoje()) return falhou('A data do pagamento não pode ser depois de hoje.', 'lc_entData');
  const sc = t.motor.schedule(v); if(sc.semParcela) return falhou(`Faltam ${rs(sc.restante)} de comissão: diga a parcela do cliente ou escolha outro jeito de receber.`, 'lc_parc');
  const item = S.item, mapa = aprender(v), novo = S.novo, gravar = S.gravar && f.existe && f.pct !== v.pct; S.gravando = true; S.erro = ''; const b = $('lcFolha').querySelector('[data-lancar]'); b.disabled = true; b.textContent = 'Lançando…';
  if(novo) await t.salvarCorretor(v.corretor);
  if(!f.existe) await t.salvarFicha(v.construtora, {pct: v.pct, jeito: v.jeito === 'cliente' || v.jeito === 'financiamento' ? v.jeito : 'ato', repasse: '7'}); else if(gravar) await t.salvarFicha(v.construtora, {pct: v.pct});
  if(!await t.salvarVenda(v, 'cadastrou a venda (veio do CRM)')) return falhou(`Não deu para salvar: ${t.erroAoSalvar ? t.erroAoSalvar() || 'sem internet' : 'sem internet'}. Tente de novo.`);
  await A.aprovar(item, v.id, mapa); S.gravando = false; if(!$('lcFolha')) return; if(!proxima(item.crmId)) fechar();
}
function proxima(id){ const L = pendentes().filter(i => i.crmId !== id), x = L.find(i => !S.puladas.has(i.crmId)); if(!x){ S.puladas.clear(); return false; } return abrir(x); }

/* ---------- ficha da construtora ---------- */
// a linha da construtora em Ajustes (o app põe na tabela)
function linhaFicha(c, i, vendas, prazo){
  const f = RG.ficha({construtoras: [c]}, c.nome), sub = [f.quem ? `pela ${esc(f.quem)}` : '', f.boleto ? 'por boleto do cliente' : '', prazo ? `prazo: ${esc(prazo.toLowerCase())}` : ''].filter(Boolean).join(', ');
  return `<tr data-cons="${esc(c.nome)}"><td class="name">${esc(c.nome)}${f.certa ? '' : '<div class="sub" style="font-weight:400">sem ficha</div>'}</td><td class="r tn">${pct(c.pct)}%</td><td><div class="lc-fc"><b><span class="pc" style="color:inherit">${pct(c.pct)}%. </span>${f.jeito === 'ato' ? `De uma vez com ato de ${pct(f.atoMin)}% ou mais` : CURTO[f.jeito]}</b><span>${sub}</span></div></td><td class="r tn">${vendas}</td><td><div class="rowbtns"><button type="button" class="btn sm" data-fichac="${i}" aria-label="Mudar a ficha da ${esc(c.nome)}">Mudar</button><button class="iconbtn" title="Remover" data-rmc="${i}" aria-label="Remover ${esc(c.nome)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></div></td></tr>`;
}
const MODOS = [['dias', 'Até N dias depois do cliente'], ['dia', 'Dia fixo do mês'], ['cronograma', 'Cronograma de cada venda'], ['financiamento', 'No repasse do financiamento (sem data)']];
function ficha(nome, pronto){
  const t = telas(), c = (t.config().construtoras || []).find(x => nz(x.nome) === nz(nome)); if(!c || $('lcFichaFundo')) return; const f = RG.ficha(t.config(), nome), rg = t.motor.regra(c.nome), volta = document.activeElement;
  const el = document.createElement('div'); el.className = 'ra-fundo'; el.id = 'lcFichaFundo'; el.style.cssText = 'z-index:80;justify-content:center;align-items:center;padding:16px';
  el.innerHTML = `<form class="ra-card" id="lcFicha" role="dialog" aria-modal="true" aria-labelledby="lcFichaT" novalidate style="max-height:calc(100dvh - 32px);overflow:auto"><h2 id="lcFichaT" style="font-size:24px;text-align:left">Ficha da ${esc(bonito(c.nome))}</h2><p>Vale para as próximas vendas. As que já estão no Radar não mudam.</p>`
    + `<label class="lc-c">Comissão da construtora (%)<input id="lf_pct" inputmode="decimal" value="${campoNum(f.pct)}"></label>`
    + `<label class="lc-c">Como a comissão chega<select id="lf_jeito">${['ato', 'cliente', 'vista', 'cronograma', 'financiamento'].map(k => opcao(k, k === 'ato' ? 'O tamanho do ato decide' : CURTO[k], f.jeito === k)).join('')}</select></label>`
    + `<label class="lc-c" data-so="ato"${f.jeito === 'ato' ? '' : ' hidden'}>De uma vez quando o ato passa de (% do imóvel)<input id="lf_ato" inputmode="decimal" value="${campoNum(f.atoMin)}"></label>`
    + (window.RadarPlanilha ? `<label class="lc-c">Construtora dona do projeto<input id="lf_grupo" value="${esc(c.grupo || '')}" placeholder="${esc(RadarPlanilha.grupo({}, c.nome))}" autocomplete="off"></label>` : '')
    + `<label class="lc-c">Quem paga<input id="lf_quem" value="${esc(f.quem)}" list="lf_lista" placeholder="A própria construtora" autocomplete="off"></label><datalist id="lf_lista">${['WeBroPay', 'LinkPay', 'CRMPAG', 'VitaVendas', 'Nex'].map(x => `<option value="${x}">`).join('')}</datalist>`
    + `<label class="lc-ck"><input type="checkbox" id="lf_boleto"${f.boleto ? ' checked' : ''}><span>O cliente paga por boleto. A comissão só cai depois de cada um.</span></label>`
    + `<div class="lc-par" style="grid-template-columns:minmax(0,1fr) 92px"><label class="lc-c">Prazo da construtora<select id="lf_modo">${MODOS.map(([k, x]) => opcao(k, x, rg.modo === k)).join('')}</select></label><label class="lc-c" data-num${rg.modo === 'dias' || rg.modo === 'dia' ? '' : ' hidden'}><span id="lf_numr">${rg.modo === 'dia' ? 'Dia' : 'Dias'}</span><input id="lf_num" inputmode="numeric" value="${rg.modo === 'dias' || rg.modo === 'dia' ? rg.n : ''}"></label></div>`
    + '<p class="ra-erro" id="lf_erro" role="alert"></p><div class="ra-linha"><button class="ra-btn sec" type="button" data-nao>Cancelar</button><button class="ra-btn" type="submit">Salvar a ficha</button></div></form>';
  document.body.appendChild(el);
  const sair = () => { el.remove(); document.removeEventListener('keydown', esc_, true); if(volta && volta.isConnected) volta.focus(); }, esc_ = e => { if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); sair(); } };
  document.addEventListener('keydown', esc_, true); el.addEventListener('click', e => { if(e.target === el || e.target.closest('[data-nao]')) sair(); });
  $('lf_jeito').addEventListener('change', e => { el.querySelector('[data-so="ato"]').hidden = e.target.value !== 'ato'; });
  $('lf_modo').addEventListener('change', e => { const m = e.target.value, com = m === 'dias' || m === 'dia'; el.querySelector('[data-num]').hidden = !com; $('lf_numr').textContent = m === 'dia' ? 'Dia' : 'Dias'; if(com) $('lf_num').value = m === rg.modo ? rg.n : m === 'dia' ? 10 : 7; });
  $('lcFicha').addEventListener('submit', async e => {
    e.preventDefault(); const p = lerNum($('lf_pct').value), ato = lerNum($('lf_ato').value), jeito = $('lf_jeito').value;
    if(!(p > 0 && p <= 100)){ $('lf_erro').textContent = 'Diga a comissão, como 3,5.'; $('lf_pct').focus(); return; } if(jeito === 'ato' && !(ato > 0 && ato <= 100)){ $('lf_erro').textContent = 'Diga o tamanho do ato, como 12.'; $('lf_ato').focus(); return; }
    const m = $('lf_modo').value, nt = $('lf_num').value.trim(), n = Number(nt); if((m === 'dias' && !(/^\d+$/.test(nt) && n <= 90)) || (m === 'dia' && !(/^\d+$/.test(nt) && n >= 1 && n <= 31))){ $('lf_erro').textContent = m === 'dia' ? 'Informe um dia de 1 a 31.' : 'Informe de 0 a 90 dias.'; $('lf_num').focus(); return; }
    const b = el.querySelector('[type=submit]'); b.disabled = true; const ok = await t.salvarFicha(c.nome, {pct: p, jeito, atoMin: jeito === 'ato' ? ato : c.atoMin, quem: $('lf_quem').value.trim(), grupo: $('lf_grupo') ? $('lf_grupo').value.trim() : c.grupo, boleto: $('lf_boleto').checked, repasse: m === 'dias' ? String(n) : m === 'dia' ? `dia:${n}` : m});
    if(!ok){ b.disabled = false; $('lf_erro').textContent = 'Não deu para salvar agora. Tente de novo.'; return; } sair(); if(pronto) pronto();
  });
  setTimeout(() => { const x = $('lf_pct'); if(x) x.focus(); }, 60);
}

window.RadarLancar = {
  ligar(ajudantes){ A = ajudantes; }, abrir, card, contra, ficha, linhaFicha, conferir, JEITOS: CURTO, EXPLICA,
  pedido(mes){ const m = pedidoDeCancelamento(mes); if(m && telas().copiar) telas().copiar(m); return m; }
};
})();
