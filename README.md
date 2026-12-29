# Radar de Comissões · app

App do Radar de Comissões da Fortal Inteligência Imobiliária: comissões, recebimentos, cobranças e repasses, com avisos no celular.

Aqui fica só o código das telas. Os dados ficam no banco do app e só abrem com o código da equipe ou com o PIN de cada corretor.

Endereço: https://luizmiguel08.github.io/radar/

## Assistente da Fortal

O balão aparece para a gestão após a sincronização do Radar. A conversa fica na memória da página. A opção **Nova conversa** limpa o histórico e o filtro da consulta anterior.

- Para conferir uma comissão, informe o cliente e o empreendimento ou a unidade. Use **Ver venda** para abrir a parcela no cronograma. O pagamento do cliente, a previsão da construtora e a baixa da comissão são etapas distintas. A baixa registrada no Radar, por si só, não comprova o crédito bancário.
- Para conferir o resultado, peça a conciliação dos gastos de um mês ou ano. Confira o período coberto pelos extratos. Repasses, retiradas dos sócios e aplicações aparecem separados das despesas da empresa.
- O clipe compara o PDF original do Nubank PJ com os lançamentos dos extratos importados no Caixa. O assistente calcula as diferenças no navegador e não altera os registros.

As perguntas são interpretadas localmente, sem API de IA paga. Para executar os testes com dados fictícios, use `node --test tests/*.test.cjs`.
