/* Radar de Comissões · tela de início, visual "Cidade acesa"
   Cada pagamento de comissão é uma janela: dourada entrou e ficou na Fortal, azul entrou e foi para o corretor, contorno vermelho atrasou,
   apagada falta entrar. O mês é um prédio em obra (uma janela por pagamento); o ano, uma rua de doze prédios (uma janela a cada R$ 5 mil).
   Celular: três partes (Mês, Ano e Indicadores). Computador: tudo numa página só. As contas vêm do painel.js (RadarContas) e os
   desenhos do predios.js (RadarPredios); aqui não se calcula comissão. Só dono e sócios veem; o corretor entra no extrato dele. */
(function(){
'use strict';
const C = window.RadarContas, P = window.RadarPredios;
const {R0, curto, pl, dm, dmy, dec, pc, mi, cap, dias, domingo, pd, nz, MESES, MES3, SEM} = C.fmt;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const telas = () => window.RadarTelas || null;
const nivel = () => (window.RadarApp && typeof window.RadarApp.nivel === 'function') ? window.RadarApp.nivel() : null;
const CEL = window.matchMedia('(max-width: 820px)');
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// a letra dos números grandes não tem o sinal de menos tipográfico
const rm = v => R0(v).replace('−', '-');
const mil = v => Math.round(v / 1000).toLocaleString('pt-BR');
const valeR = v => v >= 1000 ? `R$\u00a0${(v / 1000).toLocaleString('pt-BR')} mil` : R0(v);
// nome de projeto todo em maiúsculas ou todo em minúsculas no cadastro sai com as iniciais maiúsculas
const bonito = n => { const t = String(n || '').trim(), u = t.toUpperCase(), l = t.toLowerCase(); if(t.length < 5 || (t !== u && t !== l) || t === l && t === u) return t; return l.replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, x => x.toLowerCase()); };
const unidade = u => String(u || '').replace(/^raj\s*\d\s*·\s*/i, '').replace(/\s*·\s*/g, ' ').trim();
const obra = s => [bonito(s.construtora) || 'Sem projeto', unidade(s.unidade) ? 'un. ' + unidade(s.unidade) : ''].filter(Boolean).join(' ');
const curtoNome = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0] || 'Sem corretor'; };
const S = (xs, f) => xs.reduce((a, x) => a + f(x), 0);

