/* Leitura local. Somente dados estruturados e revisados vão para o rascunho da venda. */
(function(){
'use strict';
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const br=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}), cent=x=>Math.round(x*100);
const dec=x=>x===null||x===''?'':Number(x).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const numero=v=>{const t=String(v).trim().replace(/^R\$\s*/,'');return /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(t)?Number(t.replaceAll('.','').replace(',','.')):/^\d+\.\d{1,2}$/.test(t)?Number(t):NaN;};
const data=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-').reverse().join('/'):'A definir', soma=lista=>lista.reduce((s,x)=>s+cent(x.valor),0)/100;
const tipos={entrada:'Entrada',mensal:'Mensal',semestral:'Semestral',anual:'Anual',intermediaria:'Intermediária',unica:'Única',financiamento:'Financiamento'};
const periodos={0:'Única',1:'Mensal',2:'Bimestral',3:'Trimestral',4:'Quadrimestral',6:'Semestral',12:'Anual',24:'Bienal'};
function exigir(ok,msg){if(!ok)throw Error(msg);}
async function pdf(bytes){
  if(!window.pdfjsLib)await new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='vendor/pdfjs/pdf.min.js';s.onload=resolve;s.onerror=()=>reject(Error('Não foi possível abrir o leitor de PDF. Cole o texto abaixo.'));document.head.appendChild(s);
  });
  pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdfjs/pdf.worker.min.js';
  const job=pdfjsLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,stopAtErrors:true});
  try{
    const doc=await job.promise,pages=[];let len=0;
    exigir(doc.numPages<=300,'Use apenas as páginas com o quadro de pagamento.');
    for(let i=1;i<=doc.numPages;i++){
      const pg=await doc.getPage(i), content=await pg.getTextContent(),lines=[];
      for(const t of content.items.filter(z=>z.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
        const y=t.transform[5];let l=lines.at(-1);if(!l||l.y-y>2){l={y,items:[]};lines.push(l);}
        l.items.push(t);
      }
      const str=lines.map(l=>l.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(t=>t.str.trim()).join(' ')).join('\n');
      len+=str.length;exigir(len<1200000,'Selecione um trecho menor do contrato.');pages.push(str);pg.cleanup();
    }
    return pages;
  }finally{await job.destroy();}
}
// Lê apenas o XML de texto do DOCX, sem imagens, links ou macros.
async function docx(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),u=i=>dv.getUint16(i,true),n=i=>dv.getUint32(i,true),td=new TextDecoder();
  let i=bytes.length-22;while(i>=Math.max(0,bytes.length-65557)&&n(i)!==0x06054b50)i--;
  exigir(i>=0&&n(i)===0x06054b50,'DOCX inválido.');let pos=n(i+16);
  for(let j=0;j<u(i+10)&&n(pos)===0x02014b50;j++){
    const name=td.decode(bytes.subarray(pos+46,pos+46+u(pos+28)));
    if(name==='word/document.xml'){
      const off=n(pos+42),start=off+30+u(off+26)+u(off+28),len=n(pos+20),method=u(pos+10);
      exigir(n(off)===0x04034b50&&start+len<=bytes.length&&n(pos+24)<=12e6&&[0,8].includes(method),'DOCX incompatível.');
      let stream=new Blob([bytes.subarray(start,start+len)]).stream();
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
      const reader=stream.getReader();let size=0,raw='';
      for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>12e6){await reader.cancel();throw Error('Documento muito grande.');}raw+=td.decode(r.value,{stream:true});}
      raw+=td.decode();exigir(!/<!DOCTYPE|<!ENTITY/i.test(raw),'Documento inválido.');
      const xml=new DOMParser().parseFromString(raw,'application/xml'),lines=[];
      function ler(el){
        if(['p','tr'].includes(el.localName)){
          const paras=el.localName==='tr'?[...el.getElementsByTagNameNS('*','p')]:[el];
          lines.push(paras.map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join(' '));
        }else for(const ch of el.children)ler(ch);
      }
      ler(xml);return [lines.join('\n')];
    }
    pos+=46+u(pos+28)+u(pos+30)+u(pos+32);
  }
  throw Error('DOCX sem texto.');
}
async function paginas(file){
  exigir(file.size<=30*1024*1024,'O arquivo deve ter até 30 MB.');
  const buf=new Uint8Array(await file.arrayBuffer());
  if(/\.pdf$/i.test(file.name))return pdf(buf);
  if(/\.docx$/i.test(file.name))return docx(buf);
  if(/\.txt$/i.test(file.name))return [new TextDecoder().decode(buf)];
  throw Error('Use um PDF com texto, DOCX ou TXT.');
}
function expandir(rows,grupo){
  let out=[];const vistos=new Set();
  for(const [i,r] of rows.entries()){
    if(r.ignorar)continue;
    const q=Number(r.quantidade),m=Number(r.intervalo),v=numero(r.valor),tag=grupo+' · linha '+(i+1);
    exigir(Number.isInteger(q)&&q>=1&&out.length+q<=600,tag+' — ajuste a quantidade (até 600 parcelas por fluxo).');
    exigir(q===1||Number.isInteger(m)&&m>0&&m<=120,tag+' — confirme a frequência.');
    exigir(v>0&&v<1e10,tag+' — confira o valor de cada parcela.');
    exigir(/^(19|20|21)\d\d-\d\d-\d\d$/.test(r.data)&&Number.isFinite(Date.parse(r.data))&&new Date(r.data).toISOString().slice(0,10)===r.data,tag+' — informe o primeiro vencimento.');
    for(let k=0;k<q;k++){
      if(q>1&&r.tipo&&['mensal','semestral','anual'].includes(r.tipo))exigir(m==={mensal:1,semestral:6,anual:12}[r.tipo],tag+' — a frequência precisa corresponder ao tipo. Use Intermediária para outro intervalo.');
      const dia=k?RadarRegras.maisMeses(r.data,k*m):r.data;
      exigir(dia&&dia.length===10&&dia<'2200',tag+' — confira a última data.');
      const chave=[r.tipo,dia,cent(v)].join('|');
      exigir(!vistos.has(chave),tag+' — há um lançamento idêntico em '+data(dia)+'. Remova a repetição ou consolide os valores.');
      vistos.add(chave);out.push({data:dia,valor:v,...(r.tipo?{tipo:r.tipo}:{})});
    }
  }
  return out.sort((a,b)=>a.data.localeCompare(b.data)||Number(b.tipo==='entrada')-Number(a.tipo==='entrada'));
}
function abrir(v,motor,anterior,aplicar){
  if(document.getElementById('fcDialog'))return;
  const d=document.createElement('dialog');d.id='fcDialog';d.setAttribute('aria-labelledby','fcTitle');
  let state=anterior?structuredClone(anterior):{cliente:[],comissao:[],modo:'cliente',taxa:'50',total:dec(v.comissaoManual||v.valorImovel*v.pct/100||''),avisos:[],docs:0,sem:false};
  let busy=false,result=null;
  const $=id=>d.querySelector('#fc'+id);
  d.innerHTML=`<header><div><small>FORTAL &nbsp; / &nbsp; REVISÃO DE VENDA</small><h2 id="fcTitle">Fluxos do contrato</h2><p>${h(v.cliente)} · Un. ${h(v.unidade||'–')} · ${h(v.construtora)} · ${br(v.valorImovel)}</p></div><button type="button" data-close aria-label="Fechar">×</button></header>
    <main><div class="fc-source"><div><b>Contrato, quadro de parcelas ou repasses</b><p>PDF com texto, DOCX ou TXT. Leitura neste aparelho. O arquivo não é salvo.</p></div>
    <button type="button" data-file>+ Escolher arquivo</button><input id="fcFile" type="file" hidden accept=".pdf,.docx,.txt" multiple></div>
    <details class="fc-paste"><summary>Colar trecho do contrato</summary><textarea id="fcText" placeholder="Cole as linhas com tipo, valor e vencimento" maxlength="150000"></textarea><button data-read>Ler trecho</button></details>
    <div id="fcInfo" role="status"></div>
    <div id="fcRows"></div>
    <section><h3>Como a Fortal vai receber</h3><div class="fc-options"><label>Fonte da previsão<select id="fcModo"><option value="cronograma">Repasses do documento</option><option value="cliente">Abater a cada pagamento</option><option value="aberto">Sem datas definidas</option></select></label>
    <label>Comissão bruta (R$)<input id="fcTotal" inputmode="decimal" placeholder="0,00"></label><label id="fcTaxaLabel">Abater de cada parcela (%)<input id="fcTaxa" inputmode="decimal"></label></div><p id="fcNota"></p>
    <label class="fc-check" id="fcSemLabel"><input id="fcSem" type="checkbox">Esta venda não tem entrada</label></section>
    <section id="fcResumo" aria-live="polite"></section></main>
    <footer><label class="fc-check"><input id="fcOk" type="checkbox">Conferi cliente, unidade, datas, valores e beneficiário.</label><button id="fcAplicar" disabled>Usar na revisão</button></footer>`;
  document.body.appendChild(d);
  const op=(obj,x)=>Object.entries(obj).map(([key,label])=>`<option value="${key}" ${key==x?'selected':''}>${label}</option>`).join('');
  function linha(r,i,k){
    const cli=k==='cliente',opts={...periodos};
    if(r.intervalo>0&&!opts[r.intervalo])opts[r.intervalo]=Number(r.intervalo)+' meses';
    return `<div class="fc-record ${r.ignorar?'ignorada':''}" data-k="${k}" data-i="${i}"><div class="fc-fields">
      ${cli?`<label>Tipo<select data-prop="tipo">${op(tipos,r.tipo)}</select></label>`:`<strong>Repasse ${i+1}</strong>`}
      <label>1º vencimento<input type="date" data-prop="data" value="${h(r.data)}"></label>
      <label>Qtd.<input type="number" min="1" max="600" data-prop="quantidade" value="${h(r.quantidade)}"></label>
      <label>Frequência<select data-prop="intervalo">${op(opts,r.intervalo)}</select></label>
      <label>Valor unitário (R$)<input data-prop="valor" inputmode="decimal" value="${h(r.valor)}"></label>
      <button type="button" data-del aria-label="Excluir linha ${i+1}">×</button></div>
      <div class="fc-detail"><label class="fc-check"><input type="checkbox" data-prop="ignorar" ${r.ignorar?'checked':''}>Desconsiderar${r.tipo==='financiamento'?' financiamento':''}</label>
      ${r.trecho?`<details><summary>Doc. ${r.doc} · ${r.folha?'p. '+r.pagina:'trecho'} · Ver origem</summary>${h(r.trecho)}</details>`:''}</div></div>`;
  }
  function desenhar(){
    $('Rows').innerHTML=['cliente','comissao'].map((k,i)=>`<section><div class="fc-title"><h3>${i?'Repasses de comissão':'Pagamentos do cliente'} <span>${state[k].length}</span></h3><button data-add="${k}">+ ${i?'Repasse':'Parcela'}</button></div>
    ${state[k].map((r,j)=>linha(r,j,k)).join('')||`<p>${i?'Se houver datas de repasse, elas têm prioridade na previsão.':'Inclua entrada, mensais, semestrais, anuais e demais parcelas.'}</p>`}</section>`).join('');
    $('Modo').value=state.modo;$('Taxa').value=state.taxa;$('Total').value=state.total;$('Sem').checked=state.sem;
    $('Info').innerHTML=`${busy?'<p>Lendo o documento neste aparelho…</p>':''}${state.docs?`<p>${state.docs} ${state.docs===1?'documento':'documentos'} · Confira os dois fluxos. Uma nova leitura adiciona linhas.</p>`:''}${[...new Set(state.avisos)].map(m=>`<p class="fc-warn">${h(m)}</p>`).join('')}`;
    atualizar();
  }
  function atualizar(){
    result=null;$('Ok').checked=false;$('Aplicar').disabled=true;
    const calculo=state.modo==='cliente',direto=state.modo==='cronograma',temEntrada=state.cliente.some(x=>!x.ignorar&&x.tipo==='entrada');
    $('TaxaLabel').hidden=!calculo;$('SemLabel').hidden=temEntrada;
    $('Nota').textContent=calculo?'Confirme o percentual da construtora. O abatimento para ao atingir a comissão contratada. As datas de recebimento seguem a ficha do projeto.':direto?'Somente os repasses confirmados no documento compõem a previsão. Confira se o beneficiário é a Fortal.':'A comissão ficará em aberto até a definição dos repasses.';
    const resumo=$('Resumo');
    try{
      const fluxo=expandir(state.cliente,'Cliente'),prog=direto?expandir(state.comissao,'Comissão'):[];
      const total=numero(state.total),pctAbatimento=numero(state.taxa),semEntrada=!temEntrada&&state.sem;
      const ent=fluxo.find(x=>x.tipo==='entrada'),men=fluxo.find(x=>x.tipo==='mensal');
      exigir(!temEntrada||(ent===fluxo[0]&&fluxo.filter(x=>x.tipo==='entrada').length===1),'Mantenha uma única entrada inicial. Classifique os reforços como intermediárias.');
      exigir(total>0&&total<=v.valorImovel,'Confira a comissão da Fortal e o valor do imóvel na venda.');
      exigir(!calculo||fluxo.length,'Adicione os pagamentos do cliente para calcular os repasses.');
      exigir(!calculo||pctAbatimento>0&&pctAbatimento<=100,'Informe o percentual de abatimento entre 0,01 e 100.');
      exigir(!calculo||temEntrada||semEntrada,'Inclua uma entrada ou confirme que a venda não tem entrada.');
      exigir(!direto||prog.length,'Informe as datas e os valores de repasse ou escolha “Sem datas definidas”.');
      exigir(!direto||cent(soma(prog))===cent(total),'Os repasses somam '+br(soma(prog))+'. Confira a diferença de '+br(Math.abs(total-soma(prog)))+' para a comissão bruta.');
      const venda={...v,jeito:calculo?'cliente':'cronograma',pct:Math.round(total/v.valorImovel*1e8)/1e6,comissaoManual:total,
        entrada:semEntrada?0:ent?.valor??v.entrada,dataEntrada:semEntrada?'':ent?.data||v.dataEntrada||'',semEntrada,
        entradaPaga:semEntrada,parcela:men?.valor||0,dataPrimeiraParcela:men?.data||'',integral:false};
      delete venda.programado;delete venda.fluxoCliente;delete venda.pctAbatimento;
      if(fluxo.length)venda.fluxoCliente=fluxo;if(direto)venda.programado=prog;if(calculo)venda.pctAbatimento=pctAbatimento;
      const sc=motor.schedule(venda),prev=sc.list,valor=soma(fluxo),nd=prev.filter(x=>!x.dataRecebimento).reduce((a,x)=>a+x.comissao,0);
      const avisos=[];
      if(!direto&&state.comissao.some(x=>!x.ignorar))avisos.push('Há repasses no documento. A opção escolhida desconsidera essas linhas.');
      if(!ent&&!semEntrada)avisos.push('Confira a entrada do CRM na próxima etapa.');
      if(ent&&v.entrada&&cent(ent.valor)!==cent(v.entrada))avisos.push('A entrada no cadastro era '+br(v.entrada)+'.');
      if(v.pct&&cent(total)!==cent(v.pct*v.valorImovel/100))avisos.push('Pelo percentual do cadastro, a comissão seria '+br(v.pct*v.valorImovel/100)+'.');
      if(fluxo.length&&Math.abs(valor-v.valorImovel)>.01)avisos.push('Diferença entre o fluxo considerado e o imóvel de '+br(Math.abs(valor-v.valorImovel))+'. Confira se faltam parcelas ou há financiamento.');
      if(nd>.005)avisos.push(br(nd)+' ficam sem previsão de data.');
      const tabela=(title,items)=>`<details><summary>${title} · ${items.length}</summary><div class="fc-table">${items.join('')}</div></details>`;
      resumo.innerHTML=`<h3>Conferência da venda</h3><div class="fc-numbers"><div>Fluxo considerado<b>${br(valor)}</b></div><div>Comissão bruta<b>${br(total)}</b></div><div>Com data prevista<b>${br(total-nd)}</b></div></div>
        ${avisos.map(a=>`<p class="fc-warn">${h(a)}</p>`).join('')}
        ${fluxo.length?tabela('Vencimentos do cliente',fluxo.map(x=>`<div><span>${tipos[x.tipo]}</span><time>${data(x.data)}</time><b>${br(x.valor)}</b></div>`)):''}
        ${tabela('Previsão de repasses',prev.map((x,i)=>`<div><span>${h(calculo?x.tipo:'Repasse '+(i+1))}</span><time>${data(x.dataRecebimento)}</time><b>${br(x.comissao)}</b></div>`))}`;
      result=venda;
    }catch(e){resumo.innerHTML=`<p class="fc-warn">${h(e.message)}</p>`;}
    $('Ok').disabled=!result||busy;
  }
  async function importar(files,txt){
    if(busy)return;
    busy=true;desenhar();
    for(const file of files){
      try{
        const pp=file?await paginas(file):[txt];
        if(!d.isConnected)return;
        exigir(pp.join('').trim().length>5,'Não encontrei texto. Cole o quadro ou preencha manualmente.');
        exigir(pp.join('').length<=1200000,'Cole apenas o quadro de parcelas.');
        const r=FortalLeitura.ler(pp);
        exigir(r.cliente.length+r.comissao.length+state.cliente.length+state.comissao.length<=650,'Muitas linhas. Cole apenas o trecho relevante.');
        const doc=++state.docs;
        const visao=r.unidade&&String(r.unidade).trim();
        if(visao)state.avisos.push('Documento '+doc+' · unidade identificada '+visao+'. Confira com a venda '+(v.unidade||'sem unidade')+'.');
        state.avisos.push(...r.avisos);
        for(const k of ['cliente','comissao'])for(const x of r[k])state[k].push({...x,valor:dec(x.valor),doc,folha:/\.pdf$/i.test(file?.name||''),ignorar:x.tipo==='financiamento'});
        if(r.total!=null){
          if(state.explicito&&cent(r.total)!==cent(state.explicito))state.avisos.push('Totais distintos nos documentos. O último indica '+br(r.total)+'. Confira o valor da Fortal.');
          else{state.total=dec(r.total);state.explicito=r.total;}
        }
        if(state.comissao.length){
          state.modo='cronograma';
          if(!state.explicito){state.total=dec(state.comissao.reduce((a,x)=>a+cent(numero(x.valor))*Number(x.quantidade),0)/100);state.avisos.push('Total sugerido pela soma dos repasses. Confira se o cronograma está completo.');}
        }else if(state.explicito)state.modo='aberto';
        else if(state.cliente.length)state.modo='cliente';
        if(!r.cliente.length&&!r.comissao.length&&!r.total)state.avisos.push('Sem parcelas reconhecidas. Cole o trecho ou adicione as linhas manualmente.');
        if(!file){$('Text').value='';d.querySelector('.fc-paste').open=false;}
      }catch(e){state.avisos.push('Não foi possível ler este documento. Use um PDF com texto de até 30 MB, DOCX ou TXT, ou cole o trecho.');}
    }
    busy=false;desenhar();
  }
  d.addEventListener('input',e=>{
    const x=e.target;if(x.id==='fcOk'){$('Aplicar').disabled=!(result&&x.checked&&!busy);return;}
    if(x.id==='fcModo')state.modo=x.value;
    else if(x.id==='fcTotal')state.total=x.value;
    else if(x.id==='fcTaxa')state.taxa=x.value;
    else if(x.id==='fcSem')state.sem=x.checked;
    else if(x.dataset.prop){
      const el=x.closest('[data-k]'),r=state[el.dataset.k][el.dataset.i];
      r[x.dataset.prop]=x.type==='checkbox'?x.checked:x.value;
      if(x.dataset.prop==='tipo'){
        if(['mensal','semestral','anual'].includes(x.value))r.intervalo={mensal:1,semestral:6,anual:12}[x.value];
        el.querySelector('[data-prop=intervalo]').value=r.intervalo;
      }
      el.classList.toggle('ignorada',!!r.ignorar);
    }else return;
    atualizar();
  });
  $('File').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)importar(fs);};
  d.addEventListener('click',e=>{
    const x=e.target.closest('button');if(!x)return;
    if(x.hasAttribute('data-close'))return d.close();
    if(busy)return;
    if(x.hasAttribute('data-file'))return $('File').click();
    if(x.hasAttribute('data-read'))return importar([null],$('Text').value.trim());
    if(x.id==='fcAplicar'&&result&&$('Ok').checked){d.close();aplicar(result,state);return;}
    if(x.dataset.add){
      const k=x.dataset.add,cli=k==='cliente',ato=cli&&!state.cliente.length&&!state.sem;
      state[k].push({...(cli?{tipo:ato?'entrada':'mensal'}:{}),valor:ato&&v.entrada?dec(v.entrada):'',data:ato?v.dataEntrada:'',quantidade:1,intervalo:ato?0:1});
      if(!cli)state.modo='cronograma';desenhar();d.querySelector(`[data-k="${k}"][data-i="${state[k].length-1}"] input[type=date]`)?.focus();
    }else if(x.hasAttribute('data-del')){
      const el=x.closest('[data-k]');state[el.dataset.k].splice(+el.dataset.i,1);desenhar();
    }
  });
  d.addEventListener('close',()=>d.remove(),{once:true});
  desenhar();d.showModal();
}
window.FortalContrato={abrir};
})();
