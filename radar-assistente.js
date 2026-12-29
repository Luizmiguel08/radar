/* Fortal · balão do Radar. A conversa é temporária e nunca entra no cache da aplicação. */
(function(){
'use strict';
const Q=window.FortalConsulta;
if(!Q||document.getElementById('fortalChat'))return;
const icons={
 chat:'<path d="M20 12a8 8 0 0 1-8 8H4l1.4-3.6A8 8 0 0 1 11 4"/><path d="m17 2 1.35 3.65L22 7l-3.65 1.35L17 12l-1.35-3.65L12 7l3.65-1.35L17 2Z"/><path d="M9 12h.1M12 12h.1M9 15h6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',next:'<path d="m9 6 6 6-6 6"/>',
 new:'<path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M19 2l3 3-11 11-4 1 1-4Z"/>',
 send:'<path d="M12 20V4M5 11l7-7 7 7"/>',
 file:'<path d="m20 10-9 9a5.65 5.65 0 0 1-8-8l8.5-8.5a4 4 0 1 1 5.65 5.65l-8 8a2.25 2.25 0 0 1-3.18-3.18l7.3-7.3"/>',
 user:'<circle cx="9" cy="8" r="4"/><path d="M2 20a7 7 0 0 1 12-5"/><circle cx="17" cy="16" r="3"/><path d="m19 18 3 3"/>',
 cash:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.1M18 12h.1"/>',
 check:'<path d="M8 4H5v17h14V4h-3"/><rect x="8" y="2" width="8" height="5" rx="1.5"/><path d="m8 13 3 3 5-5"/>',
 bars:'<path d="M4 20V9M12 20V4M20 20v-6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 shield:'<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5Z"/><path d="m8.5 11.5 2.5 2.5 4.5-4.5"/>',
 close:'<path d="M6 6l12 12M6 18 18 6"/>'
};
function node(tag,cls,txt){
 const n=document.createElement(tag);if(cls)n.className='fia-'+cls;if(txt!==undefined)n.textContent=txt;return n;
}
function ico(k){
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
 s.setAttribute('aria-hidden','true');s.setAttribute('viewBox','0 0 24 24');s.innerHTML=icons[k];return s;
}
function botao(cls,label,ic,fn){
 const b=node('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);
 if(ic)b.append(ico(ic));b.addEventListener('click',fn);return b;
}
const root=node('div');root.id='fortalChat';root.hidden=true;
const abrir=botao('fab','Abrir assistente da Fortal','chat',mostrar);
abrir.id='fortalChatAbrir';abrir.setAttribute('aria-haspopup','dialog');abrir.setAttribute('aria-expanded','false');
abrir.append(node('span','','Assistente'));
const tela=node('dialog','painel');tela.setAttribute('aria-label','Assistente da Fortal');
const cab=node('div','cab'),logo=node('span','logo'),tit=node('div','titulo');
logo.append(ico('chat'));tit.append(node('strong','','Assistente da Fortal'),node('span','','Análise local · Somente leitura'));
const novo=botao('acao','Nova conversa','new',()=>{limpar();campo.focus();});
const reduzir=botao('acao','Minimizar assistente','down',()=>tela.close());
cab.append(logo,tit,novo,reduzir);
const conversa=node('div','conversa');conversa.setAttribute('role','log');conversa.setAttribute('aria-live','polite');conversa.setAttribute('aria-label','Conversa');
const rodape=node('form','rodape'),barra=node('div','barra'),campo=node('textarea','campo');
campo.setAttribute('aria-label','Pergunte ao Radar');campo.placeholder='Pergunte ao Radar…';campo.rows=1;campo.maxLength=500;
campo.setAttribute('enterkeyhint','send');campo.setAttribute('autocomplete','off');
const arquivo=node('input');arquivo.type='file';arquivo.accept='.pdf,application/pdf';arquivo.hidden=true;
const anexo=botao('arquivo','Conferir extrato do Nubank PJ em PDF','file',()=>arquivo.click());
const enviar=botao('enviar','Enviar pergunta','send',()=>rodape.requestSubmit());
const info=node('div','info','PDF do Nubank PJ · Conversa só nesta sessão');
barra.append(anexo,campo,enviar);rodape.append(barra,info,arquivo);
const contextual=node('div','contexto');contextual.hidden=true;
tela.append(cab,conversa,contextual,rodape);root.append(abrir,tela);
document.body.append(root);
let seq=0,memoria=null,ocupado=false,nivel=null;
function contexto(estado){
 memoria=estado?.intencao?estado:null;
 contextual.replaceChildren();contextual.hidden=!memoria;
 if(!memoria)return;
 const periodo=memoria.escopo==='todos'?'Todo o período':memoria.escopo==='ano'?memoria.mes.slice(0,4):memoria.mes?.split('-').reverse().join('/');
 const txt=[memoria.area==='caixa'?'Caixa':'Vendas',memoria.termo,periodo].filter(Boolean).join(' · ');
 const s=node('span','recorte',txt);s.title=txt;
 contextual.append(s,botao('x','Limpar contexto','close',()=>{contexto(null);campo.focus();}));
}
function alinhar(){
 if(!tela.open)return;
 const vv=window.visualViewport;
 tela.style.setProperty('--fia-h',(vv?.height||window.innerHeight)+'px');
 tela.style.setProperty('--fia-y',(vv?.offsetTop||0)+'px');
}
function estadoInput(){
 campo.style.height='auto';campo.style.height=Math.min(104,Math.max(40,campo.scrollHeight))+'px';
 enviar.disabled=ocupado||!campo.value.trim();anexo.disabled=ocupado;
 campo.readOnly=ocupado;
}
function inicio(){
 const b=node('div','boas');
 b.append(node('span','rotulo','RADAR DE COMISSÕES'),node('h2','','O que vamos conferir?'),node('p','','Pergunte por cliente, unidade ou empreendimento. Para comparar gastos, indique o mês.'));
 const lista=node('div','atalhos');
 for(const [ic,t,h,p] of [
   ['user','Comissão de um cliente','Procure por nome e empreendimento',''],
   ['cash','Quanto temos a receber?','Cliente pagou e falta o repasse','Quanto temos a receber das construtoras?'],
   ['clock','O que está em atraso?','Parcelas e repasses vencidos','Quais parcelas e repasses estão em atraso?'],
   ['check','Conciliar gastos do mês','Saldos, categorias e lançamentos','Faça a conciliação de gastos do mês'],
   ['bars','Resultado da operação','Lucro e despesas do mês','Qual foi o lucro operacional deste mês?']
 ]){
  const ac=botao('atalho',t,ic,()=>{
   if(p){consultar(p);return;}
   campo.value='Recebemos a comissão de ';campo.focus();estadoInput();
  });
  const rot=node('span');rot.append(node('strong','',t),node('small','',h));ac.append(rot,ico('next'));lista.append(ac);
 }
 const ajuda=node('div','seguro');ajuda.append(ico('shield'),node('span','','Uso os registros do Radar e do Caixa. Nenhuma pergunta é enviada a uma IA externa.'));
 b.append(lista,ajuda);conversa.append(b);
}
function limpar(){
 seq++;ocupado=false;campo.value='';arquivo.value='';contexto(null);conversa.replaceChildren();inicio();estadoInput();
}
function encerrar(){
 if(tela.open)tela.close();
 root.hidden=true;nivel=null;limpar();
}
function visivel(){
 const ok=Q.autorizado()&&!document.querySelector('#raGate:not([hidden])');
 const n=window.RadarApp?.nivel();
 if(!ok||nivel&&nivel!==n){if(!root.hidden)encerrar();return false;}
 nivel=n;root.hidden=false;return true;
}
function mostrar(){
 if(!visivel())return;
 if(!tela.open)tela.showModal();
 abrir.setAttribute('aria-expanded','true');alinhar();estadoInput();
 if(window.matchMedia('(pointer:fine)').matches)campo.focus({preventScroll:true});else reduzir.focus({preventScroll:true});
}
function linhaItem(x){
 const n=node('div','linha'),top=node('div','linhaTop');
 top.append(node('span','',x.nome||''),node('strong','',x.valor||''));
 n.append(top);if(x.detalhe)n.append(node('small','',x.detalhe));
 if(x.vendaId!=null&&window.RadarCronograma?.detalhe){
  const ver=botao('ver','Ver venda de '+x.nome,null,()=>{
    if(!visivel())return;
    const venda=window.RadarTelas.vendas().find(s=>String(s.id)===String(x.vendaId));
    if(!venda){ver.textContent='Atualize a consulta';return;}
    tela.close();window.RadarCronograma.detalhe(venda.id,Number(x.idx)||0,'#fortalChatAbrir');
  });
  ver.append('Ver venda',ico('next'));n.append(ver);
 }
 return n;
}
function grupo(g,aberto){
 const sec=node('details','grupo'),sum=node('summary');
 sum.append(node('span','',g.titulo),ico('down'));sec.append(sum);
 let indice=0;
 const mais=botao('mais','Ver mais lançamentos',null,()=>pintar());
 function pintar(){
  mais.remove();
  const fim=Math.min(indice+8,g.linhas.length);
  for(;indice<fim;indice++)sec.append(linhaItem(g.linhas[indice]));
  if(indice<g.linhas.length){mais.textContent='Ver mais · faltam '+(g.linhas.length-indice);sec.append(mais);}
 }
 sec.addEventListener('toggle',()=>{if(sec.open&&!indice)pintar();});
 if(aberto){sec.open=true;pintar();}return sec;
}
function montar(r){
 const b=node('article','resposta');
 b.append(node('h3','',r.titulo),node('p','',r.resumo));
 if(r.indicadores?.length){
   const grade=node('div','grade');
   for(const i of r.indicadores){
    const box=node('div','dado');box.append(node('span','',i.nome),node('strong','',i.valor));grade.append(box);
   }
   b.append(grade);
 }
 const grupos=(r.secoes||[]).filter(g=>g.linhas?.length);
 const total=grupos.reduce((n,g)=>n+g.linhas.length,0);
 for(const [i,g] of grupos.entries())b.append(grupo(g,total<=6||i===0&&g.linhas.length<=3));
 if(r.nota)b.append(node('p','nota',r.nota));
 if(r.origem){
   const cx=r.origem==='caixa';
   const nome=cx?'Abrir Caixa':'Abrir Receber e cobrar';
   const ac=botao('origem',nome,null,()=>{
    if(!visivel())return;
    tela.close();window.RadarTelas.ir(cx?'caixa':'receber');
   });
   ac.append(nome,ico('next'));b.append(ac);
 }
 const aux=node('div','seguir');
 for(const texto of r.perguntas||[]){
   const p=botao('opcao',texto,null,()=>consultar(texto,null,r.estado));p.textContent=texto;aux.append(p);
 }
 b.append(aux);return b;
}
async function consultar(texto,file=null,estado=memoria){
 if(ocupado||!visivel()||!texto)return;
 const s=++seq;ocupado=true;campo.value='';estadoInput();conversa.querySelector('.fia-boas')?.remove();
 const bloco=node('section','turno'),status=node('p','espera',file?'Conferindo o extrato…':'Consultando o Radar…');
 bloco.append(node('p','pergunta',texto),status);conversa.append(bloco);
 while(conversa.children.length>10)conversa.firstElementChild.remove();
 const focar=()=>{conversa.scrollTop+=bloco.getBoundingClientRect().top-conversa.getBoundingClientRect().top-10;};
 focar();
 try{
  const r=await(file?Q.extrato(file):Q.responder(texto,estado));
  if(s!==seq||!visivel())return;
  if(!r)throw Error();
  status.replaceWith(montar(r));
  if(r.estado?.intencao||file||r.origem)contexto(r.estado);
 }catch{
   if(s===seq)status.textContent='Não consegui concluir a consulta. Confira a conexão e tente novamente.';
 }finally{
   if(s===seq){
     ocupado=false;estadoInput();focar();
     if(tela.open&&window.matchMedia('(pointer:fine)').matches)campo.focus({preventScroll:true});
   }
 }
}
tela.addEventListener('close',()=>{abrir.setAttribute('aria-expanded','false');});
tela.addEventListener('click',e=>{
 if(e.target!==tela)return;
 const b=tela.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)tela.close();
});
campo.addEventListener('input',estadoInput);
campo.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();rodape.requestSubmit();}});
rodape.addEventListener('submit',e=>{e.preventDefault();const texto=campo.value.trim();if(!texto||ocupado)return;if(matchMedia('(pointer:coarse)').matches)campo.blur();consultar(texto);});
arquivo.addEventListener('change',()=>{
 const f=arquivo.files?.[0];arquivo.value='';
 if(f)consultar('Conferir extrato do Nubank PJ · PDF',f);
});
window.FortalAssistente={encerrar};
window.visualViewport?.addEventListener('resize',alinhar);
window.visualViewport?.addEventListener('scroll',alinhar);
window.addEventListener('resize',alinhar);
window.addEventListener('pagehide',encerrar);
window.addEventListener('pageshow',visivel);
window.addEventListener('storage',e=>{
 if(e.key===null||e.key==='radar-app-codigo'||e.key==='radar-app-nivel')encerrar();
});
document.addEventListener('visibilitychange',visivel);
limpar();visivel();
setInterval(visivel,900);
})();