/* ---------- aparência ---------- */
const CSS = `
body.ini-ativo[data-tela="overview"] .main{padding:0}
body.ini-ativo[data-tela="overview"] .topbar,body.ini-ativo #sec-overview > :not(#raResumo):not(#fortalExecutivo):not(.in-aberto){display:none!important}
body.ini-ativo[data-tela="overview"] .ro-note,body.ini-ativo[data-tela="overview"] .banner{margin:0;border-radius:0;border-width:0 0 1px}
#raResumo{color:var(--tx);font-size:15px;line-height:1.42;font-variant-numeric:tabular-nums}
:where(#raResumo) :is(p,h1,h2,h3,ul,dl,dd){margin:0;padding:0;list-style:none}
:where(#raResumo) :is(button,a){font:inherit;color:inherit;background:none;border:0;padding:0;text-align:inherit;text-decoration:none;cursor:pointer}
:where(#raResumo) button[disabled]{cursor:default}
#raResumo button:focus-visible,#raResumo a:focus-visible,#raResumo [tabindex]:focus-visible{outline:2px solid var(--ouro-t);outline-offset:3px;border-radius:4px}
.in-rm{font-family:var(--letra-t);font-weight:400;line-height:1.05;letter-spacing:.002em;font-variant-numeric:normal}
.in-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#raResumo .t2{color:var(--tx2)}#raResumo .t3{color:var(--tx3)}#raResumo .ou{color:var(--ouro-t)}#raResumo .al{color:var(--alerta)}
#raResumo h2{font-size:30px;line-height:1.12}
.in-jn{display:inline-block;width:10px;height:10px;border-radius:1px;flex:0 0 auto;margin:0 2px;box-shadow:0 0 0 2.5px var(--predio)}
.in-jn.o{background:var(--ouro)}.in-jn.f{background:var(--frio)}.in-jn.d{background:var(--apagada)}.in-jn.g{background:var(--gasto)}
.in-jn.a{background:var(--predio);box-shadow:inset 0 0 0 2px var(--atraso),0 0 0 2.5px var(--predio)}
.in-leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13.5px;color:var(--tx2)}
.in-leg span{display:inline-flex;align-items:center;gap:7px}
.in-cab{display:flex;justify-content:space-between;align-items:baseline;gap:8px 14px;flex-wrap:wrap;padding-bottom:10px}
.in-liga{color:var(--ouro-t);font-weight:600;font-size:14.5px;min-height:44px;margin:-12px 0;display:inline-flex;align-items:center;white-space:nowrap}
.in-passa{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--fio);border-radius:4px;color:var(--tx);flex:none}
.in-passa:hover{border-color:var(--massa)}
.in-passa[disabled]{opacity:.35;cursor:default}
.in-setas{display:inline-flex;gap:8px}
.in-lin{display:flex;align-items:center;gap:12px;border-top:1px solid var(--fio);padding:11px 0;min-height:60px}
.in-lin:is(button){width:100%}
.in-lin:is(button):not([disabled]):hover{background:var(--piso2);box-shadow:-10px 0 0 var(--piso2),10px 0 0 var(--piso2)}
.in-lin .q{flex:1;min-width:0}
.in-lin .q b{font-weight:600;display:block;overflow-wrap:anywhere}
.in-lin .q span{color:var(--tx3);font-size:13.5px;display:block}
.in-lin .q span.al{color:var(--alerta)}
.in-lin .vl{text-align:right;white-space:nowrap;font-weight:600}
.in-lin .vl small{display:block;font-weight:400;font-size:13px;color:var(--tx3)}
.in-cobrar{min-height:44px;padding:0 15px;border:1px solid var(--marca);border-radius:4px;color:var(--ouro-t);font-weight:600;display:inline-flex;align-items:center;flex:none}
.in-cobrar:hover{background:var(--piso2)}
.in-cob{border-top:1px solid var(--fio)}
.in-cob .in-lin{border-top:0}
.in-msg{padding:2px 0 18px}
.in-msg p{background:var(--piso);border:1px solid var(--fio);border-radius:4px;padding:13px 15px;font-size:14.5px;color:var(--tx2);white-space:pre-line;overflow-wrap:anywhere}
.in-msg div{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
.in-msg div>*{flex:1 1 150px;min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-weight:600;border:1px solid var(--marca);color:var(--ouro-t);text-align:center;padding:0 12px}
.in-msg div>*:first-child{background:var(--bt);color:var(--bt-tx);border-color:transparent}
.in-dt{width:44px;flex:0 0 auto;text-align:center;line-height:1.1}
.in-dt b{display:block;font:400 25px/1 var(--letra-t)}
.in-dt small{font-size:12.5px;color:var(--tx3)}
.in-vazio{color:var(--tx3);padding:14px 0;border-top:1px solid var(--fio)}
.in-nota{font-size:13px;color:var(--tx3);margin-top:14px;max-width:110ch}
.in-fig .k{font-size:15px;color:var(--tx2);display:flex;gap:7px;align-items:center}
.in-fig .v{font-family:var(--letra-t);font-size:36px;line-height:1.05;display:block;margin-top:1px;font-variant-numeric:normal}
.in-fig small{font-size:13.5px;line-height:1.35;color:var(--tx3);display:block;margin-top:3px}
.in-fig small.al{color:var(--alerta)}
.in-ver{color:var(--ouro-t);font-weight:600;font-size:13.5px;min-height:44px;min-width:44px;margin:-6px 0 -8px;display:inline-flex;align-items:center;position:relative;z-index:1}
/* mês dia a dia: uma régua que se arrasta ou anda com as setas do teclado */
.in-dias{display:flex;align-items:flex-end;gap:2px;height:168px;touch-action:pan-y;cursor:pointer;position:relative}
.in-dias>i{flex:1 1 0;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;border-radius:2px 2px 0 0;font-style:normal}
.in-dias>i[data-on="1"]{background:var(--luz)}
.in-dias svg{display:block;width:100%;height:auto;max-width:17px}
.in-dias>i>u{display:block;height:2px;width:70%;background:var(--fio);text-decoration:none}
.in-reg{display:flex;gap:2px;border-top:1px solid var(--fio);padding-top:6px;font-size:12px;color:var(--tx3)}
.in-reg span{flex:1 1 0;min-width:0;text-align:center;white-space:nowrap}
.in-reg .hoje{color:var(--ouro-t);font-weight:600}
.in-diz{margin-top:10px;min-height:42px;color:var(--tx2);font-size:14.5px}
/* tabelas */
#raResumo table{width:100%;border-collapse:separate;border-spacing:0;font-size:14.5px}
#raResumo th{font-weight:500;color:var(--tx3);font-size:13.5px;padding:0 0 9px;border:0;text-align:left;white-space:normal;vertical-align:bottom;line-height:1.25}
#raResumo td,#raResumo tbody th{padding:11px 0;border:0;border-top:1px solid var(--fio);vertical-align:top;line-height:1.35}
#raResumo tbody tr:hover td{background:none}
#raResumo .r{text-align:right}
.in-rola{overflow-x:auto}
#raResumo .in-dre{table-layout:fixed;min-width:760px}
#raResumo .in-dre td,#raResumo .in-dre thead th:not(:first-child){text-align:right}
#raResumo .in-dre td{color:var(--tx2)}#raResumo .in-dre tbody th{color:var(--tx);font-size:14.5px;font-weight:500}
#raResumo .in-dre td:last-child{color:var(--tx);font-weight:600}
#raResumo .in-dre .f td,#raResumo .in-dre .f th{font-weight:600;color:var(--tx)}
#raResumo .in-dre .z td,#raResumo .in-dre .z th{font-weight:600;color:var(--ouro-t)}
#raResumo .in-dre .gr th{padding-top:24px;border-top:0;font-size:13.5px;font-weight:500;color:var(--tx3)}
#raResumo .in-dre tbody tr.gr:first-child th{padding-top:4px}
#raResumo .in-lista :is(th,td){padding-right:22px}#raResumo .in-lista :is(th,td):last-child{padding-right:0}
#raResumo .in-lista .cl{font-weight:600}
#raResumo .in-cons{min-width:880px}#raResumo .in-cons td{white-space:nowrap}#raResumo .in-cons td.cl{white-space:normal}
.in-tag{display:block;font-size:13px;color:var(--tx3)}
.in-tag.al{color:var(--alerta)}.in-tag.hj{color:var(--ouro-t)}
/* linhas com janelas */
.in-rank li{display:grid;grid-template-columns:146px minmax(0,1fr) 96px;gap:14px;align-items:center;border-top:1px solid var(--fio);padding:11px 0;min-height:48px}
.in-rank li>b{font-weight:600;overflow-wrap:anywhere;line-height:1.3}
.in-rank li>b small{display:block;font-weight:400;font-size:13px;color:var(--tx3)}
.in-rank li>span{text-align:right;font-weight:600;white-space:nowrap}
.in-rank li>div{overflow:hidden;min-width:0}
.in-rank svg{display:block;max-width:100%}
/* porcentagem em janelas e meses em barrinhas */
.in-ind{border-top:1px solid var(--fio);padding:14px 0 15px}
.in-ind .l1{display:flex;justify-content:space-between;align-items:baseline;gap:14px}
.in-ind .l1 span{font-weight:600}
.in-ind .l1 b{font:400 27px/1.05 var(--letra-t);white-space:nowrap}
.in-ind p{font-size:13.5px;color:var(--tx3);margin-top:3px;line-height:1.4}
.in-ind p+p{color:var(--tx2)}
.dez{display:flex;gap:3px;margin-top:11px;background:var(--predio);padding:3px}
.dez i{flex:1;height:9px;background:var(--apagada);border-radius:1px;overflow:hidden;display:block}
.dez i u{display:block;height:100%;background:var(--ouro)}
.dez.r i u{background:var(--atraso)}.dez.b i u{background:var(--frio)}
.in-serie{display:block;width:100%;max-width:350px;margin-top:11px}
.in-cem{display:flex;gap:26px;align-items:center;padding-top:6px}
.in-cem dl{display:grid;gap:13px}
.in-cem dt{display:flex;gap:8px;align-items:center;font-size:14.5px;color:var(--tx2)}
.in-cem dd{font-size:31px;line-height:1.1}
.in-vista{display:flex;gap:6px;align-items:flex-end}
.in-vista button{flex:1 1 0;min-width:0;text-align:center;font-size:12px;color:var(--tx3);line-height:1.3;border-radius:4px;padding:4px 0}
.in-vista button[aria-pressed="true"]{color:var(--ouro-t);background:var(--luz)}
.in-vista b{display:block;color:var(--tx);font-weight:600;font-size:12.5px;margin-bottom:4px}
.in-vista svg{display:block;margin:0 auto 5px;width:100%;max-width:26px;height:auto}
/* fim: a placa da obra e os painéis detalhados */
.in-placa{padding:6px;border:1px solid var(--marca);border-radius:3px}
.in-placa>div{border:1px solid var(--marca);text-align:center}
.in-dts{display:flex;flex-wrap:wrap;gap:10px}
.in-dts button{min-height:46px;padding:0 16px;border:1px solid var(--fio2);border-radius:4px;font-weight:600}
.in-dts button[aria-expanded="true"]{border-color:var(--ouro-t);color:var(--ouro-t)}
#sec-overview .in-aberto .card{margin:0}
/* ---------------- computador ---------------- */
.pc .in-alto{background:linear-gradient(180deg,var(--ceu1),var(--ceu2));position:relative;overflow:hidden}
.pc .in-barra{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:22px 40px 0;position:relative;z-index:2}
.pc .in-barra p{flex:1;min-width:180px;color:var(--tx2);font-size:15.5px}
.in-bt{min-height:44px;padding:0 17px;border:1px solid var(--massa);border-radius:4px;display:inline-flex;align-items:center;gap:10px;font-weight:600}
.in-bt.cheia{background:var(--bt);color:var(--bt-tx);border-color:transparent}
.in-bt b{color:var(--ouro-t);font-weight:600}
.pc .in-letreiro{display:flex;flex-wrap:wrap;gap:26px 72px;padding:26px 40px 0;position:relative;z-index:2}
.pc .in-grande{font-size:clamp(52px,7.3vw,104px);letter-spacing:-.012em;line-height:1}
.pc .in-letreiro .li{font-size:19px;margin-top:8px}
.pc .in-rot{font-size:18px;color:var(--tx2);display:flex;align-items:center;gap:10px;min-height:44px}
.in-ano{display:inline-flex;align-items:center;gap:4px;color:var(--tx)}
.in-ano .in-passa{width:36px;height:44px;border:0}
.pc .in-foco{padding-top:9px;min-width:300px}
.pc .in-foco h2{font-size:27px;min-height:36px}
.pc .in-foco dl{display:grid;grid-template-columns:auto auto;gap:4px 22px;margin-top:9px;font-size:15px;color:var(--tx2)}
.pc .in-foco dd{text-align:right;font-weight:600;color:var(--tx)}
.pc .in-chao{padding:0 40px}
.in-cidade{display:block;width:100%;height:auto;overflow:visible;margin-top:-60px}
.in-cidade rect[data-torre]{cursor:pointer}
.pc .in-rua{padding:0 40px 26px;border-top:1px solid var(--fio)}
.in-eixo12{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));padding-top:10px}
.in-eixo12 button{min-height:46px;text-align:center;font-size:14px;color:var(--tx3);line-height:1.25;border-radius:4px}
.in-eixo12 b{display:block;color:var(--tx);font-weight:600}
.in-eixo12 i{font-style:normal}
.in-eixo12 button[aria-pressed="true"],.in-eixo12 button[aria-pressed="true"] b{color:var(--ouro-t)}
.pc .in-duas .in-cab{align-items:center;min-height:54px;padding-bottom:8px}
.pc .in-duas{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:44px 56px;padding:48px 40px 0}
.pc .in-larga{padding:52px 40px 0}
.pc .in-obra{display:flex;gap:26px;align-items:flex-end}
.pc .in-obra .in-fig{flex:1;display:grid;gap:16px}
.pc .in-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:36px 56px}
.pc .in-grade>div{display:grid;gap:34px;align-content:start}
.in-grade h3{font-family:var(--letra-t);font-weight:400;font-size:23px;padding-bottom:9px}
.pc .in-placa{margin:56px 40px 0}
.pc .in-placa>div{padding:38px 44px 42px}
.pc .in-placa .gr{font-size:82px;color:var(--ouro-t);margin-top:4px}
.pc .in-placa dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:26px 20px;margin-top:32px;padding-top:28px;border-top:1px solid var(--fio)}
.pc .in-placa dt{font-size:14px;color:var(--tx3)}
.pc .in-placa dd{font:400 26px/1.15 var(--letra-t);margin-top:2px}
.pc .in-fim{padding:52px 40px 48px}
body.ini-ativo #sec-overview > .in-aberto{margin:0 40px 48px}
.pc .in-fim:has([aria-expanded="true"]){padding-bottom:24px}
@media (max-width:1240px){.in-cidade{margin-top:14px}}
@media (max-width:1080px){.pc .in-barra,.pc .in-letreiro,.pc .in-chao,.pc .in-rua,.pc .in-duas,.pc .in-larga,.pc .in-fim{padding-left:28px;padding-right:28px}.pc .in-placa{margin-left:28px;margin-right:28px}}
.in-mil{display:none}
@media (max-width:920px){.pc .in-eixo12 i{display:none}.in-mil{display:inline}}
/* ---------------- celular ---------------- */
@media (max-width:820px){
body.ini-ativo[data-tela="overview"] .main{padding:0 0 96px}
body.ini-ativo #sec-overview > .in-aberto{margin:0 16px 24px}
body.ini-ativo:not(.ini-ind) #sec-overview > .in-aberto{display:none!important}
}
.cel{max-width:560px;margin:0 auto}
#raResumo.cel h2{font-size:25px}
.cel .in-topo{display:flex;align-items:center;gap:8px;padding:calc(14px + env(safe-area-inset-top,0px)) 20px 0;position:relative;z-index:2}
.cel .in-simb{width:42px;height:36.4px;overflow:hidden;flex:none;display:block}
.cel .in-simb img{width:52px;height:auto;display:block;margin:-1px 0 0 -4px}
.cel .in-seg{display:flex;flex:1;justify-content:center;gap:2px}
.in-seg button{min-height:44px;padding:0 12px;display:flex;align-items:center;color:var(--tx2);font-weight:500;position:relative}
.in-seg button[aria-current]{color:var(--tx);font-weight:600}
.in-seg button[aria-current]::after{content:"";position:absolute;left:12px;right:12px;bottom:7px;height:2px;background:var(--ouro-t)}
.in-sino{width:44px;height:44px;display:flex;align-items:center;justify-content:center;position:relative;color:var(--tx);flex:none}
.in-sino b{position:absolute;top:1px;right:-1px;min-width:19px;height:19px;border-radius:10px;background:var(--alerta);color:var(--piso);font-size:12px;line-height:19px;font-weight:600;text-align:center;padding:0 4px}
.cel .in-ceu{background:linear-gradient(180deg,var(--ceu1),var(--ceu2));position:relative;overflow:hidden;border-bottom:1px solid var(--fio)}
.cel .in-ceu>svg{position:absolute;display:block;left:0;bottom:0;width:100%}
.cel .in-rot{font-size:16px;color:var(--tx2)}
.cel .in-heroi{position:absolute;left:20px;right:20px;z-index:2}
.cel .in-heroi .cima{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px}
.cel .in-heroi .in-passa{border:0;width:44px}
.cel .in-heroi .in-setas{gap:0;margin-right:-10px}
.cel .in-grande{font-size:62px;letter-spacing:-.005em}
.cel .in-grande.longo{font-size:50px}
.cel .in-heroi.in-figs{display:grid;gap:16px;width:186px;right:auto}
.cel .in-fig .k{font-size:14px}
.cel .in-fig .v{font-size:29px}
.cel .in-fig small{font-size:13px}
.cel section.in-sec{padding:26px 20px 0}
.cel .in-nota.fora{padding:12px 20px 0;margin:0}
.cel .in-eixo{display:flex;padding:7px 20px 0}
.cel .in-eixo span{flex:1;text-align:center;font-size:12px;color:var(--tx3)}
#raResumo.cel .in-torre{position:absolute;bottom:0;border-radius:3px 3px 0 0;display:block;top:176px}
#raResumo.cel .in-torre[aria-pressed="true"]{background:var(--luz)}
.cel .in-placar{display:grid;grid-template-columns:1fr 1fr;gap:17px 18px;padding-top:15px;border-top:1px solid var(--fio)}
.cel .in-placar dt{font-size:13.5px;color:var(--tx3)}
.cel .in-placar dd{font:400 26px/1.1 var(--letra-t);margin-top:1px;font-variant-numeric:normal}
.cel .in-placar dd small{font:400 13px/1.3 var(--letra);color:var(--tx2);display:block;margin-top:2px}
#raResumo.cel .in-tab{table-layout:fixed;font-size:14px}
#raResumo.cel .in-tab th{font-size:12.5px;text-align:right}#raResumo.cel .in-tab td{padding:9px 0;text-align:right}
#raResumo.cel .in-tab th:first-child,#raResumo.cel .in-tab td:first-child{text-align:left;color:var(--tx2)}
#raResumo.cel .in-tab td:last-child{color:var(--ouro-t);font-weight:600}
#raResumo.cel .in-tab tfoot td{font-weight:600;color:var(--tx);border-top:2px solid var(--marca)}#raResumo.cel .in-tab tfoot td:last-child{color:var(--ouro-t)}
.cel .in-tres{display:flex;border:1px solid var(--massa);border-radius:4px;overflow:hidden;margin:2px 0 16px}
.in-tres button{flex:1;min-height:44px;text-align:center;font-weight:600;font-size:14px;color:var(--tx2)}
.in-tres button[aria-pressed="true"]{background:var(--piso);color:var(--ouro-t)}
.cel .in-rank li{grid-template-columns:118px minmax(0,1fr) 84px;gap:10px}
.cel .in-cem{gap:22px}.cel .in-cem dd{font-size:26px}
.cel .in-dias{height:140px;gap:1px}
.cel .in-vista{gap:3px}
.cel .in-placa{margin:30px 20px 0}
.cel .in-placa>div{padding:22px 18px 20px}
.cel .in-placa .gr{font-size:46px;color:var(--ouro-t);margin-top:6px}
.cel .in-placa dl{margin-top:18px;text-align:left}
.cel .in-placa dl div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--fio);font-size:14.5px;color:var(--tx2)}
.cel .in-placa dd{color:var(--tx);font-weight:600;white-space:nowrap}
.cel .in-grade{display:grid;gap:30px}
.cel .in-grade>div{display:grid;gap:30px}
.cel .in-dts button{flex:1 1 46%}
.cel .in-blocos li{border-top:1px solid var(--fio);padding:12px 0}
.cel .in-blocos .l1{display:flex;justify-content:space-between;gap:12px}
.cel .in-blocos b{font-weight:600}
.cel .in-blocos span{font-size:13.5px;color:var(--tx3)}
.cel .in-blocos .l2{display:flex;justify-content:space-between;gap:12px;align-items:flex-end;margin-top:2px}
#raResumo.cel .in-ab{min-height:44px;min-width:58px;justify-content:flex-end;margin:-10px 0}
.in-ab{color:var(--ouro-t);font-weight:600;display:inline-flex;align-items:center;min-height:30px}
#raResumo .in-cal{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:5px;max-width:100%;margin:0}
#raResumo .in-cal :is(button,select){height:39px;border:1px solid var(--fio);border-radius:9px;background:var(--piso);font:600 14px var(--letra);color:var(--tx);min-width:0}
#raResumo .in-cal button{width:36px}
#raResumo .in-cal select{padding:0 7px}
#raResumo .in-cal [data-in-mes]{width:124px}
#raResumo .in-cal [data-in-ano]{width:82px}
#raResumo .in-cal :is(button,select):hover{border-color:var(--fio2)}
#raResumo .in-dias[data-sem-movimento]{background:repeating-linear-gradient(0deg,transparent,transparent 33%,var(--fio) calc(33% + 1px))}
#raResumo .in-dias[data-sem-movimento]::before{content:attr(data-sem-movimento);position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:max-content;max-width:88%;pointer-events:none;text-align:center;color:var(--tx2);font:500 14px/1.4 var(--letra);background:var(--piso);padding:8px 13px;border-radius:9px}
#raResumo.cel .in-cal{margin:0 0 5px}
#raResumo.cel .in-cal :is(button,select){height:42px}
#raResumo.cel .in-heroi .in-rot[data-mes-da-conta]{font:600 15px/1.2 var(--letra)}
@media(max-width:390px){#raResumo.cel .in-heroi .in-grande{font-size:clamp(36px,12.5vw,52px)}}
@media(max-width:369px){
  #raResumo.cel .in-topo{padding-inline:10px;gap:4px}
  #raResumo.cel .in-seg button{padding-inline:8px;font-size:14px}
  #raResumo.cel .in-seg button[aria-current]::after{left:8px;right:8px}
}
@media(max-width:345px){#raResumo .in-cal{gap:3px}#raResumo .in-cal select{padding:0 3px}}
/* as janelas acendem uma vez, quando a tela abre */
@keyframes in-acende{from{opacity:.08}}
.acende .in-alto .jan,.acende .in-ceu .jan,.acende .in-obra .jan{animation:in-acende .5s cubic-bezier(.2,.7,.3,1) both}
.acende .jan.ouro2{animation-delay:.16s!important}.acende .jan.ouro3{animation-delay:.3s!important}.acende .jan.frio{animation-delay:.42s!important}.acende .jan.atraso{animation-delay:.56s!important}
@media (prefers-reduced-motion:reduce){.acende .jan{animation:none!important}}
`;
const folha = document.createElement('style'); folha.textContent = CSS; document.head.appendChild(folha);

/* ---------- estado ---------- */
// parte: o que o celular mostra. k: o mês da conta. ano e tor: o ano e o prédio escolhido. lista, dia, cob, dt: o que está aberto
const E = {parte: 'mes', k: '', ano: 0, tor: -1, lista: '', dia: 0, cob: '', vm: '', dt: '', tab: 'extrato', mais: {}};
let B = null, ultimoHtml = '', primeira = true, copiou = '';

// junta as contas uma vez por atualização dos dados; mexer na tela não refaz conta de venda
function juntar(t){
  const hoje = t.hoje(), L = C.lancamentos(t), h = hoje.slice(0, 7);
  B = {t, hoje, h, L, anos: C.anos(t,L), aberto: C.emAberto(t, L), faixa: C.faixa(L), prazos: C.prazos(t), vista: {}, porAno: {}, radar: {}, ger: {}, ext: {}, mes: {},
    atr: L.filter(x => !x.p.pago && x.etapa === 'atraso').sort((a, b) => b.p.comissao - a.p.comissao || a.p.dataRecebimento.localeCompare(b.p.dataRecebimento))};
  const p=t.periodo?.();
  if(p?.mes>=1 && p.mes<=12 && B.anos.includes(+p.ano)) escolher(p.ano+'-'+String(p.mes).padStart(2,'0'));
  else if(!E.k || E.k === E.h || !B.anos.includes(E.ano)) escolher(h);
  E.h = h;
}
// Um único mês governa a torre, o quadro mensal e a tabela anual.
// Ao abrir as análises, a visão executiva fornece o período sem receber um evento de volta.
function escolher(k, publicar = false){
  if(!B || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(k) || !B.anos.includes(+k.slice(0, 4))) return;
  if(E.k !== k){
    E.k = k; E.ano = +k.slice(0, 4); E.tor = +k.slice(5) - 1; E.dia = 0; E.lista = ''; E.vm = k;
  }
  if(publicar){
    window.FortalExecutivo?.periodo?.(k);
    pintar();
    if(E.dt) B.t.atualizarDetalhes?.();
  }
}
const cache = (o, k, f) => k in o ? o[k] : (o[k] = f());
const mesDe = k => C.mesDe(k, B.hoje), doMes = M => cache(B.mes, M.k, () => C.doMes(B.L, M, B.hoje));
const anoDe = y => cache(B.porAno, y, () => { const M = C.caixa().M; return C.porAno(B.t, y, M && M.ultimoDia); });
// o que foi vendido no mês ('2026-12') ou no ano ('2026'), igual ao CRM; o que caiu fica à parte (regras.js)
const vendDe = k => cache(B.porAno, 'v' + k, () => B.t.contaVgv().vendido(window.RadarApp && RadarApp.vgv ? RadarApp.vgv() : null, B.t.vendas(), k));
const partesDe = (v, um) => [v.partes.caiu.n ? `${pl(v.partes.caiu.n, 'caiu', 'caíram')}` : '', v.partes.falta.n ? pl(v.partes.falta.n, 'falta lançar', 'faltam lançar') : ''].filter(Boolean).join(', ') || um;
const gerDe = y => cache(B.ger, y, () => C.geradaAno(B.t, y)), radarDe = y => cache(B.radar, y, () => C.anoRadar(B.L, y));
const extDe = y => cache(B.ext, y, () => { const M = C.caixa().M; if(!M) return null; try{ return C.extrato(M, y); }catch(e){ console.error(e); return null; } });
const torre = () => E.tor;

