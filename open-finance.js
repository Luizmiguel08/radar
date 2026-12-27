/* Caixa · consulta de conta corrente empresarial. Só o serviço do Radar fala com a API da Pluggy. */
(function(raiz){
'use strict';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const diaBR = s => s ? s.slice(0,10).split('-').reverse().join('/') : '—';
const dataValida = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));
const brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const valor = centavos => brl.format(centavos/100);
const meses = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const carimbo = t => t && Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}) : '';
const dataSP = t => t && Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}) : '';
const maior = ds => ds.reduce((acc,d)=>dataValida(d)&&d>acc ? d : acc,'');
function corte(dados){
  const cfg=dados.config||{};
  return maior([...(cfg.importacoes||[]).map(i=>i.ate), ...Object.keys(dados.saldos||cfg.saldos||{}), ...(dados.lancamentos||[]).map(x=>x.data)]);
}
// A cada renderização o ponto de partida é o histórico original. Nunca gravamos uma segunda cópia no livro de PDFs.
function combinar(dados,base,banco,hoje,core){
  const ate=corte(dados);
  if(banco?.estado!=='pronto')return {modelo:base,ate,novos:0};
  if(!Number.isFinite(banco.saldo)||!Array.isArray(banco.lancamentos))throw Error('Dados indisponíveis');
  const adicionais=[];
  for(const x of banco.lancamentos){
    if(!dataValida(x.data)||!Number.isFinite(x.valor)||x.valor<0||!['entrada','saida'].includes(x.direcao))throw Error('Dados indisponíveis');
    if(x.data<=ate||x.data>hoje)continue;
    adicionais.push({data:x.data,valor:x.valor,tipo:x.tipo,nome:x.nome,direcao:x.direcao,
      id:'of-'+adicionais.length,ordem:adicionais.length,finance:true,banco:'Nubank PJ',documento:'',texto:''});
  }
  const modelo=core.montar({...dados,lancamentos:[...(dados.lancamentos||[]),...adicionais]},hoje);
  // Não confundir saldo atual com fechamento de um extrato do mês.
  const ultimaData=maior([ate, dataSP(banco.atualizado),...adicionais.map(x=>x.data)]);
  modelo.fixos=core.contasFixas(modelo.lancs,modelo.cfg.fixos||[],hoje,ultimaData>hoje?hoje:ultimaData);
  return {modelo,ate,novos:adicionais.length};
}
function resumo(modelo,ano,mes){
  const prefix=String(ano)+'-'+(mes?String(mes).padStart(2,'0'):'');
  const fixas=new Set((modelo.cfg.fixos||[]).filter(x=>!x.fim).map(x=>x.n));
  const r={entradas:0,saidas:0,fixos:0,n:0,banco:0,grupos:new Map()};
  for(const x of modelo.lancs){
    if(!x.data.startsWith(prefix))continue;
    const c=Math.round(x.valor*100);
    r.n++;if(x.finance)r.banco++;
    if(x.direcao==='entrada')r.entradas+=c;
    else{
      r.saidas+=c;
      if(fixas.has(x.contraparte))r.fixos+=c;
      r.grupos.set(x.categoria,(r.grupos.get(x.categoria)||0)+c);
    }
  }
  r.outras=r.saidas-r.fixos;
  r.liquido=r.entradas-r.saidas;
  r.categorias=[...r.grupos].sort((a,b)=>b[1]-a[1]);
  return r;
}
const css=`
#sec-caixa .of-card{margin-bottom:14px;overflow-wrap:anywhere}
.of-top,.of-actions,.of-line,.of-foot,.of-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.of-top,.of-foot,.of-group{justify-content:space-between}
.of-card h2{font-size:17px;color:var(--ink);letter-spacing:-.3px;margin:0}
.of-card p,.of-card ol{color:var(--ink-2);font-size:13px;line-height:1.55;margin:5px 0 0}
.of-card ol{padding-left:20px}.of-card li{margin:5px 0}
.of-card .of-sub{font-size:12px}
.of-card details{margin:12px 0 0}
.of-card summary{font-weight:600;font-size:13px;cursor:pointer;color:var(--ink);padding:4px 0}
.of-card summary:focus-visible,.of-card a:focus-visible{outline:2px solid currentColor;outline-offset:4px}
.of-card a{color:inherit;text-decoration:underline;text-underline-offset:3px}
.of-card code{font-size:12px;white-space:normal;overflow-wrap:anywhere}
.of-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:17px 0 10px;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.of-k{padding:13px 15px;display:grid;align-content:start;gap:4px;border-left:1px solid var(--line);min-width:0}
.of-k:first-child{border-left:0}
.of-k span,.of-k small{font-size:12px;color:var(--ink-2);line-height:1.4}
.of-k strong{font-weight:650;letter-spacing:-.6px;font-size:clamp(17px,1.65vw,24px);line-height:1.35;overflow-wrap:anywhere}
.of-k small{font-size:11.5px}
.of-in{color:var(--good,#108667)}.of-out{color:var(--crit)}
.of-group{font-size:13px;margin-top:12px}
.of-bar{height:5px;background:var(--line);border-radius:4px;overflow:hidden;margin:6px 0}
.of-bar i{display:block;height:100%;background:var(--ink-2);border-radius:4px}
.of-bar .of-inbar{background:#189978}.of-bar .of-outbar{background:#cf824c}
.of-foot{border-top:1px solid var(--line);margin-top:12px;padding-top:9px;color:var(--ink-2);font-size:12px}
.of-card .of-guide{border-top:1px solid var(--line);padding-top:8px}
.of-card .of-prompt{color:var(--warn);font-size:13px}
.of-ledger-title{margin:4px 0 12px;font-size:14px;color:var(--ink-2);font-weight:600}
@media(max-width:960px){.of-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.of-k{padding:12px}.of-k:nth-child(odd){border-left:0}.of-k:nth-child(n+3){border-top:1px solid var(--line)}}
@media(max-width:520px){.of-k{padding:10px 8px}.of-k strong{font-size:clamp(14px,4vw,18px)}.of-k span,.of-k small{font-size:11px}.of-actions{width:100%}.of-actions .btn{min-height:38px;flex:1}.of-card h2{font-size:16px}}
@media(max-width:350px){.of-grid{grid-template-columns:1fr}.of-k:nth-child(n+2){border-top:1px solid var(--line);border-left:0}}
`;
const mensagens={
  configurar:'Falta configurar a aplicação da empresa na Pluggy.',
  autorizar:'O dono já pode autorizar a conta PJ da Fortal.',
  desconectado:'Aguardando a conexão da conta pelo dono do Caixa.',
  conector:'O Nubank PJ ainda não aparece entre os conectores de Open Finance disponíveis nesta aplicação da Pluggy.',
  contas:'Não foi possível identificar uma única conta corrente PJ em reais. Confira a conta compartilhada na Pluggy.',
  vinculo:'O vínculo não foi validado. Confira se a conexão da Pluggy é a da empresa e se o acesso é pelo Open Finance.',
  renovar:'O acesso precisa de nova confirmação no Nubank.',
  sincronizando:'A Pluggy está recebendo as informações do banco. Consulte novamente em alguns minutos.',
  revisar:'A consulta não foi concluída. Confira o estado da conexão e a aplicação na Pluggy.',
  parcial:'A consulta ficou incompleta. Nenhum total parcial do banco foi incluído.',
  indisponivel:'Não foi possível consultar o banco agora.',
  negado:'O acesso ao banco não foi validado. Entre novamente com o acesso do Caixa.',
  consultando:'Consultando a conexão da empresa…',
  iniciando:'Preparando a autorização pelo Nubank…',
  cancelado:'Você fechou a conexão. Confira o vínculo antes de tentar novamente.',
  falha:'Não foi possível abrir a Pluggy. Confira a conexão com a internet e as permissões do domínio.',
  expirado:'A sessão de conexão terminou. Confira o vínculo ou inicie outra sessão.'
};
function guia(secrets){
  const link=(href,t)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(href)}">${t}</a>`;
  return `<details class="of-guide" id="ofGuia"><summary>Como configurar a Pluggy</summary>
    <ol><li>Use uma aplicação de produção da Fortal no ${link('https://dashboard.pluggy.ai/','painel da Pluggy')} com acesso a contas e transações do Nubank PJ via Open Finance. Confira a disponibilidade e as condições antes de contratar. Nos domínios do Connect, inclua <code>https://luizmiguel08.github.io</code>.</li>
    <li>Em ${link(secrets,'Segredos do servidor')}, salve o Client ID em <code>RADAR_PLUGGY_CLIENT_ID</code> e o Client Secret em <code>RADAR_PLUGGY_CLIENT_SECRET</code>. Use apenas as credenciais da empresa. Nunca envie chaves por mensagem.</li>
    <li>Volte aqui, toque em <b>Verificar conexão</b> e depois em <b>Conectar Nubank PJ</b>. Escolha a conta da Fortal e confira as permissões no aplicativo do Nubank. Compartilhe apenas dados de conta e transações.</li></ol>
    <p>Só o dono inicia a conexão. Os sócios com acesso ao Caixa poderão consultar os dados. O Radar não inicia Pix, pagamentos ou transferências.</p></details>`;
}
function cartao({modelo,ate,banco,ano,mes,admin,secrets,ocupado,indicadores=true}){
  const r=resumo(modelo,ano,mes), estado=banco?.estado||'consultando', ativo=estado==='pronto';
  const badge=ativo?'Conectado':estado==='configurar'?'Configuração pendente':estado==='autorizar'?'Aguardando autorização':estado==='desconectado'?'Sem vínculo':estado==='consultando'||estado==='iniciando'?'Aguarde':'Consulta pendente';
  const botao=(acao,label,primaria=false)=>`<button type="button" class="btn sm ${primaria?'primary':''}" data-cx="of-${acao}" ${ocupado?'disabled':''}>${label}</button>`;
  const mesAno=mes?meses[mes-1]+' de '+ano:ano;
  const fixos=`${valor(r.fixos)} de custos fixos`;
  const k=(title,money,extra,cor='')=>`<div class="of-k"><span>${title}</span><strong class="tn ${cor}">${r.n?valor(money):'—'}</strong><small>${r.n?extra:'Sem lançamentos'}</small></div>`;
  const stamp=carimbo(banco?.atualizado);
  const alerta=ativo ? `Saldo em conta <b class="tn">${brl.format(banco.saldo)}</b> · ${stamp?'Atualização informada pela Pluggy em '+esc(stamp)+' (Brasília)':'Data de atualização indisponível'}` : mensagens[estado]||mensagens.indisponivel;
  const refresh=botao('atualizar',ocupado?'Consultando…':ativo?'Atualizar':'Verificar conexão');
  const acao=admin && estado==='autorizar'?botao('conectar','Conectar Nubank PJ',true):admin&&estado==='renovar'?botao('renovar','Renovar acesso',true):'';
  const config=admin && !ativo && !['consultando','iniciando','negado','sincronizando'].includes(estado);
  const barra=(nome,c)=>`<div class="of-group"><span>${esc(nome)}</span><b class="tn">${valor(c)} · ${(c*100/r.saidas).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</b></div><div class="of-bar"><i style="width:${c*100/r.saidas}%"></i></div>`;
  const vars=`<div class="of-grid">${k('Entradas',r.entradas,'Créditos na conta','of-in')}${k('Saídas',r.saidas,fixos,'of-out')}${k('Custos fixos',r.fixos,'Já incluídos nas saídas')}${k('Fluxo líquido',r.liquido,'Entradas menos saídas',r.liquido<0?'of-out':'')}</div>`;
  return `<div class="card of-card" id="ofCard">
    <div class="of-top"><div><div class="of-line"><h2>Nubank PJ · Open Finance</h2><span class="tag ${ativo?'ok':'info'}"><span class="dot"></span>${badge}</span></div><p role="status">${alerta}</p></div>
    <div class="of-actions">${acao}${refresh}</div></div>
    ${config?guia(secrets):''}
    ${!ativo&&!modelo.lancs.length?'':`<div class="of-foot"><b>${esc(mesAno)} · ${r.n} ${r.n===1?'lançamento':'lançamentos'}</b><span>${r.banco?`${r.banco} via Open Finance · ${r.n-r.banco} via PDF`:ativo?'Sem lançamentos novos do banco neste período':'Somente extratos em PDF'}</span></div>
    ${indicadores?vars:''}
    ${r.saidas?`<div class="of-line"><p class="of-sub">Outras saídas <b class="tn">${valor(r.outras)}</b> · Custos fixos identificados pelas contas acompanhadas abaixo.</p></div><details id="ofGrupos"><summary>Ver saídas por categoria</summary>${r.categorias.map(x=>barra(...x)).join('')}</details>`:''}
    <p class="of-sub">${ativo?(ate?'PDF até '+diaBR(ate)+'. Movimentos confirmados pelo banco após essa data.':'Somente movimentos confirmados pelo banco.')+' O Radar consulta a Pluggy a cada 30 minutos com o Caixa visível. A atualização depende do banco.':ate?'Extrato em PDF até '+diaBR(ate)+'. O resumo não inclui novas movimentações do banco.':'Nenhum extrato disponível.'}</p>`}
    </div>`;
}
// O script oficial só é carregado depois da solicitação explícita do dono. Versão e integridade fixadas.
let sdk;
function carregarSdk(){
  if(!sdk) sdk=new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
    s.integrity='sha384-TiENJGtPLgAoIa1MVo8Euy1JSwDECMBKmbxMFz5b+nMo/A6DdIwvMk1JnYnkM2pv';
    s.src='https://cdn.pluggy.ai/pluggy-connect/v2.8.2/pluggy-connect.js';
    s.onload=()=>typeof raiz.PluggyConnect==='function'?resolve(raiz.PluggyConnect):reject(Error('SDK'));
    s.onerror=()=>{s.remove();reject(Error('SDK'));};
    document.head.appendChild(s);
  }).catch(e=>{sdk=null;throw e;});
  return sdk;
}
async function autorizar(fonte,acao){
  if(!fonte.podeEditar() || !['conectar','renovar'].includes(acao))return {estado:'negado'};
  const sessao=await fonte.banco(acao);
  if(sessao.estado!=='iniciar')return sessao;
  if(!sessao.token||!Array.isArray(sessao.conectores)||!sessao.conectores.length||!sessao.conectores.every(Number.isInteger))return {estado:'falha'};
  const Widget=await carregarSdk();
  const retorno=await new Promise(resolve=>{
    let completo=false,componente;
    const timeout=setTimeout(()=>fim({estado:'expirado'}),600000);
    function fim(result){
      if(completo)return;
      completo=true;clearTimeout(timeout);resolve(result);
      try{componente?.close();}catch{}
    }
    try{
      const ids=sessao.conectores;
      componente=new Widget({
        connectToken:sessao.token, includeSandbox:false, language:'pt',connectorIds:ids,
        products:['ACCOUNTS','TRANSACTIONS'],
        ...(sessao.atualizar?{updateItem:sessao.atualizar}:ids.length===1?{selectedConnectorId:ids[0]}:{}),
        onSuccess:({item}={})=>fim(item?.id?{id:item.id}:{estado:'falha'}),
        onClose:()=>fim({estado:'cancelado'}),onError:()=>fim({estado:'falha'})
      });
      Promise.resolve(componente.init()).catch(()=>fim({estado:'falha'}));
    }catch{fim({estado:'falha'});}
  });
  if(!retorno.id)return retorno;
  if(!fonte.podeEditar())return {estado:'negado'};
  if(sessao.atualizar)return sessao.atualizar===retorno.id?{estado:'vinculado'}:{estado:'vinculo'};
  return fonte.banco('vincular',retorno.id);
}
const api={combinar,resumo,cartao,autorizar,css,corte};
if(typeof module==='object'&&module.exports)module.exports=api;
else raiz.RadarOpenFinance=api;
})(typeof window==='undefined'?globalThis:window);
