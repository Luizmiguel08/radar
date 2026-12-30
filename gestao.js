/* Visões comerciais. Os valores e permissões vêm das mesmas vendas e do mesmo motor do Radar. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moeda=x=>Number(x||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const soma=(lista,fn)=>lista.reduce((n,r)=>n+Number(fn(r)||0),0);
const limpar=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const dia=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-').reverse().join('/'):'Sem data';
const card=(rot,valor,sub,cor='azul')=>`<div class="fg-kpi ${cor}"><span>${h(rot)}</span><b>${h(valor)}</b><small>${h(sub)}</small></div>`;
const pag={sales:0,brokers:0}, TAM=12;
let chave='',busca='',foco='';
function pagina(id,lista,render){
  const el=$(id+'Nav'),qt=Math.max(1,Math.ceil(lista.length/TAM));
  pag[id]=Math.max(0,Math.min(qt-1,pag[id]));
  const start=pag[id]*TAM;
  el.innerHTML=lista.length?`<span>${start+1}–${Math.min(start+TAM,lista.length)} de ${lista.length}</span>${qt===1?'':`<div><button class="btn sm" data-passo="-1" ${start?'':'disabled'}>‹ Anterior</button> <button class="btn sm" data-passo="1" ${pag[id]+1<qt?'':'disabled'}>Próxima ›</button></div>`}`:'';
  el.onclick=e=>{const b=e.target.closest('[data-passo]');if(!b)return;pag[id]+=Number(b.dataset.passo);render();el.parentNode.scrollIntoView({block:'start'});};
  return lista.slice(start,start+TAM);
}
// o que não está valendo: caiu depois ou ainda falta lançar
const fora=(caiu,falta)=>[caiu?caiu+(caiu===1?' caiu':' caíram'):'',falta?falta+(falta===1?' falta lançar':' faltam lançar'):''].filter(Boolean).join(' · ');
// vend: o que foi vendido, igual ao CRM (só sem busca nem situação escolhida)
function resumo(rows,un,vgv,com,di,extra,vend){
  const total=soma(rows,x=>x.sc.recebido),pendente=soma(rows,x=>x.sc.pendente+Math.max(0,x.sc.restante||0)),atraso=rows.filter(x=>x.sc.list.some(p=>p.etapa==='atraso')).length;
  $('salesSum').innerHTML=`<div class="fg-kpis">${vend?card('Vendas',vend.n,['Valendo '+vend.partes.valendo.n,fora(vend.partes.caiu.n,vend.partes.falta.n)].filter(Boolean).join(' · ')):card('Vendas ativas',rows.length,un+(un===1?' unidade':' unidades')+' · '+di+(di===1?' distrato':' distratos'))}
    ${vend?card('VGV vendido',moeda(vend.vgv),vend.n>vend.partes.valendo.n?'Valendo '+moeda(vend.partes.valendo.vgv):'Valor dos imóveis','ouro'):card('VGV',moeda(vgv),'Valor dos imóveis','ouro')}${card('Comissão bruta',moeda(com),moeda(total)+' recebidos','verde')}
    ${card('Saldo bruto das vendas',moeda(pendente),atraso?atraso+(atraso===1?' venda com atraso':' vendas com atraso'):'Sem repasse atrasado',atraso?'vermelho':'azul')}</div>${extra||''}`;
}
const conferirRepasse=p=>p.etapa==='programado'&&(!p.dataRecebimento||p.dataRecebimento<window.RadarTelas?.hoje?.());
function situacao(s,sc){
  if(sc.distrato)return ['crit','Distrato'];
  if(sc.quitada)return ['ok','Quitada'];
  if(sc.list.some(p=>p.etapa==='entrada')||(!sc.list.length&&!s.semEntrada&&s.entradaPaga===false))return ['warn','Confirmar entrada'];
  if(sc.list.some(p=>p.etapa==='atraso'))return ['crit','Repasse em atraso'];
  if(sc.list.some(p=>p.etapa==='parcela'))return ['warn','Conferir parcela'];
  if(sc.list.some(conferirRepasse))return ['warn','Conferir repasse'];
  if(sc.semParcela||sc.list.some(p=>p.etapa==='revisar'))return ['warn','Revisar fluxo'];
  if(sc.list.some(p=>p.etapa==='espera'))return ['info','Aguardando repasse'];
  if(sc.list.some(p=>p.etapa==='programado'))return ['info','Repasse programado'];
  return ['info','Em andamento'];
}
const campo=(rot,valor)=>`<div><small>${h(rot)}</small><b>${h(valor)}</b></div>`;
function vendas(rows,filtro,render){
  if(chave!==filtro){pag.sales=0;chave=filtro;}
  const lista=pagina('sales',rows,render),t=$('tblSales');
  const abertas=new Set([...t.querySelectorAll('details[data-venda-fg][open]')].map(d=>d.dataset.vendaFg));
  const fluxos=new Set([...t.querySelectorAll('.fg-fluxo[open]')].map(d=>d.closest('[data-venda-fg]').dataset.vendaFg));
  t.innerHTML=lista.length?`<tbody>${lista.map(({s,sc},i)=>{
    const [cor,sit]=situacao(s,sc),idx=['entrada','atraso','parcela','conferir','revisar','espera','programado','futuro'].map(k=>sc.list.find(p=>k==='conferir'?conferirRepasse(p):p.etapa===k)).find(Boolean)?.idx??0,prog=sc.total>0?Math.min(100,Math.max(0,100*sc.recebido/sc.total)):0;
    const programados=sc.list.filter(p=>p.etapa==='programado');
    const nome=[s.empreendimento,s.construtora].filter((v,j,a)=>v&&a.indexOf(v)===j).join(' · ');
    return `<tr><td><details class="fg-row" data-venda-fg="${h(s.id)}" ${abertas.has(String(s.id))?"open":""}><summary>
      <div class="fg-id"><b>${h(s.cliente||'Sem nome')}</b><small>${h([s.unidade?'Un. '+s.unidade:'',nome].filter(Boolean).join(' · '))}</small></div>
      <div class="fg-person"><b>${h(s.corretor||'Sem corretor')}</b><small>${dia(s.dataVenda||s.dataEntrada)} · ${moeda(s.valorImovel)}</small></div>
      <div class="fg-progress"><small>${sc.distrato?'Mantido após distrato':'Recebido de '+moeda(sc.total)}</small><b>${moeda(sc.recebido)}</b><span><i style="width:${prog}%"></i></span></div>
      <div class="fg-saldo"><small>Falta receber</small><b>${moeda(sc.pendente+(sc.restante||0))}</b></div>
      <span class="tag ${cor}">${sit}</span>
    </summary>
    <div class="fg-more">${campo('Data da venda',dia(s.dataVenda))}${campo('Entrada',s.semEntrada?'Sem entrada':s.entrada?moeda(s.entrada):s.entradaObs||'A conferir')}${campo(s.semEntrada?'Fluxo':s.entradaPaga===true?'Entrada confirmada':'Data da entrada',s.semEntrada?'Sem entrada':dia(s.dataEntrada))}
    ${campo('Comissão bruta',moeda(sc.total)+' · '+Number(s.pct||0).toLocaleString('pt-BR',{maximumFractionDigits:4})+'%')}${campo('Parte da Fortal',moeda(soma(sc.list,p=>p.empresa)))}${campo('Repasses recebidos',sc.list.filter(p=>p.pago).length+' de '+sc.list.length)}
    ${programados.length?campo('Repasses programados',programados.length+' sem confirmação do cliente'):''}
    ${s.obs?`<p>${h(s.obs)}</p>`:''}
    ${s.fluxoCliente?.length?`<details class="fg-fluxo" ${fluxos.has(String(s.id))?"open":""}><summary>Fluxo do cliente · ${s.fluxoCliente.length} ${s.fluxoCliente.length===1?'pagamento':'pagamentos'}${s.jeito==='cliente'?' · abatimento de '+Number(s.pctAbatimento||50)+'%':' · repasses em separado'}</summary>${s.fluxoCliente.map(x=>`<div>${h(dia(x.data))} · ${h(({unica:'Única',intermediaria:'Intermediária'})[x.tipo]||x.tipo)} <b>${moeda(x.valor)}</b></div>`).join('')}</details>`:''}
    <div class="fg-buttons"><button type="button" class="btn sm primary" data-fg-crono="${i}" data-idx="${idx}">Ver cronograma</button><button type="button" class="btn sm" data-edit="${h(s.id)}">Editar</button><button type="button" class="btn sm" data-del="${h(s.id)}">Excluir</button></div>
    </div></details></td></tr>`;
  }).join('')}</tbody>`:'<tbody><tr><td class="empty">Nenhuma venda com esses filtros.</td></tr></tbody>';
  t.onclick=e=>{const b=e.target.closest('[data-fg-crono]');if(b)RadarCronograma.detalhe(lista[+b.dataset.fgCrono].s.id,+b.dataset.idx,`#tblSales [data-fg-crono="${+b.dataset.fgCrono}"]`);};
}
function equipe(rows,periodo,variacao){
  const painel=$('fgEquipe'),lista=$('tblBrokers'),total=soma(rows,x=>x.cur.bruta);
  painel.innerHTML=`<div class="fg-kpis">${card('Corretores com venda',rows.filter(r=>r.vendas>0).length,soma(rows,r=>r.vendas)+' vendas no período')}
    ${card('VGV vendido',moeda(soma(rows,r=>r.vgv)),periodo+(soma(rows,r=>r.vgv-r.vale)>.005?' · valendo '+moeda(soma(rows,r=>r.vale)):''),'ouro')}${card('Comissão bruta',moeda(total),'Pelas datas do cliente','verde')}
    ${card('A receber',moeda(soma(rows,r=>r.pend)),'Todo o histórico · '+soma(rows,r=>r.late)+' em atraso','azul')}</div>`;
  const pesquisar=$('fgFind'),f=$('fgFiltro');
  pesquisar.value=busca;f.value=foco;
  function montar(){
    const filtrados=rows.filter(x=>limpar(x.c.nome).includes(limpar(busca))&&(!foco||foco==='atraso'&&x.late>0||foco==='pend'&&x.pend>0||foco==='vendas'&&x.vendas>0));
    const grupo=pagina('brokers',filtrados,montar);
    const abertas=new Set([...lista.querySelectorAll('details[data-equipe-fg][open]')].map(d=>d.dataset.equipeFg));
    lista.innerHTML=grupo.length?`<tbody>${grupo.map((r,i)=>{
      const n=r.c.nome,meta=r.meta||0,per=meta>0?Math.round(r.cur.bruta*100/meta):0;
      return `<tr><td><details class="fg-row" data-equipe-fg="${h(n)}" ${abertas.has(n)?"open":""}><summary>
        <div class="fg-id"><b>${h(n)}</b><small>${[r.vendas+(r.vendas===1?' venda':' vendas'),fora(r.dist,r.falta)].filter(Boolean).join(' · ')}</small></div>
        ${campo('VGV vendido',moeda(r.vgv))}${campo('Comissão bruta',moeda(r.cur.bruta))}${campo('A receber · histórico',moeda(r.pend))}
        <span class="tag ${r.late?'crit':r.pend?'info':'ok'}">${r.late?r.late+' em atraso':r.pend?'No prazo ou a conferir':'Sem saldo'}</span>
        </summary><div class="fg-more">
        ${campo('Parte da Fortal',moeda(r.cur.liq))}${campo('Parte do corretor',moeda(r.cur.corr))}${campo('Participação na comissão',total?(100*r.cur.bruta/total).toFixed(1).replace('.',',')+'%':'—')}
        ${campo('Meta do período',meta?per+'% de '+moeda(meta):'Sem meta')}<div><small>Variação</small>${variacao(r.cur.bruta,r.prev.bruta)}</div>
        <div class="fg-buttons"><button type="button" class="btn sm primary" data-fg-ext="${i}">Ver extrato</button><button type="button" class="btn sm" data-fg-vendas="${i}">Vendas do corretor</button></div></div>
      </details></td></tr>`;
    }).join('')}</tbody>`:'<tbody><tr><td class="empty">Nenhum corretor com esses filtros.</td></tr></tbody>';
    lista.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.fgExt!=null){$('extBroker').value=grupo[+b.dataset.fgExt].c.nome;$('extPreview').click();}
      if(b.dataset.fgVendas!=null){const nome=grupo[+b.dataset.fgVendas].c.nome;window.FortalGestao.irVendas(nome);}
    };
  }
  pesquisar.oninput=()=>{busca=pesquisar.value;pag.brokers=0;montar();};
  f.onchange=()=>{foco=f.value;pag.brokers=0;montar();};montar();
}
window.FortalGestao={resumo,vendas,equipe,limpar,situacao};
})();