/* ---------- peças ---------- */
const seta = (dir, attr, rot, some) => `<button type="button" class="in-passa" ${attr} aria-label="${rot}"${some ? ' disabled' : ''}><svg width="9" height="15" viewBox="0 0 9 15" aria-hidden="true"><path d="${dir < 0 ? 'M8 1L1.5 7.5L8 14' : 'M1 1L7.5 7.5L1 14'}" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button>`;
const legenda = extra => `<div class="in-leg"><span><i class="in-jn o"></i>Entrou, da Fortal</span><span><i class="in-jn f"></i>Entrou, do corretor</span><span><i class="in-jn a"></i>Atrasada</span><span><i class="in-jn d"></i>Falta entrar</span>${extra || ''}</div>`;
const quando = d => { const x = pd(d); return x ? `${SEM[x.getDay()]} ${dm(d)}` : ''; };
const abrir = x => `<button type="button" class="in-ab" data-ir="venda:${esc(x.s.id)}:${x.p.idx}" aria-label="Abrir a venda de ${esc(x.s.cliente || 'cliente')}">Abrir</button>`;
function limites(){ return [B.anos[B.anos.length-1]+'-01', B.anos[0]+'-12']; }
function passosMes(){
  const [a,b] = limites();
  const op = (v,r,k) => `<option value="${v}"${+v === +k ? ' selected':''}>${r}</option>`;
  return `<span class="in-setas in-cal">${seta(-1, 'data-passo-mes="-1"', 'Mês anterior', E.k <= a)}<select data-in-mes aria-label="Mês da análise">${MESES.map((m,i)=>op(i+1,cap(m),E.tor+1)).join('')}</select><select data-in-ano aria-label="Ano da análise">${B.anos.map(y=>op(y,y,E.ano)).join('')}</select>${seta(1, 'data-passo-mes="1"', 'Próximo mês', E.k >= b)}</span>`;
}

// o prédio do mês: uma janela por pagamento. `teto` segura a altura para a grua não encostar no número
function obraDoMes(D, {alto, x = null, larg = 390, teto}){
  const nE = D.entrou.length, nA = D.certo.filter(q => q.p.dataRecebimento < B.hoje).length, nP = D.certo.length - nA, total = nE + nA + nP;
  const cols = total > 96 ? 6 : 4, w = cols === 6 ? 9.4 : 15, gx = cols === 6 ? 3.92 : 6, pad = 9; let h = 11.5, gy = 6;
  const andares = Math.max(1, Math.ceil(total / cols)), cheia = andares * (h + gy) - gy;
  if(cheia + 2 * pad > teto){ const f = (teto - 2 * pad) / cheia; h *= f; gy *= f; }
  const lp = cols * w + (cols - 1) * gx + 2 * pad, x0 = x == null ? larg - 20 - lp : x;
  return Object.assign(P.predio({x: x0, yb: alto, cols, grupos: [['ouro', nE], ['atraso', nA], ['apagada', nP]], w, h, gx, gy, pad}), {x: x0, total, nE, nA, nP});
}
// quanto vale cada janela da rua: R$ 5 mil, ou mais se um mês não couber em `cabe` janelas
const VALES = [5000, 10000, 20000, 50000, 100000, 200000];
function valeDaRua(ms, cabe){ const mx = Math.max(0, ...ms.map(m => m.com)); return VALES.find(v => mx / v <= cabe) || VALES[VALES.length - 1]; }
const partesDoMes = (m, vale) => { const of = Math.round(m.recEmp / vale), fr = Math.round((m.rec - m.recEmp) / vale), at = Math.round(m.atr / vale), tot = m.com > 0 ? Math.max(1, Math.round(m.com / vale)) : 0; return [['ouro', of], ['frio', fr], ['atraso', at], ['apagada', Math.max(0, tot - of - fr - at)]]; };
function torres(Y, x0, x1, yb, cols, {folga = .2, vale, razao = 1, gr = .3}){
  const passo = (x1 - x0) / 12, larg = passo * (1 - folga), w = larg / (cols + (cols - 1) * gr + 2 * gr), g = w * gr; let s = ''; const cx = [];
  Y.mes.forEach((m, i) => { const x = x0 + i * passo + (passo - larg) / 2, vazio = !(m.com > 0), r = vazio ? {svg: `<rect x="${x.toFixed(1)}" y="${yb - 3}" width="${larg.toFixed(1)}" height="3" fill="var(--predio)"/>`, larg, topo: yb - 3} : P.predio({x, yb, cols, grupos: partesDoMes(m, vale), w, h: w * razao, gx: g, gy: g, pad: g});
    s += r.svg; cx.push({x: x0 + i * passo, passo, topo: r.topo, xp: x, larg: r.larg}); });
  return {svg: s, cx};
}
// a grua fica em cima do mês em obra e o braço passa por cima dos prédios vizinhos, sem subir no texto (teto).
// Nos primeiros meses do ano ela vira para a direita, para não sair da rua
function gruaDaRua(cs, i, alt, braco, contra, op, teto){
  const c = cs[i], x = c.xp + c.larg * .6, vira = x - braco < 0, [dist, cabo, lado] = op.carga;
  if(!vira) cs.forEach((v, j) => { if(j !== i && v.xp < x && v.xp + v.larg > x - braco) alt = Math.max(alt, c.topo - v.topo + (v.xp < x - dist + lado && v.xp + v.larg > x - dist - lado ? cabo + lado * 1.5 + 4 : op.passo)); });
  const g = P.guindaste(x, c.topo, Math.max(op.passo * 2, Math.min(alt, c.topo - teto - op.passo * 2.1)), braco, contra, op);
  return vira ? `<g transform="translate(${(2 * x + op.passo * .8).toFixed(1)} 0) scale(-1 1)">${g}</g>` : g;
}
// a rua com a grua: se o prédio do mês em obra não deixar lugar para ela embaixo do texto, cada janela passa a valer mais
function rua(Y, x0, x1, yb, cols, cabe, op, grua){
  const agora = E.ano === +B.h.slice(0, 4) ? +B.h.slice(5, 7) - 1 : -1, monta = v => torres(Y, x0, x1, yb, cols, Object.assign({vale: v}, op)); let k = VALES.indexOf(valeDaRua(Y.mes, cabe)), r = monta(VALES[k]);
  if(agora < 0) return {r, vale: VALES[k], svg: ''};
  const teto = grua.teto(agora); while(r.cx[agora].topo < teto + grua.op.passo * 4.1 && k < VALES.length - 1) r = monta(VALES[++k]);
  return {r, vale: VALES[k], svg: gruaDaRua(r.cx, agora, grua.alt, grua.braco, grua.contra, grua.op, teto)};
}

/* ---------- mês ---------- */
function falas(M, D){
  const atrasoEmp = S(D.certo.filter(x => x.p.dataRecebimento < B.hoje), x => x.p.empresa);
  if(M.atual) return {titulo: `Na conta da Fortal em ${M.nome}`, cab: `${cap(M.nome)} na conta`, um: 'Já entrou para a Fortal', falta: 'A receber no fechamento',
    faltaS: atrasoEmp > .5 ? [`${R0(atrasoEmp)} já ${D.certo.filter(x => x.p.dataRecebimento < B.hoje).length === 1 ? 'atrasou' : 'atrasaram'}`, 'al'] : [D.certo.length ? 'Tudo dentro do prazo' : 'Nada certo por receber', ''], pode: `se os clientes pagarem as entradas até ${dm(M.fim)}`};
  if(M.passou) return {titulo: `Entrou para a Fortal em ${M.nome}`, cab: M.titulo, um: 'Entrou para a Fortal', falta: 'Fechamento em aberto',
    faltaS: D.certo.length ? [`${pl(D.certo.length, 'pagamento ainda não entrou', 'pagamentos ainda não entraram')}`, 'al'] : [D.entrou.length ? 'Tudo o que era certo entrou' : 'Sem repasses confirmados no mês', ''], pode: `se os clientes pagarem as entradas de ${M.nome}`};
  return {titulo: `Certo para ${M.nome}`, cab: M.titulo, um: 'Já entrou para a Fortal', falta: `Certo para ${M.nome}`, faltaS: [D.certo.length ? 'O cliente já pagou, falta a construtora' : 'Nada certo ainda para o mês', ''], pode: `se os clientes pagarem as entradas de ${M.nome}`};
}
const legendaObra = (o, M) => !o.total ? `Nenhum pagamento ${M.passou ? 'entrou' : 'certo'} em ${M.nome}${M.passou ? '' : ' ainda'}.` : `Cada janela é um pagamento do mês. ${o.nE && o.nE === o.total ? (o.total === 1 ? 'A única acendeu.' : `Todas as ${o.total} acenderam.`) : o.nE ? `Das ${o.total}, ${o.nE === 1 ? '1 já acendeu' : `${o.nE} já acenderam`}${o.nA ? ` e ${o.nA === 1 ? '1 está atrasada' : `${o.nA} estão atrasadas`}` : ''}.` : `${o.total === 1 ? 'É 1' : `São ${o.total}`}${o.nA ? `, com ${o.nA === 1 ? '1 atrasada' : `${o.nA} atrasadas`}` : ', nenhuma acesa ainda'}.`}`;
const ver = (card, rot) => `<button type="button" class="in-ver" data-ver="${card}" aria-expanded="${E.lista === card}">${rot}</button>`;
function figuras(M, D, F, comEntrou, semCerto){
  const nA = D.ent.length, um = (card, jn, k, v, s, cl, q, rot) => `<div data-card="${card}"><span class="k">${jn ? `<i class="in-jn ${jn}"></i>` : ''}${k}</span><span class="v">${rm(v)}</span><small${cl ? ` class="${cl}"` : ''}>${s}</small>${q ? ver(card, E.lista === card ? 'Fechar a lista' : rot) : ''}</div>`;
  return (comEntrou && !(!M.atual && !M.passou) ? um('entrou', 'o', F.um, D.entrouEmp, pl(D.entrou.length, 'pagamento', 'pagamentos'), '', D.entrou.length, `Ver ${D.entrou.length === 1 ? 'o pagamento' : `os ${D.entrou.length}`}`) : '')
    + (semCerto ? `<div data-card="emp"><span class="k"><i class="in-jn d"></i>${pl(D.certo.length, 'pagamento', 'pagamentos')}</span><small>${F.faltaS[0]}</small>${D.certo.length ? ver('emp', E.lista === 'emp' ? 'Fechar a lista' : 'Ver a lista') : ''}</div>` : '') + (semCerto ? '' : um('emp', 'd', F.falta, D.emp, F.faltaS[0], F.faltaS[1], D.certo.length, `Ver ${D.certo.length === 1 ? 'o pagamento' : `os ${D.certo.length}`}`))
    + (M.passou && !nA ? '' : `<div data-pode><span class="k">Pode entrar ainda</span><span class="v">${rm(D.entEmp)}</span><small>${nA ? F.pode : 'Nenhuma entrada vence no mês'}</small></div>`);
}
function chega(M, D){
  const xs = D.agenda.filter(x => x.p.dataRecebimento >= B.hoje), g = new Map(); xs.forEach(x => { const k = x.p.dataRecebimento; if(!g.has(k)) g.set(k, []); g.get(k).push(x); });
  if(M.passou) return '';
  const li = [...g].map(([d, ys]) => { const um = ys.length === 1, pj = [...new Set(ys.map(y => bonito(y.s.construtora)))];
    return `<li><button type="button" class="in-lin" ${um ? `data-ir="venda:${esc(ys[0].s.id)}:${ys[0].p.idx}"` : 'data-ver="agenda"'}><span class="in-dt"><b>${+d.slice(8, 10)}</b><small>${d === B.hoje ? 'hoje' : SEM[pd(d).getDay()]}</small></span><span class="q"><b>${um ? esc(obra(ys[0].s)) : `${ys.length} pagamentos`}</b><span>${um ? esc(curtoNome(ys[0].s.corretor)) : esc(pj.join(', '))}</span></span><span class="vl">${R0(S(ys, y => y.p.comissao))}</span></button></li>`; }).join('');
  return `<section class="in-sec" data-bloco="chega"><div class="in-cab"><h2>${M.atual ? 'Chega até o fim do mês' : `Chega em ${M.nome}`}</h2></div>${li ? `<ul>${li}</ul>` : `<p class="in-vazio">Nada certo para chegar ${M.atual ? 'até o fim do mês' : `em ${M.nome}`}. ${D.ent.length ? 'Há entradas de clientes por vencer.' : ''}</p>`}</section>`;
}
// a mesma mensagem que o app monta em Cobranças, para uma cobrança só
function cobranca(x){
  const k = `${x.s.id}:${x.p.idx}`, on = E.cob === k, d = dias(x.p.dataRecebimento, B.hoje), msg = on ? B.t.msgConstrutora(x.s.construtora, [Object.assign({}, x.p, {venda: x.s})]) : '';
  return `<li class="in-cob" data-atrasada="${esc(k)}"><div class="in-lin"><div class="q"><b>${esc(obra(x.s))}</b><span class="al">${pl(d, 'dia', 'dias')} de atraso, ${esc(curtoNome(x.s.corretor))}</span></div><div class="vl">${R0(x.p.comissao)}</div><button type="button" class="in-cobrar" data-cobrar="${esc(k)}" aria-expanded="${on}" aria-label="Cobrar ${esc(obra(x.s))}">${on ? 'Fechar' : 'Cobrar'}</button></div>`
    + (on ? `<div class="in-msg"><p>${esc(msg)}</p><div><button type="button" data-copiar="${esc(k)}">${copiou === k ? 'Copiada' : 'Copiar mensagem'}</button><a data-zap href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Abrir no WhatsApp</a></div></div>` : '') + '</li>';
}
function cobrarHoje(q){
  const A = B.atr, v = S(A, x => x.p.comissao), av = avisos();
  return `<section class="in-sec" data-bloco="cobrar"><div class="in-cab"><h2>Cobrar hoje</h2>${A.length ? `<button type="button" class="in-liga" data-ver="atr" aria-expanded="${E.lista === 'atr'}" data-card="atr"><span>${pl(A.length, 'atrasado', 'atrasados')}, <span class="v">${R0(v)}</span></span></button>` : ''}</div>`
    + (A.length ? `<ul>${A.slice(0, q).map(cobranca).join('')}</ul>${A.length > q ? `<p style="border-top:1px solid var(--fio)"><button type="button" class="in-liga" style="margin:4px 0 0" data-ir="cobrancas">Ver todas as cobranças</button></p>` : ''}` : '<p class="in-vazio">Nenhuma construtora atrasada hoje.</p>') + av + '</section>';
}
// o que também pede ação: vendas do CRM esperando revisão (só o dono) e cobranças com mais de 30 dias
function avisos(){
  const v30 = B.L.filter(({p,etapa}) => !p.pago && ((etapa === 'atraso' && p.dataRecebimento && dias(p.dataRecebimento, B.hoje) > 30) || (p.status === 'cliente' && p.dataCliente && dias(p.dataCliente, B.hoje) > 30)));
  const l = []; crmVisto = numeroCrm();
  if(crmVisto && CEL.matches) l.push(`<button type="button" class="in-lin" data-ir="crm"><span class="q"><b>${pl(crmVisto, 'venda do CRM', 'vendas do CRM')}</b><span>Para conferir e lançar</span></span><span class="in-ab">Abrir</span></button>`);
  if(v30.length) l.push(`<button type="button" class="in-lin" data-v30="${v30.length}" data-ir="cobrancas"><span class="q"><b>${pl(v30.length, 'cobrança vencida', 'cobranças vencidas')} há mais de 30 dias</b><span>${curto(S(v30, x => x.p.comissao))} de comissão, com clientes e construtoras</span></span><span class="in-ab">Ver</span></button>`);
  return l.length ? `<div data-acoes>${l.join('')}</div>` : '';
}
function porDentro(M, D){
  const dom = domingo(B.hoje), sem = B.L.filter(x => ['espera','programado','futuro'].includes(x.etapa) && x.p.dataRecebimento >= B.hoje && x.p.dataRecebimento <= dom);
  const progSemana = sem.filter(x => x.etapa === 'programado');
  const V = M.atual || M.passou ? C.vendasDe(B.t, `${M.k}-01`, M.atual ? B.hoje : M.fim) : null, cel = CEL.matches;
  const l = (card, rot, v, s, q) => `<li><button type="button" class="in-lin" data-card="${card}" data-ver="${card}" aria-expanded="${E.lista === card}"${q ? '' : ' disabled'}><span class="q"><b>${rot}</b><span>${s}</span></span><span class="vl"><span class="v">${v}</span>${q ? `<small class="ou">${E.lista === card ? 'Fechar' : 'Ver a lista'}</small>` : ''}</span></button>${cel && E.lista === card ? lista(M, D) : ''}</li>`;
  const X = V ? vendDe(M.k) : null;
  return `<section class="in-sec" data-bloco="dentro"><div class="in-cab"><h2>Por dentro de ${M.nome}</h2></div><ul>`
    + l('cor', 'Vai para os corretores', R0(D.cor), D.porCor.length ? `${pl(D.porCor.length, 'corretor recebe', 'corretores recebem')} do que falta entrar` : 'Nenhum corretor recebe ainda', D.certo.filter(x => !x.p.repassado && x.p.corretor > .005).length)
    + (D.programados.length ? l('prog', 'Repasses previstos no cronograma', R0(D.progCom), `${pl(D.programados.length, 'repasse', 'repasses')} sem confirmação de pagamento do cliente · ${R0(D.progEmp)} para a Fortal`, D.programados.length) : '')
    + l('parc', 'Parcelas dos clientes em aberto', R0(D.parcCli), D.parc.length ? `${pl(D.parc.length, 'parcela', 'parcelas')}, ${D.parc.length === 1 ? 'gera' : 'geram'} ${R0(D.parcCom)} de comissão` : 'Nenhuma parcela em aberto', D.parc.length)
    + l('ent', 'Entradas dos clientes em aberto', R0(D.entCli), D.ent.length ? `${pl(D.ent.length, 'entrada', 'entradas')}, ${D.ent.length === 1 ? 'libera' : 'liberam'} ${R0(D.entCom)} de comissão` : `Nenhuma entrada vence ${M.atual ? 'até o fim do mês' : 'no mês'}`, D.ent.length)
    + (M.atual ? `<li><button type="button" class="in-lin" data-ir="semana"><span class="q"><b>Esta semana, até ${dm(dom)}</b><span>${sem.length ? pl(sem.length, 'pagamento previsto', 'pagamentos previstos') : 'Nada previsto até lá'}${progSemana.length ? ` · ${R0(S(progSemana, x=>x.p.comissao))} no cronograma sem confirmação` : ''}</span></span><span class="vl"><span class="v">${R0(S(sem, x => x.p.comissao))}</span></span></button></li>` : '')
    + (V ? `<li><button type="button" class="in-lin" data-ir="vendas" data-vendas="${X.n}"><span class="q"><b>${pl(X.n, 'venda', 'vendas')} ${M.atual ? `em ${M.nome}, até hoje` : `em ${M.nome}`}</b><span>VGV de ${R0(X.vgv)}${X.n !== X.partes.valendo.n ? `.<br>Valendo ${X.partes.valendo.n}, ${R0(X.partes.valendo.vgv)}. ${cap(partesDe(X, ''))}` : ''}</span></span><span class="vl"><span class="v">${R0(V.com)}</span><small>${R0(V.emp)} da Fortal</small></span></button></li>` : '') + '</ul></section>';
}
const textoDia = (M, d, o) => { const x = new Date(M.ano, M.mm - 1, d); return `${cap(SEMANA[x.getDay()].toLowerCase())}, ${d}/${M.mm}: ` + (o.e + o.a + o.p ? [o.e ? `entrou ${R0(o.e)}` : '', o.a ? `atrasado ${R0(o.a)}` : '', o.p ? `no prazo ${R0(o.p)}` : ''].filter(Boolean).join(', ') : 'nada'); };
function diaADia(M, D){
  const ds = Array.from({length: M.dias}, (_, i) => i + 1), o = d => D.dd[String(d).padStart(2, '0')], tot = d => o(d).e + o(d).a + o(d).p, mx = Math.max(...ds.map(tot)), hj = M.atual ? +B.hoje.slice(8, 10) : 0, altura = CEL.matches ? 128 : 156;
  // a coluna tem uns 17 px no computador e uns 10 px no celular; a janela estica até o dia mais cheio ocupar a altura toda
  const vale = [500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000].find(v => mx / v <= 26) || 100000, w = 6, g = 1.7, esc_ = (CEL.matches ? 10.3 : 17) / 17.1;
  const and = Math.max(1, Math.ceil(Math.max(1, Math.round(mx / vale)) / 2)), h = Math.max(4, Math.min(CEL.matches ? 12 : 9, (altura / esc_ - 2 * g) / and - g));
  const col = d => { const q = o(d); if(!tot(d)) return '<u></u>'; const n = Math.max(1, Math.round(tot(d) / vale)); let e = Math.round(q.e / vale), a = Math.round(q.a / vale); if(q.a > .5 && !a) a = 1; if(q.e > .5 && !e) e = 1; const p = q.p > .5 ? Math.max(1, n - e - a) : 0, r = P.predio({x: 0, yb: 200, cols: 2, grupos: [['ouro', e], ['atraso', a], ['apagada', p]], w, h, gx: g, gy: g, pad: g}); return `<svg viewBox="0 ${r.topo.toFixed(1)} ${r.larg.toFixed(1)} ${(200 - r.topo).toFixed(1)}" aria-hidden="true">${r.svg}</svg>`; };
  const tE = S(ds, d => o(d).e), tA = S(ds, d => o(d).a), tP = S(ds, d => o(d).p), sel = E.dia && E.dia <= M.dias ? E.dia : 0;
  const txt = sel ? textoDia(M, sel, o(sel)) : `Recebido ${R0(tE)}${tA ? ` · Em atraso ${R0(tA)}` : ''}${tP ? ` · No prazo ${R0(tP)}` : ''}`;
  const marca = d => d === hj ? 'hoje' : d === 1 || d % 5 === 0 && Math.abs(d - hj) > 2 && d <= M.dias ? d : '';
  return `<section class="in-sec" data-bloco="dias"><div class="in-cab"><h2>Dia a dia · ${M.rot}</h2><span class="t3" style="font-size:13.5px">${mx > 0 ? `Comissão bruta · ${valeR(vale)} por janela` : "Comissão bruta"}</span></div>`
    + `<div class="in-dias" ${mx > 0 ? "" : `data-sem-movimento="Sem recebimentos ou repasses confirmados em ${M.nome} de ${M.ano}"`} role="slider" tabindex="0" aria-label="Dia de ${M.nome}" aria-valuemin="1" aria-valuemax="${M.dias}" aria-valuenow="${sel || hj || 1}" aria-valuetext="${esc(txt)}">${ds.map(d => `<i data-dia="${d}" data-e="${o(d).e.toFixed(2)}" data-a="${o(d).a.toFixed(2)}" data-p="${o(d).p.toFixed(2)}" data-on="${sel === d ? 1 : 0}">${col(d)}</i>`).join('')}</div>`
    + `<div class="in-reg" aria-hidden="true">${ds.map(d => `<span${d === hj ? ' class="hoje"' : ''}>${marca(d)}</span>`).join('')}</div><p class="in-diz" aria-live="polite">${txt}${sel ? '' : ' Passe o dedo ou o mouse nos dias.'}</p></section>`;
}
// a lista por trás de cada número, com o "Abrir" que leva para a venda
function lista(M, D){
  const c = E.lista, porData = (a, b) => a.p.dataRecebimento.localeCompare(b.p.dataRecebimento); let tit = '', sub = '', xs = [], dt, tag = () => '', c1 = 'Comissão', c2 = 'Da Fortal', v1 = x => x.p.comissao, v2 = x => x.p.empresa, rot = 'Prazo', bt = '';
  const prazo = x => { const d = x.p.dataRecebimento; if(x.p.diaAConfirmar&&!x.p.pago) return '<span class="in-tag">dia a confirmar</span>'; if(d < B.hoje) return `<span class="in-tag al">${pl(dias(d, B.hoje), 'dia', 'dias')} de atraso</span>`; if(d === B.hoje) return '<span class="in-tag hj">prazo hoje</span>'; const m = B.t.motor; return `<span class="in-tag">${esc(x.p.programado ? 'cronograma' : m.regra && m.textoRegra ? m.textoRegra(m.regra(x.s.construtora)).toLowerCase() : '')}</span>`; };
  if(c === 'entrou'){ tit = `O que entrou em ${M.nome}`; sub = 'Do mais recente para o mais antigo. Da Fortal: já sem a parte do corretor.'; xs = D.entrou; dt = x => x.p.dataPago; rot = 'Entrou em'; }
  else if(c === 'emp'){ tit = `A receber · fechamento de ${M.nome}`; sub = 'O cliente já pagou. A data exibida é a previsão de repasse, que pode cair em outro mês.'; xs = D.certo; dt = x => x.p.dataRecebimento; tag = prazo; }
  else if(c === 'agenda'){ tit = `Previsões de ${M.nome}`; sub = 'Pela data prevista de repasse, mesmo quando a cobrança foi incluída em outro fechamento.'; xs = D.agenda.filter(x=>x.p.dataRecebimento>=B.hoje); dt = x=>x.p.dataRecebimento; tag = prazo; }
  else if(c === 'prog'){
    tit = `Repasses previstos em ${M.nome} de ${M.ano}`;
    sub = 'A data é uma previsão da construtora. A entrada paga não confirma as demais parcelas do cliente nem o recebimento da comissão.';
    xs = D.programados; dt = x => x.p.dataRecebimento; rot = 'Previsão';
    tag = x => dt(x) < B.hoje ? '<span class="in-tag">conferir previsão</span>' : '<span class="in-tag">programado</span>';
  }
  else if(c === 'atr'){ tit = 'Atrasado hoje pelas construtoras'; sub = 'O cliente já pagou, o prazo da construtora passou e a comissão não entrou.'; xs = B.atr.slice().sort(porData); dt = x => x.p.dataRecebimento; tag = prazo; bt = '<button type="button" class="in-liga" data-ir="atrasado">Ver em Recebimentos</button>'; }
  else if(c === 'cor'){ tit = `Quanto cada corretor recebe em ${M.nome}`; sub = D.porCor.map(([n, v]) => `${esc(n)} ${R0(v)}`).join(', ') + '.'; xs = D.certo.filter(x => !x.p.repassado && x.p.corretor > .005).sort((a, b) => String(a.s.corretor).localeCompare(String(b.s.corretor)) || porData(a, b)); dt = x => x.p.dataRecebimento; tag = prazo; c2 = 'Do corretor'; v2 = x => x.p.corretor; }
  else if(c === 'parc' || c === 'ent'){ const p = c === 'parc'; tit = p ? `Parcelas dos clientes em ${M.nome}` : `Entradas dos clientes em ${M.nome}`; sub = p ? 'Ainda sem pagamento confirmado. Quando o cliente pagar, a comissão passa para "Falta entrar".' : 'A comissão de cada venda só anda quando o cliente paga a entrada.'; xs = p ? D.parc : D.ent; dt = p ? x => x.p.dataCliente : x => x.s.dataEntrada; tag = x => dt(x) < B.hoje ? '<span class="in-tag al">vencida</span>' : ''; rot = 'Vence em'; c1 = p ? 'Parcela' : 'Entrada'; v1 = x => x.p.valorCliente; c2 = p ? 'Comissão' : 'Libera'; v2 = x => x.p.comissao; bt = `<button type="button" class="in-liga" data-ir="${p ? 'cliente' : 'aguardando'}">Ver em Recebimentos</button>`; }
  else return '';
  const corpo = CEL.matches
    ? `<ul class="in-blocos">${xs.map(x => `<li data-linha><div class="l1"><b>${esc(x.s.cliente || 'Sem nome')}</b><b>${R0(v2(x))}</b></div><div class="l2"><span>${quando(dt(x))}${tag(x) ? ', ' + tag(x).replace('class="in-tag', 'style="display:inline" class="in-tag') : ''}<br>${esc(obra(x.s))}, ${esc(x.s.corretor || 'sem corretor')}<br>${c1} ${R0(v1(x))}</span>${abrir(x)}</div></li>`).join('')}</ul>`
    : `<div class="in-rola"><table class="in-lista"><thead><tr><th scope="col">${rot}</th><th scope="col">Cliente</th><th scope="col">Venda</th><th scope="col">Corretor</th><th scope="col" class="r">${c1}</th><th scope="col" class="r">${c2}</th><th scope="col"><span class="in-sr">Abrir</span></th></tr></thead><tbody>${xs.map(x => `<tr data-linha><td>${quando(dt(x))}${tag(x)}</td><td class="cl">${esc(x.s.cliente || 'Sem nome')}</td><td class="t2">${esc(obra(x.s))}</td><td>${esc(x.s.corretor || '')}</td><td class="r">${R0(v1(x))}</td><td class="r">${R0(v2(x))}</td><td class="r">${abrir(x)}</td></tr>`).join('')}</tbody></table></div>`;
  return `<div data-lista="${c}" ${CEL.matches ? 'style="padding:14px 0 18px"' : 'class="in-larga"'}><div class="in-cab"><div><h2>${tit}</h2>${sub ? `<p class="t2" style="margin-top:4px;max-width:78ch">${sub}</p>` : ''}</div><span style="display:inline-flex;gap:18px">${bt}${CEL.matches ? '' : `<button type="button" class="in-liga" data-ver="${c}">Fechar</button>`}</span></div>${xs.length ? corpo : '<p class="in-vazio">Nada para mostrar.</p>'}</div>`;
}

/* ---------- construtoras ---------- */
function construtoras(){
  const m = B.t.motor, prazo = nome => m.regra && m.textoRegra ? m.textoRegra(m.regra(nome)) : '', G = new Map(), de = nome => { const k = nz(nome); if(!G.has(k)) G.set(k, {nome, v: 0, prog: 0, atr: null, cos: null}); return G.get(k); };
  B.faixa.forEach(f => { const g = de(f.nome); g.v = f.v; g.prog = f.prog; }); B.prazos.atrasando.forEach(a => { de(a.nome).atr = a; }); B.prazos.costume.forEach(c => { de(c.nome).cos = c; });
  const xs = [...G.values()].sort((a, b) => b.v - a.v || (b.cos ? b.cos.n : 0) - (a.cos ? a.cos.n : 0)), q = CEL.matches ? 5 : 8, mais = E.mais.cons, ys = mais ? xs : xs.slice(0, q), mx = Math.max(1, ...xs.map(x => x.v)), vale = [2000, 5000, 10000, 20000, 50000].find(v => mx / v <= (CEL.matches ? 26 : 30)) || 100000;
  if(!xs.length) return `<section class="in-sec in-larga" data-bloco="construtoras"><div class="in-cab"><h2>Construtoras · posição atual</h2></div><p class="in-vazio">Nada a receber das construtoras.</p></section>`;
  const dado = x => `data-cons="${esc(x.nome)}" data-falta="${x.v.toFixed(2)}" data-programado="${x.prog.toFixed(2)}" data-atr-n="${x.atr ? x.atr.n : 0}" data-atr-v="${x.atr ? x.atr.v.toFixed(2) : '0.00'}" data-atr-dias="${x.atr ? x.atr.dias : 0}"${x.cos ? ` data-metade="${x.cos.metade}" data-ate7="${x.cos.ate7}" data-n="${x.cos.n}"` : ''}`;
  const sit = x => {
    const t = x.atr ? `${pl(x.atr.n, 'atrasado', 'atrasados')}, ${R0(x.atr.v)}, até ${pl(x.atr.dias, 'dia', 'dias')}` : '';
    const atraso = !t ? '' : CEL.matches ? `<span class="al">${t}</span>` : `<button type="button" class="al" data-ir="atr:${esc(x.nome)}">${t}</button>`;
    const prog = x.prog ? `<span class="t2">${R0(x.prog)} previstos sem confirmação</span>` : '';
    return atraso || prog ? [atraso,prog].filter(Boolean).join('<br>') : x.v ? 'Sem atraso confirmado' : 'Nada a receber';
  };
  const jan = x => x.v ? P.tira([['atraso', x.atr ? x.atr.v : 0], ['apagada', x.v - (x.atr ? x.atr.v : 0)]], vale) : '';
  const costuma = x => x.cos ? `${pl(x.cos.metade, 'dia', 'dias')}` : '';
  const corpo = CEL.matches
    ? `<ul>${ys.map(x => `<li ${dado(x)}><button type="button" class="in-lin" data-ir="${x.atr ? 'atr' : 'cons'}:${esc(x.nome)}" style="align-items:flex-start"><span class="q"><b>${esc(bonito(x.nome))}</b><span>${sit(x)}</span><span>${x.cos ? `Costuma pagar em ${costuma(x)}, ${x.cos.ate7}% em até 7` : 'Sem pagamento recente'}. Prazo: ${esc(prazo(x.nome).toLowerCase())}</span></span><span class="vl"><span class="v">${R0(x.v)}</span></span></button></li>`).join('')}</ul>`
    : `<div class="in-rola"><table class="in-lista in-cons"><thead><tr><th scope="col">Construtora</th><th scope="col" colspan="2">Falta receber</th><th scope="col">Situação</th><th scope="col">Costuma pagar em</th><th scope="col">Em até 7 dias</th><th scope="col">Prazo</th></tr></thead><tbody>${ys.map(x => `<tr ${dado(x)}><td class="cl"><button type="button" data-ir="cons:${esc(x.nome)}" style="font-weight:600">${esc(bonito(x.nome))}</button></td><td>${jan(x)}</td><td class="r v">${R0(x.v)}</td><td class="st">${sit(x)}</td><td>${costuma(x) || '<span class="t3">sem dado</span>'}</td><td>${x.cos ? `${x.cos.ate7}%<span class="t3"> de ${x.cos.n.toLocaleString('pt-BR')}</span>` : ''}</td><td class="t2">${esc(prazo(x.nome))}</td></tr>`).join('')}</tbody></table></div>`;
  return `<section class="in-sec in-larga" data-bloco="construtoras"><div class="in-cab"><h2>Construtoras · posição atual</h2><span class="t3" style="font-size:14px">${pl(B.faixa.length, 'construtora', 'construtoras')}, ${R0(S(B.faixa, x => x.v))}${CEL.matches ? '' : `. Cada janela vale ${valeR(vale)}`}</span></div>${corpo}${xs.length > q ? `<p style="border-top:1px solid var(--fio)"><button type="button" class="in-liga" style="margin:4px 0 0" data-mais="cons" aria-expanded="${!!mais}">${mais ? 'Mostrar menos' : `Ver as outras ${xs.length - q}`}</button></p>` : ''}`
    + `<p class="in-nota" data-nota-costume>"Costuma pagar em" é o tempo em que metade dos pagamentos já caiu, contado do dia em que o cliente pagou até a baixa, desde ${dmy(B.prazos.inicio)}. Fica fora o que segue cronograma da construtora.</p></section>`;
}

/* ---------- ano ---------- */
function focoDoMes(){ const Y = anoDe(E.ano), i = torre(), m = Y.mes[i], v = vendDe(`${E.ano}-${String(i + 1).padStart(2, '0')}`); return {i, m, v, nome: cap(MESES[i]), vendas: pl(v.partes.valendo.n, 'venda valendo', 'vendas valendo'), dist: `${pl(v.n, 'venda', 'vendas')}, ${partesDe(v, 'todas valendo')}`, vale: 0}; }
function passosAno(){ const a = B.anos, i = a.indexOf(E.ano); return a.length < 2 ? `<b style="font-weight:500">${E.ano}</b>` : `<span class="in-ano">${seta(-1, 'data-passo-ano="1"', 'Ano anterior', i >= a.length - 1)}<b style="font-weight:500">${E.ano}</b>${seta(1, 'data-passo-ano="-1"', 'Ano seguinte', i <= 0)}</span>`; }
function descricaoRua(Y){ return `Comissão gerada em cada mês de ${E.ano}, um prédio por mês: ${Y.mes.map((m, i) => `${MES3[i]} ${R0(m.com)}`).join(', ')}`; }
const obs = (e, extra) => `Pelo extrato do Nubank, de ${dm(e.de)} a ${dm(e.ate)}.${extra || ''}`;
const semExtrato = () => { const c = C.caixa(); return c.M ? `Ainda não tem extrato de ${E.ano} lançado no Caixa. Quando tiver, a receita, os gastos e o lucro aparecem aqui.` : c.erro ? 'Não deu para ler o Caixa agora. O que vem das vendas está certo; a receita, os gastos e o lucro aparecem quando a leitura voltar.' : c.sem ? 'A receita, os gastos e o lucro aparecem para quem vê o Caixa.' : 'Lendo o extrato do Caixa…'; };
// as linhas do mês a mês: as das vendas e as do extrato
function linhasDoAno(){
  const Y = anoDe(E.ano), R = radarDe(E.ano), X = extDe(E.ano), nm = E.ano === +B.h.slice(0, 4) ? +B.h.slice(5, 7) : 12, L = [];
  L.push({k: 'com', rot: 'Comissão gerada', v: Y.mes.map(m => m.com), cl: 'f', g: 'vendas'}, {k: 'emp', rot: 'Dela, da Fortal', v: Y.mes.map(m => m.emp), g: 'vendas'}, {k: 'ent', rot: 'Comissão que entrou', v: R.map(r => r.v + r.pv), cl: 'f', g: 'vendas'}, {k: 'entEmp', rot: 'Dela, da Fortal', v: R.map(r => r.emp + r.pemp), g: 'vendas'});
  if(X) L.push({k: 'receita', rot: 'Receita bruta', v: X.receita, cl: 'f', g: 'extrato'}, {k: 'corr', rot: 'Corretores e parceiros', v: X.corr, g: 'extrato'}, {k: 'lb', rot: 'Lucro bruto', v: X.lb, cl: 'f', g: 'extrato'}, {k: 'gastos', rot: 'Gastos da empresa', v: X.gastos, g: 'extrato'}, {k: 'll', rot: 'Lucro líquido', v: X.ll, cl: 'z', g: 'extrato'}, {k: 'socios', rot: 'Retirada dos sócios', v: X.socios, g: 'extrato'}, {k: 'caixinha', rot: 'Guardado na caixinha', v: X.caixinha, g: 'extrato'});
  return {L, X, nm, semData: S(R, r => r.pv)};
}
const emMil = v => Math.abs(v) >= 9500 ? mil(v) : Math.abs(v) >= 50 ? dec(v / 1000) : '0';
function mesAMes(){
  const {L, X, nm, semData} = linhasDoAno(), notaSem = semData > .5 ? ` A comissão que entrou conta ${R0(semData)} recebidos sem a data da baixa, pelo mês em que estavam previstos.` : '';
  if(CEL.matches){
    const ext = E.tab === 'extrato' && X, q = k => L.find(l => l.k === k), cols = ext ? [['Receita<br>bruta', 'receita'], ['Lucro<br>bruto', 'lb'], ['Gastos', 'gastos'], ['Lucro<br>líquido', 'll']] : [['Gerada', 'com'], ['Da<br>Fortal', 'emp'], ['Entrou', 'ent'], ['Da<br>Fortal', 'entEmp']], n = ext ? X.n : nm;
    return `<section class="in-sec" data-bloco="mesames"><div class="in-cab"><h2>Mês a mês</h2><span class="t3" style="font-size:13px">em R$ mil</span></div><div class="in-tres" role="group" aria-label="De onde vêm os números"><button type="button" data-tab="extrato" aria-pressed="${!!ext}"${X ? '' : ' disabled'}>Pelo extrato</button><button type="button" data-tab="vendas" aria-pressed="${!ext}">Pelas vendas</button></div>`
      + `<table class="in-tab" data-tabela="${ext ? 'extrato' : 'vendas'}"><thead><tr><th scope="col" style="width:18%">Mês</th>${cols.map(c => `<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${Array.from({length: 12}, (_, i) => `<tr data-m="${i}"><td>${MES3[i]}${ext && X.parcial && i === n - 1 ? '*' : ''}</td>${cols.map(c => `<td data-l="${c[1]}">${i >= n && !q(c[1]).v[i] ? '—' : emMil(q(c[1]).v[i])}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${cols.map(c => `<td data-l="${c[1]}">${emMil(S(q(c[1]).v, x => x))}</td>`).join('')}</tr></tfoot></table>`
      + `<p class="in-nota">${ext ? obs(X) + (X.parcial ? ` * ${cap(MESES[n - 1])} até o dia ${X.dia}.` : '') : 'Gerada: pela data da venda. Entrou: pela data da baixa no Radar.' + notaSem}${X ? '' : ' ' + semExtrato()}</p></section>`;
  }
  const n = 12, w = (72 / n).toFixed(2), linha = l => `<tr class="${l.cl || ''}" data-l="${l.k}"><th scope="row">${l.rot}</th>${l.v.map((x, i) => { const fora = l.g === 'extrato' ? i >= X.n : i >= nm; return `<td data-v="${x.toFixed(2)}">${fora && Math.abs(x) < .5 ? '' : emMil(x)}</td>`; }).join('')}<td data-v="${S(l.v, x => x).toFixed(2)}">${emMil(S(l.v, x => x))}</td></tr>`;
  return `<section class="in-larga" data-bloco="mesames"><div class="in-cab"><h2>Mês a mês, do que vendeu ao que sobrou</h2><span class="t3" style="font-size:14px">em R$ mil</span></div><div class="in-rola"><table class="in-dre"><thead><tr><th scope="col" style="width:19%">${E.ano}</th>${MES3.map((m, i) => `<th scope="col" style="width:${w}%">${m}${X && X.parcial && i === X.n - 1 ? '*' : ''}</th>`).join('')}<th scope="col" style="width:9%">Ano</th></tr></thead><tbody>`
    + `<tr class="gr"><th scope="rowgroup" colspan="14">Pelas vendas do Radar</th></tr>${L.filter(l => l.g === 'vendas').map(linha).join('')}<tr class="gr"><th scope="rowgroup" colspan="14">${X ? 'Pelo extrato do Nubank' : semExtrato()}</th></tr>${L.filter(l => l.g === 'extrato').map(linha).join('')}</tbody></table></div>`
    + `<p class="in-nota">${X ? obs(X) + (X.parcial ? ` * ${cap(MESES[X.n - 1])} até o dia ${X.dia}.` : '') : ''} Comissão gerada: pela data da venda.${notaSem}</p></section>`;
}
function cemReais(lado){
  const X = extDe(E.ano); if(!X || !(X.tot.receita > 0)) return '';
  const ll = Math.max(0, Math.round(X.tot.ll / X.tot.receita * 100)), co = Math.min(100 - ll, Math.round(X.tot.corr / X.tot.receita * 100)), ga = 100 - ll - co, g = lado * .024, w = (lado - g * 13) / 10;
  const p = P.predio({x: 0, yb: lado, cols: 10, grupos: [['ouro', ll], ['gasto', ga], ['frio', co]], w, h: w, gx: g, gy: g, pad: g * 2});
  return `<section class="in-sec" data-bloco="cem" data-ll="${ll}" data-ga="${ga}" data-co="${co}"><div class="in-cab"><h2>De cada R$ 100 que entraram</h2></div><div class="in-cem"><svg width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" style="flex:none" role="img" aria-label="De cada 100 reais, ${ll} são lucro líquido, ${ga} são gastos e ${co} vão para corretores e parceiros">${p.svg}</svg>`
    + `<dl><div><dt><i class="in-jn f"></i>Corretores e parceiros</dt><dd class="in-rm">R$ ${co}</dd></div><div><dt><i class="in-jn g"></i>Gastos da empresa</dt><dd class="in-rm">R$ ${ga}</dd></div><div><dt><i class="in-jn o"></i>Lucro líquido</dt><dd class="in-rm ou">R$ ${ll}</dd></div></dl></div>`
    + `<ul style="margin-top:22px"><li class="in-lin" style="min-height:48px"><span class="q t2">Do lucro líquido, retirada dos sócios</span><span class="vl">${R0(X.tot.socios)}</span></li><li class="in-lin" style="min-height:48px"><span class="q t2">Do lucro líquido, guardado na caixinha</span><span class="vl">${R0(X.tot.caixinha)}</span></li></ul><p class="in-nota" style="margin-top:4px">${obs(X)}</p></section>`;
}
const GRUPOS = {'Time, alimentação e eventos': 'Time e eventos', 'Administrativo e tecnologia': 'Administrativo', 'Educação e consultoria': 'Consultoria', 'Equipe e prestadores': 'Equipe', 'Despesas diversas': 'Diversas'};
const valeDaLinha = (mx, cabe) => [1000, 2000, 5000, 10000, 20000, 30000, 50000, 100000, 200000].find(v => mx / v <= cabe) || 500000;
function rank(bloco, tit, xs, partes, leg, chave){
  if(!xs.length) return '';
  const q = 8, mais = chave && E.mais[chave], ys = chave && !mais ? xs.slice(0, q) : xs, vale = valeDaLinha(Math.max(...xs.map(x => x.v)), CEL.matches ? 13 : 30);
  return `<section class="in-sec in-rank" data-bloco="${bloco}"><div class="in-cab"><h2>${tit}</h2><span class="in-leg" style="font-size:13.5px">${leg || ''}<span class="t3">janela de ${valeR(vale)}</span></span></div><ul>${ys.map(x => `<li data-nome="${esc(x.nome)}" data-v="${x.v.toFixed(2)}"><b>${esc(x.rot || x.nome)}${x.sub ? `<small>${x.sub}</small>` : ''}</b><div>${P.tira(partes(x), vale)}</div><span>${R0(x.v)}</span></li>`).join('')}</ul>${chave && xs.length > q ? `<p style="border-top:1px solid var(--fio)"><button type="button" class="in-liga" style="margin:4px 0 0" data-mais="${chave}" aria-expanded="${!!mais}">${mais ? 'Mostrar menos' : `Ver os ${xs.length}`}</button></p>` : ''}</section>`;
}
function gastou(){ const X = extDe(E.ano); if(!X) return ''; const g = X.grupos.filter(x => x[1] > .5), a = g.slice(0, 7).map(x => ({nome: x[0], rot: GRUPOS[x[0]] || x[0], v: x[1]})), resto = S(g.slice(7), x => x[1]); if(resto > .5) a.push({nome: 'Outros', v: resto}); return rank('gastou', 'Onde a Fortal gastou', a, x => [['gasto', x.v]]); }
function vendeu(){ return rank('vendeu', 'Quem vendeu', anoDe(E.ano).cor.map(x => ({nome: x.nome, rot: x.nome, sub: pl(x.n, 'venda', 'vendas'), v: x.com, emp: x.emp})), x => [['ouro', x.emp], ['frio', x.v - x.emp]], '<span><i class="in-jn o"></i>Fortal</span><span><i class="in-jn f"></i>Corretor</span>', 'cor'); }
function veio(){ return rank('veio', 'De onde veio', anoDe(E.ano).proj.map(x => ({nome: x.nome, rot: bonito(x.nome), sub: pl(x.n, 'venda', 'vendas'), v: x.com, rec: x.rec})), x => [['ouro', x.rec], ['apagada', x.v - x.rec]], '<span><i class="in-jn o"></i>Entrou</span><span><i class="in-jn d"></i>Falta</span>', 'proj'); }
// para quem fica a comissão gerada: as vendas dos gestores inteiras, a parte da Fortal nas dos corretores e a dos corretores
function paraQuem(){
  const G = gerDe(E.ano); if(!G.n) return '';
  const corr = G.com - G.emp, nomes = Object.entries(G.ges.por).sort((a, b) => b[1] - a[1]).map(x => esc(x[0])), quem = !nomes.length ? 'gestores' : nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  const pcs = G.cor.pcs.slice().sort((a, b) => a - b).map(p => String(p).replace('.', ',') + '%'), fatia = !pcs.length ? '' : pcs.length === 1 ? `, o corretor fica com ${pcs[0]}` : `, o corretor fica com ${pcs[0]} a ${pcs[pcs.length - 1]}, conforme o cadastro`;
  const vale = valeDaLinha(Math.max(G.ges.com, G.cor.emp, corr), CEL.matches ? 34 : 60), nm = E.ano === +B.h.slice(0, 4) ? Math.max(1, +B.h.slice(5, 7)) : 12;
  const l = (k, cor, rot, sub, v, n) => `<li style="display:block;padding:12px 0" data-grupo="${k}" data-v="${v.toFixed(2)}" data-n="${n}"><div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:8px;overflow:visible"><b style="font-weight:600">${rot}<small style="display:block;font-weight:400;font-size:13.5px;color:var(--tx3)">${sub}</small></b><span style="font-weight:600;white-space:nowrap">${R0(v)}</span></div>${P.tira([[cor, v]], vale)}</li>`;
  return `<section class="in-sec in-rank" data-bloco="paraquem" data-bruta="${G.com.toFixed(2)}" data-liquida="${G.emp.toFixed(2)}" data-n="${G.n}"><div class="in-cab"><h2>Para quem fica a comissão</h2><span class="t3" style="font-size:13.5px">janela de ${valeR(vale)}</span></div><ul>`
    + (G.ges.n ? l('gestores', 'ouro', `Vendas de ${quem}`, `${pl(G.ges.n, 'venda', 'vendas')}, a comissão inteira fica na Fortal`, G.ges.com, G.ges.n) : '') + (G.cor.n ? l('fortal', 'ouro', 'Parte da Fortal nas vendas dos corretores', `${pl(G.cor.n, 'venda', 'vendas')} que geraram ${R0(G.cor.com)}${fatia}`, G.cor.emp, G.cor.n) + l('corretores', 'frio', 'Vai para os corretores', `${pc(corr, G.com)} da comissão bruta`, corr, G.cor.n) : '')
    + `</ul><p class="in-nota" style="margin-top:4px">Média por mês: ${R0(G.com / nm)} de comissão bruta e ${R0(G.emp / nm)} da Fortal. Por venda: ${R0(G.com / G.n)} e ${R0(G.emp / G.n)}.</p></section>`;
}
function aVista(){
  const V = cache(B.vista, E.ano, () => C.vista(B.t, E.ano+'-12-31')), sel = V.find(x => x.k === E.vm) || [...V].reverse().find(x => x.n) || V[V.length - 1], p = x => x.n ? Math.round(x.vista / x.n * 100) : 0, nome = `${cap(MESES[+sel.k.slice(5, 7) - 1])} de ${sel.k.slice(0, 4)}`;
  const col = x => { const q = x.n ? Math.round(x.vista / x.n * 10) : 0, r = P.predio({x: 0, yb: 100, cols: 2, grupos: x.n ? [['ouro', q], ['apagada', 10 - q]] : [], w: 9, h: 8, gx: 2.6, gy: 2.6, pad: 2.6, extra: x.n ? 0 : 4}); return `<svg viewBox="0 ${r.topo.toFixed(1)} ${r.larg.toFixed(1)} ${(100 - r.topo).toFixed(1)}" aria-hidden="true">${r.svg}</svg>`; };
  return `<section class="in-sec" data-bloco="vista"><div class="in-cab"><h2>Comissão à vista ou parcelada</h2><span class="in-leg" style="font-size:13.5px"><span><i class="in-jn o"></i>À vista${CEL.matches ? ', em %' : ''}</span><span><i class="in-jn d"></i>Parcelada</span></span></div><div class="in-vista">${V.map(x => `<button type="button" data-vista-mes="${x.k}" data-n="${x.n}" data-vista="${x.vista}" aria-pressed="${x === sel}" aria-label="${esc(`${cap(MESES[+x.k.slice(5, 7) - 1])} de ${x.k.slice(0, 4)}: ${x.vista} de ${x.n} vendas com a comissão à vista`)}"><b>${x.n ? p(x) + (CEL.matches ? '' : '%') : '0'}</b>${col(x)}${CEL.matches ? MES3[+x.k.slice(5, 7) - 1][0] : MES3[+x.k.slice(5, 7) - 1]}</button>`).join('')}</div>`
    + `<p class="in-diz" aria-live="polite" style="margin-top:12px">${sel.n ? `${nome}: ${sel.vista} de ${pl(sel.n, 'venda', 'vendas')} com a comissão num pagamento só (${p(sel)}%), ${sel.v ? Math.round(sel.vVista / sel.v * 100) : 0}% da comissão do mês. Parceladas: ${sel.n - sel.vista}.` : `${nome}: nenhuma venda.`}</p></section>`;
}

/* ---------- indicadores, placa e painéis detalhados ---------- */
function serie(vs, rot){ const mx = Math.max(1, ...vs), n = vs.length, L = 350, g = 5, w = (L - g * 11) / 12; return `<svg viewBox="0 0 ${L} 55" class="in-serie" role="img" aria-label="${esc(rot)}, mês a mês: ${vs.map((v, i) => `${MES3[i]} ${R0(v)}`).join(', ')}">${vs.map((v, i) => { const h = Math.max(2, Math.max(0, v) / mx * 38); return `<rect x="${(i * (w + g)).toFixed(1)}" y="${(38 - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--${i === n - 1 ? 'destaque' : 'massa'})"/><text x="${(i * (w + g) + w / 2).toFixed(1)}" y="52" text-anchor="middle" font-size="12" fill="var(--tx3)">${MES3[i][0]}</text>`; }).join('')}</svg>`; }
const umIndicador = i => `<li class="in-ind" data-indicador="${esc(i.n)}"><div class="l1"><span>${i.n}</span><b class="v">${i.v.replace('−', '-')}</b></div><p>${esc(i.c)}</p>${i.x ? `<p>${esc(i.x)}</p>` : ''}${i.serie ? serie(i.serie, i.n) : i.pct != null ? P.dez(i.pct, i.cor) : ''}</li>`;
function osIndicadores(){
  const g = C.indicadores(anoDe(E.ano), extDe(E.ano), B.aberto, B.hoje, {ano: vendDe(String(E.ano)), mes: MESES.map((_, i) => vendDe(`${E.ano}-${String(i + 1).padStart(2, '0')}`).vgv)}), um = x => `<section><h3>${x[0]}</h3><ul>${x[1].map(umIndicador).join('')}</ul></section>`;
  if(CEL.matches) return `<div class="in-grade" style="padding:30px 20px 0">${g.map(um).join('')}</div>`;
  const col = [[], [], []], ordem = {Vendas: 0, 'Comissão': 0, Recebimento: 1, Equipe: 1, Resultado: 2, Caixa: 2}; g.forEach(x => col[ordem[x[0]] ?? 0].push(x));
  return `<div class="in-grade">${col.filter(c => c.length).map(c => `<div>${c.map(um).join('')}</div>`).join('')}</div>`;
}
const notaInd = () => { const X = extDe(E.ano); return `Embaixo de cada número está a conta. ${X ? `O que vem do extrato vai até ${dm(X.ate)}.` : semExtrato()}`; };
function placa(){
  const Y = anoDe(E.ano), T = Y.tot, X = extDe(E.ano), cheio = E.ano < +B.h.slice(0, 4) || B.hoje === E.ano+'-12-31', d = (k, a, b) => `<div data-p="${k}"><dt>${a}</dt><dd>${b}</dd></div>`;
  return `<section class="in-placa" data-bloco="placa"><div><h2 style="font-size:${CEL.matches ? 30 : 36}px;letter-spacing:.02em">${E.ano}${E.ano>+B.h.slice(0,4)?' · lançamentos futuros':cheio?' inteiro':' até agora'}</h2><p class="in-rm gr" data-p="ll">${rm(X ? X.tot.ll : T.emp)}</p><p class="t2">${X ? `de lucro líquido até ${dm(X.ate)}` : 'de comissão líquida gerada'}</p><dl>`
    + d('vgv', 'VGV vendido', R0(vendDe(String(E.ano)).vgv)) + d('n', 'Vendas', vendDe(String(E.ano)).n.toLocaleString('pt-BR')) + d('vale', 'VGV valendo', R0(vendDe(String(E.ano)).partes.valendo.vgv)) + d('com', 'Comissão bruta gerada', R0(T.com)) + d('emp', 'Comissão líquida, da Fortal', R0(T.emp))
    + (X ? d('receita', 'Receita que entrou na conta', R0(X.tot.receita)) + d('lb', 'Lucro bruto', R0(X.tot.lb)) + d('gastos', 'Gastos', R0(X.tot.gastos)) + d('socios', 'Retirada dos sócios', R0(X.tot.socios)) + d('caixinha', 'Guardado na caixinha', R0(X.tot.caixinha)) : '') + d('aberto', 'A receber em todos os anos', R0(B.aberto.v)) + '</dl></div></section>';
}
const DETALHES = [['lucro', 'Lucro por projeto', '#raLucro'], ['operacao', 'Margem da operação', '#raOperacao'], ['previsao', 'Previsão de caixa', '#dtPrevisao'], ['evolucao', 'Evolução das comissões', '#dtEvolucao'], ['ranking', 'Ranking de corretores', '#dtRanking'], ['proximos', 'Próximos recebimentos', '#dtProximos']];
function detalhes(){
  const tem = DETALHES.filter(d => document.querySelector(d[2]));
  if(E.dt && !tem.some(d => d[0] === E.dt)) E.dt = '';
  const per = E.dt && ['lucro', 'operacao', 'ranking'].includes(E.dt) ? '<div class="in-per" data-periodo></div>' : '';
  return `<section class="in-sec in-fim" data-bloco="detalhes"><div class="in-cab"><h2>Painéis detalhados</h2></div><div class="in-dts">${tem.map(d => `<button type="button" data-dt="${d[0]}" aria-expanded="${E.dt === d[0]}">${d[1]}</button>`).join('')}</div>${per}</section>`;
}
// mostra só o painel escolhido, com o mês e o ano dele à mão
function abrirDetalhe(){
  document.querySelectorAll('#sec-overview > .in-aberto').forEach(x => x.classList.remove('in-aberto'));
  const d = DETALHES.find(x => x[0] === E.dt), el = d && document.querySelector(d[2]); if(!el) return;
  el.classList.add('in-aberto');
  const casa = document.querySelector('#raResumo [data-periodo]'); if(!casa) return;
  const sm = $('selMonth'), sy = $('selYear');
  if(!casa.firstChild){
    casa.innerHTML = `<div class="period" style="width:max-content;margin:16px 0 18px"><select aria-label="Mês do painel">${sm.innerHTML}</select><select aria-label="Ano do painel">${sy.innerHTML}</select></div>`;
    casa.querySelectorAll('select').forEach((de, i) => de.addEventListener('change', () => {
      const para = i ? sy : sm; para.value = de.value;
      // O painel antigo também permite "Ano inteiro", um filtro local a esse painel.
      if(+sm.value && B.t.definirPeriodo){
        const k = sy.value+'-'+sm.value.padStart(2,'0');
        B.t.definirPeriodo(k); escolher(k,true);
      } else para.dispatchEvent(new Event('change', {bubbles:true}));
    }));
  }
  casa.querySelectorAll('select').forEach((de, i) => { const v = (i ? sy : sm).value; if(de.value !== v) de.value = v; });
}

/* ---------- celular ---------- */
function topoCel(){
  const n = B.t.avisos ? B.t.avisos() : 0, seg = [['mes', 'Mês'], ['ano', 'Ano'], ['ind', 'Indicadores']];
  return `<div class="in-topo"><span class="in-simb"><img src="logo.png" alt="Fortal"></span><nav class="in-seg" aria-label="O que ver no início">${seg.map(([k, r]) => `<button type="button" data-parte="${k}"${E.parte === k ? ' aria-current="page"' : ''}>${r}</button>`).join('')}</nav><button type="button" class="in-sino" data-ir="alerts" aria-label="${pl(n, 'aviso', 'avisos')}">${P.icone('avisos', 22)}${n ? `<b>${n}</b>` : ''}</button></div>`;
}
function celular(){
  if(E.parte === 'mes'){
    const M = mesDe(E.k), D = doMes(M), F = falas(M, D), alto = 526, o = obraDoMes(D, {alto, teto: 262}), futuro = !M.atual && !M.passou, grande = rm(futuro ? D.emp : D.entrouEmp);
    // atrás, os onze meses anteriores, pequenos, na linha do horizonte
    const antes = Array.from({length: 11}, (_, i) => { const k = C.somaMes(M.k, i - 11); return anoDe(+k.slice(0, 4)).mes[+k.slice(5, 7) - 1]; }), vale = valeDaRua(antes, 120), passo = (o.x - 22) / 11, w = passo * .15, g = passo * .055;
    const fundo = antes.map((m, i) => m.com > 0 ? P.predio({x: 14 + i * passo, yb: alto, cols: 4, grupos: partesDoMes(m, vale).map(q => q[0] === 'atraso' ? ['apagada', q[1]] : q), w, h: w, gx: g, gy: g, pad: g * 1.2, corpo: 'predio2'}).svg : '').join('');
    const grua = M.passou ? '' : P.guindaste(o.x + o.larg - 26, o.topo, 58, 118, 17, {passo: 8.5, carga: [88, 30, 13], esp: 1.2});
    return `<section class="in-ceu" style="height:calc(${alto}px + env(safe-area-inset-top,0px))">${topoCel()}<svg viewBox="0 0 390 ${alto}" height="${alto}" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Prédio de ${M.nome} com ${pl(o.total, 'janela', 'janelas')}: ${o.nE} acesas, ${o.nA} atrasadas e ${o.nP} no prazo"><g opacity=".62">${fundo}</g>${grua}${o.svg}</svg>`
      + `<div class="in-heroi" style="top:calc(62px + env(safe-area-inset-top,0px))"><div class="cima"><p class="in-rot" data-mes-da-conta="${M.k}">${F.titulo}</p></div>${passosMes()}<p class="in-rm in-grande${grande.length > 12 ? ' longo' : ''}" ${futuro ? 'data-certo' : 'data-card="entrou"'}><span class="v">${grande}</span></p>${!futuro && D.entrou.length ? ver('entrou', E.lista === 'entrou' ? 'Fechar a lista' : `Ver ${D.entrou.length === 1 ? 'o pagamento' : `os ${D.entrou.length} pagamentos`}`) : ''}</div>`
      + `<div class="in-heroi in-figs in-fig" style="top:calc(242px + env(safe-area-inset-top,0px))">${figuras(M, D, F, false, futuro)}</div></section><p class="in-nota fora">${legendaObra(o, M)}</p>`
      + (['entrou', 'emp', 'atr', 'agenda'].includes(E.lista) ? `<section class="in-sec">${lista(M, D)}</section>` : '') + cobrarHoje(3) + chega(M, D) + porDentro(M, D) + diaADia(M, D) + construtoras();
  }
  if(E.parte === 'ano'){
    const Y = anoDe(E.ano), alto = 430, f = focoDoMes(), m = f.m, grande = rm(Y.tot.com), {r, vale, svg: grua} = rua(Y, 20, 370, alto, 4, 120, {razao: 1.5}, {alt: 24, braco: 62, contra: 7, op: {passo: 5, carga: [44, 12, 6], esp: .9}, teto: i => i > 10 ? 178 : 208});
    return `<section class="in-ceu" style="height:calc(${alto}px + env(safe-area-inset-top,0px))">${topoCel()}${r.cx.map((c, i) => `<button type="button" class="in-torre" data-torre="${i}" aria-pressed="${f.i === i}" aria-label="${cap(MESES[i])}: ${R0(Y.mes[i].com)}" style="left:${(c.x / 3.9).toFixed(3)}%;width:${(c.passo / 3.9).toFixed(3)}%"></button>`).join('')}<svg viewBox="0 0 390 ${alto}" height="${alto}" preserveAspectRatio="none" style="pointer-events:none" role="img" aria-label="${esc(descricaoRua(Y))}">${grua}${r.svg}</svg>`
      + `<div class="in-heroi" style="top:calc(62px + env(safe-area-inset-top,0px));pointer-events:none"><div class="cima" style="pointer-events:auto"><p class="in-rot">Comissão gerada em${B.anos.length < 2 ? ' ' + E.ano : ''}</p>${B.anos.length < 2 ? '' : passosAno()}</div><p class="in-rm in-grande${grande.length > 12 ? ' longo' : ''}" data-ano-com>${grande}</p><p style="font-size:17px;margin-top:6px"><b class="ou" style="font-weight:600" data-ano-emp>${R0(Y.tot.emp)}</b> <span class="t2">ficam na Fortal</span></p></div></section>`
      + `<div class="in-eixo" aria-hidden="true">${MES3.map(x => `<span>${x[0]}</span>`).join('')}</div><div style="padding:12px 20px 0">${legenda()}</div><p class="in-nota fora" style="padding-top:8px">${Y.tot.n ? `Cada janela vale ${valeR(vale)}.` : `Sem vendas ativas registradas em ${E.ano}.`} Toque no mês para ver os valores.</p>`
      + `<section class="in-sec" data-foco-mes="${f.i}"><div class="in-cab" style="align-items:center"><h2>${f.nome}</h2><span class="in-setas">${seta(-1, 'data-passo-torre="-1"', 'Mês anterior')}${seta(1, 'data-passo-torre="1"', 'Próximo mês')}</span></div><dl class="in-placar"><div><dt>Comissão bruta</dt><dd data-f="com">${rm(m.com)}<small>${f.vendas}</small></dd></div><div><dt>Fica na Fortal</dt><dd class="ou" data-f="emp">${rm(m.emp)}<small>${pc(m.emp, m.com, 0)} da bruta</small></dd></div><div><dt>Já entrou dela</dt><dd data-f="rec">${rm(m.rec)}<small>${pc(m.rec, m.com, 0)} do mês</small></dd></div><div><dt>VGV vendido</dt><dd data-f="vgv">${mi(f.v.vgv)}<small>${f.dist}</small></dd></div></dl></section>`
      + cemReais(148) + mesAMes() + paraQuem() + aVista() + gastou() + vendeu() + veio() + placa() + detalhes();
  }
  return `<section class="in-ceu">${topoCel()}<div style="padding:18px 20px 20px"><p class="in-rm" style="font-size:38px">A Fortal em números</p><p class="t2" style="margin-top:6px">${notaInd()}</p>${B.anos.length > 1 ? `<p style="margin-top:6px">${passosAno()}</p>` : ''}</div></section>${osIndicadores()}${detalhes()}`;
}

/* ---------- computador ---------- */
function computador(){
  const Y = anoDe(E.ano), M = mesDe(E.k), D = doMes(M), F = falas(M, D), f = focoDoMes(), m = f.m, L = 1144, alto = 356;
  const {r, vale, svg: grua} = rua(Y, 0, L, alto, 5, 95, {folga: .25, razao: 1.12}, {alt: 84, braco: 138, contra: 20, op: {passo: 11, carga: [33, 22, 15], esp: 1.5}, teto: i => i > 9 ? 0 : 64});
  const x = pd(B.hoje), extenso = `${SEMANA[x.getDay()]}, ${x.getDate()} de ${MESES[x.getMonth()]} de ${x.getFullYear()}`, adm = nivel() === 'admin', nCrm = crmVisto = numeroCrm(), nAv = B.t.avisos ? B.t.avisos() : 0;
  const c = r.cx[f.i];
  const cidade = `<svg viewBox="0 0 ${L} ${alto}" class="in-cidade" role="img" aria-label="${esc(descricaoRua(Y))}"><defs><linearGradient id="inFacho" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--facho)" stop-opacity=".24"/><stop offset="1" stop-color="var(--facho)" stop-opacity="0"/></linearGradient></defs><rect x="${c.x.toFixed(1)}" y="60" width="${c.passo.toFixed(1)}" height="${alto - 60}" fill="url(#inFacho)"/>${grua}${r.svg}${r.cx.map((q, i) => `<rect data-torre="${i}" x="${q.x.toFixed(1)}" y="60" width="${q.passo.toFixed(1)}" height="${alto - 60}" fill="transparent"/>`).join('')}</svg>`;
  const o = obraDoMes(D, {alto: 330, x: 0, teto: 252}), g2 = M.passou ? '' : P.guindaste(o.larg - 26, o.topo, 52, 62, 17, {passo: 8.5, esp: 1.2});
  return `<h1 class="in-sr">Início</h1><section class="in-alto"><div class="in-barra"><p>${extenso}</p>${adm ? `<button type="button" class="in-bt" data-ir="crm">Vendas do CRM${nCrm ? ` <b>${nCrm}</b>` : ''}</button>` : ''}<button type="button" class="in-bt" data-ir="alerts">Avisos${nAv ? ` <b>${nAv}</b>` : ''}</button>${adm ? '<button type="button" class="in-bt cheia" data-nova>Nova venda</button>' : ''}</div>`
    + `<div class="in-letreiro"><div><div class="in-rot">Comissão gerada em ${passosAno()}</div><p class="in-rm in-grande" data-ano-com>${rm(Y.tot.com)}</p><p class="li"><b class="ou" style="font-weight:600" data-ano-emp>${R0(Y.tot.emp)}</b> <span class="t2">ficam na Fortal</span></p></div>`
    + `<div class="in-foco" data-foco-mes="${f.i}"><h2>${f.nome}</h2><dl><dt>Comissão bruta</dt><dd data-f="com">${R0(m.com)}</dd><dt>Fica na Fortal</dt><dd class="ou" data-f="emp">${R0(m.emp)}</dd><dt>Já entrou dela</dt><dd data-f="rec">${R0(m.rec)}, ${pc(m.rec, m.com, 0)}</dd><dt>VGV vendido</dt><dd data-f="vgv">${R0(f.v.vgv)}, ${pl(f.v.n, 'venda', 'vendas')}</dd>${f.v.n !== f.v.partes.valendo.n ? [['valendo', 'Valendo'], ['caiu', 'Caíram'], ['falta', 'Falta lançar']].filter(x => f.v.partes[x[0]].n).map(x => `<dt>${x[1]}</dt><dd data-f="${x[0]}">${R0(f.v.partes[x[0]].vgv)}, ${f.v.partes[x[0]].n}</dd>`).join('') : ''}</dl></div></div><div class="in-chao">${cidade}</div></section>`
    + `<div class="in-rua"><div class="in-eixo12">${Y.mes.map((q, i) => `<button type="button" data-torre="${i}" aria-pressed="${f.i === i}">${MES3[i]}<b>${q.com > 0 ? `${mil(q.com)}<i> mil</i>` : '0'}</b></button>`).join('')}</div><div style="padding-top:16px">${legenda(`<span class="t3">${Y.tot.n ? `Cada janela vale ${valeR(vale)}.` : `Sem vendas ativas registradas em ${E.ano}.`} Clique no mês para ver os valores.<span class="in-mil"> Embaixo, em R$ mil.</span></span>`)}</div></div>`
    + `<div class="in-duas"><section class="in-sec" data-bloco="conta"><div class="in-cab" style="align-items:center"><h2 data-mes-da-conta="${M.k}">${F.cab}</h2>${passosMes()}</div><div class="in-obra"><svg width="${Math.round(o.larg)}" height="330" viewBox="0 0 ${Math.round(o.larg)} 330" style="overflow:visible;flex:0 0 auto" role="img" aria-label="Prédio de ${M.nome}: ${o.nE} janelas acesas, ${o.nA} atrasadas e ${o.nP} no prazo">${g2}${o.svg}<path d="M-4 329.5H${Math.round(o.larg) + 4}" stroke="var(--fio)"/></svg><div class="in-fig">${figuras(M, D, F, true)}</div></div><p class="in-nota">${legendaObra(o, M)}</p></section>${cobrarHoje(5)}</div>`
    + (['entrou', 'emp', 'atr', 'agenda'].includes(E.lista) ? lista(M, D) : '')
    + `<div class="in-duas">${porDentro(M, D)}${diaADia(M, D)}</div>` + (['cor', 'prog', 'parc', 'ent'].includes(E.lista) ? lista(M, D) : '')
    + construtoras() + mesAMes() + `<div class="in-duas">${cemReais(190)}${gastou()}</div><div class="in-duas">${vendeu()}${veio()}</div><div class="in-duas">${paraQuem()}${aVista()}</div>`
    + `<section class="in-larga" id="inIndicadores" data-bloco="indicadores"><div class="in-cab"><h2>Indicadores · ${E.ano}</h2>${window.FortalExecutivo?.mostrarIndicadores ? '<button type="button" data-ir="indicadores" class="in-bt cheia">Ver indicadores</button>' : ''}</div>${window.FortalExecutivo?.mostrarIndicadores ? '' : osIndicadores()}</section>` + placa() + detalhes();
}

/* ---------- desenhar e mexer ---------- */
// vendas do mês que estão na fila do CRM e ainda não entraram no Radar (só o dono vê a fila)
// o número do botão do CRM chega depois do desenho; a tela só se refaz quando ele muda de verdade
let obsCrm = null, crmVisto = 0;
function numeroCrm(){ const b = nivel() === 'admin' ? $('raCrmN') : null; return b && !b.hidden ? parseInt(b.textContent, 10) || 0 : 0; }
function vigiarCrm(){ if(obsCrm) return; const b = $('raCrmN'); if(!b) return; obsCrm = new MutationObserver(() => { if(aberta() && numeroCrm() !== crmVisto) pintar(); }); obsCrm.observe(b, {attributes: true, childList: true, characterData: true, subtree: true}); }
const aberta = () => { const s = $('sec-overview'); return !!(s && s.classList.contains('active') && $('raResumo')); };
const FOCOS = ['data-in-mes','data-in-ano','data-parte', 'data-cobrar', 'data-copiar', 'data-ver', 'data-torre', 'data-passo-mes', 'data-passo-ano', 'data-passo-torre', 'data-vista-mes', 'data-mais', 'data-tab', 'data-dt', 'data-ir'];
function pintar(){
  const el = $('raResumo'); if(!el || !B) return;
  const cel = CEL.matches, html = cel ? `<h1 class="in-sr">Início</h1>${celular()}` : computador();
  document.body.classList.toggle('ini-ind', !cel || E.parte !== 'mes');
  if(html !== ultimoHtml || el.className.split(' ')[0] !== (cel ? 'cel' : 'pc')){
    const a = document.activeElement; let foco = '';
    if(a && el.contains(a)){ const at = FOCOS.find(k => a.hasAttribute(k)); foco = at ? `[${at}="${CSS_escape(a.getAttribute(at))}"]` : a.classList.contains('in-dias') ? '.in-dias' : ''; }
    ultimoHtml = html; el.className = `${cel ? 'cel' : 'pc'}${primeira ? ' acende' : ''}`; el.innerHTML = html;
    if(foco){ const f = el.querySelector(foco); if(f) f.focus({preventScroll: true}); }
  }
  abrirDetalhe(); vigiarCrm();
  if(primeira){ primeira = false; setTimeout(() => el.classList.remove('acende'), 1400); }
}
const CSS_escape = s => String(s).replace(/["\\]/g, '\\$&');
function desenhar(){
  const t = telas(), sec = $('sec-overview'); if(!t || !t.motor || !sec) return;
  let el = $('raResumo');
  if(nivel() !== 'admin' && nivel() !== 'time'){ if(el) el.remove(); sair(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'raResumo'; sec.insertBefore(el, sec.firstChild); ligar(el); ultimoHtml = ''; }
  document.body.classList.add('ini-ativo');
  juntar(t); C.lerCaixa(() => { if(B){ B.ext = {}; B.porAno = {}; B.anos = C.anos(B.t,B.L); if(aberta()) pintar(); } window.dispatchEvent(new Event('radar-resultado')); }); pintar();
}
function sair(){ document.body.classList.remove('ini-ativo', 'ini-ind'); }

function marcarDia(el, d){
  const M = mesDe(E.k); d = Math.max(1, Math.min(M.dias, d)); if(E.dia === d) return; E.dia = d;
  const cx = el.querySelector('.in-dias'), txt = textoDia(M, d, doMes(M).dd[String(d).padStart(2, '0')]);
  cx.querySelectorAll('[data-dia]').forEach(i => { i.dataset.on = +i.dataset.dia === d ? 1 : 0; }); cx.setAttribute('aria-valuenow', d); cx.setAttribute('aria-valuetext', txt);
  el.querySelector('[data-bloco="dias"] .in-diz').textContent = txt; ultimoHtml = '';
}
function ligar(el){
  el.addEventListener('change', e => {
    const s = e.target;
    if(s.matches('[data-in-mes]')) escolher(E.ano+'-'+String(s.value).padStart(2,'0'), true);
    else if(s.matches('[data-in-ano]')) escolher(s.value+E.k.slice(4), true);
  });
  el.addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if((b = q('[data-parte]')) && b.closest('.in-seg')){ if(b.dataset.parte === 'ind' && window.FortalExecutivo?.mostrarIndicadores) return window.FortalExecutivo.mostrarIndicadores(); E.parte = b.dataset.parte; E.lista = ''; E.dt = ''; pintar(); window.scrollTo({top: 0}); return; }
    if((b = q('[data-passo-mes]'))){ escolher(C.somaMes(E.k, +b.dataset.passoMes), true); return; }
    if((b = q('[data-passo-ano]'))){ const i = B.anos.indexOf(E.ano) + +b.dataset.passoAno; if(B.anos[i]) escolher(B.anos[i]+E.k.slice(4), true); return; }
    if((b = q('[data-passo-torre]'))){ escolher(E.ano+'-'+String((torre() + +b.dataset.passoTorre + 12) % 12 + 1).padStart(2,'0'), true); return; }
    if((b = q('[data-torre]'))){ escolher(E.ano+'-'+String(+b.dataset.torre+1).padStart(2,'0'), true); return; }
    if((b = q('[data-cobrar]'))){ E.cob = E.cob === b.dataset.cobrar ? '' : b.dataset.cobrar; copiou = ''; pintar(); return; }
    if((b = q('[data-copiar]'))){ const k = b.dataset.copiar, p = b.closest('.in-msg').querySelector('p').textContent; if(B.t.copiar) B.t.copiar(p); copiou = k; pintar(); setTimeout(() => { if(copiou === k){ copiou = ''; if(aberta()) pintar(); } }, 2500); return; }
    if((b = q('[data-vista-mes]'))){ escolher(b.dataset.vistaMes, true); return; }
    if((b = q('[data-mais]'))){ E.mais[b.dataset.mais] = !E.mais[b.dataset.mais]; pintar(); return; }
    if((b = q('[data-tab]'))){ E.tab = b.dataset.tab; pintar(); return; }
    if((b = q('[data-dt]'))){ E.dt = E.dt === b.dataset.dt ? '' : b.dataset.dt; if(E.dt) B.t.definirPeriodo?.(E.k); pintar(); if(E.dt) B.t.atualizarDetalhes?.(); const d = DETALHES.find(x => x[0] === E.dt), alvo = d && document.querySelector(d[2]); if(alvo) window.scrollTo({top: el.querySelector('[data-bloco="detalhes"]').getBoundingClientRect().top + scrollY - 12, behavior: 'smooth'}); return; }
    if((b = q('[data-ver]'))){ const c = b.dataset.ver; E.lista = E.lista === c ? '' : c; pintar(); const l = el.querySelector('[data-lista]'); if(l && E.lista){ const r = l.getBoundingClientRect(); if(r.top > innerHeight * .75 || r.top < 0) window.scrollTo({top: r.top + scrollY - 90, behavior: 'smooth'}); } return; }
    if(q('[data-nova]')){ if(B.t.abrirVenda) B.t.abrirVenda(null, {}); return; }
    if((b = q('[data-ir]'))) ir(b.dataset.ir);
  });
  const noDia = e => { const cx = e.target.closest && e.target.closest('.in-dias'); if(!cx) return; const r = cx.getBoundingClientRect(), n = cx.children.length; marcarDia(el, Math.floor((e.clientX - r.left) / r.width * n) + 1); };
  el.addEventListener('pointerdown', noDia); el.addEventListener('pointermove', noDia);
  el.addEventListener('keydown', e => { if(!e.target.classList || !e.target.classList.contains('in-dias')) return; const M = mesDe(E.k), d = E.dia || (M.atual ? +B.hoje.slice(8, 10) : 1), p = {ArrowRight: d + 1, ArrowUp: d + 1, ArrowLeft: d - 1, ArrowDown: d - 1, Home: 1, End: M.dias}[e.key]; if(p != null){ e.preventDefault(); marcarDia(el, p); } });
}
CEL.addEventListener('change', () => { if(aberta()) pintar(); });
window.addEventListener('radar-crm', () => {
  if(!B)return;
  B.porAno={};
  if(aberta())pintar();
});

/* ---------- atalhos para as outras telas ---------- */
function ir(k){
  const t = telas(), tela = v => { if(t && t.ir) t.ir(v); }, cr = window.RadarCronograma;
  if(k === 'indicadores') return window.FortalExecutivo?.mostrarIndicadores?.();
  if(k === 'crm'){ if(window.RadarApp && window.RadarApp.abrirCrm) window.RadarApp.abrirCrm(); return; }
  if(k === 'cobrancas' && window.RadarReceber) return RadarReceber.abrir('falta');
  if(k === 'alerts' || k === 'cobrancas') return tela(k);
  if(k === 'vendas') return tela('sales');
  if(k.startsWith('cons:') || k.startsWith('atr:')){ const nome = k.slice(k.indexOf(':') + 1); return cr && cr.abrir ? cr.abrir(k[0] === 'a' ? 'atrasado' : 'tudo', {construtora: nome}) : tela('installments'); }
  if(k.startsWith('venda:')){ const [, id, idx] = k.split(':'); tela('installments'); if(cr && cr.abrirVenda) cr.abrirVenda(id, Number(idx) || 0); return; }
  if(cr && cr.abrir) return k === 'semana' ? cr.abrir('areceber', {periodo: 'ateDom'}) : cr.abrir(k);
  return tela('installments');
}

window.RadarPainel = {
  desenhar(){ try{ desenhar(); }catch(e){ console.error(e); sair(); } },
  // o modelo do Caixa que a tela leu (a mesma leitura da aba Caixa)
  caixa: () => C.caixa().M,
  // abre numa das partes: 'mes', 'ano' ou 'ind'
  periodo(k, abrirMes=true){
    if(!B || !aberta())return;
    if(abrirMes){ E.parte='mes'; E.dt=''; }
    escolher(k); pintar();
  },
  mostrar(parte){ if(parte === 'ind' && window.FortalExecutivo?.mostrarIndicadores)return window.FortalExecutivo.mostrarIndicadores(); window.FortalExecutivo?.mostrarAnalises(true); E.parte = parte; if(!aberta()) return; pintar(); const a = !CEL.matches && parte === 'ind' ? $('inIndicadores') : null; if(a) window.scrollTo({top: a.getBoundingClientRect().top + scrollY - 20, behavior: 'smooth'}); else window.scrollTo({top: 0}); }
};
})();
