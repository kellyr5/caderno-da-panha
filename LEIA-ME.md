# Caderno da Panha

Aplicativo para controlar a panha de café no celular. Funciona sem internet e guarda tudo no próprio aparelho. Com a nuvem ligada, a família anota junto em vários celulares.

## O que cada parte faz

As partes ficam na barra lateral, no botão de três riscos. No computador ela fica sempre aberta.

- **Início:** preço da saca, previsão de chuva, última panha, avisos (pagamento atrasado, conta vencendo, carência de remédio) e atalhos.
- **Panha:** escolha o dia, o talhão e se o café é do pano ou do chão. Toque em +1 ou +½ a cada medida. O −1 tira uma medida a mais. Toque no nome para corrigir o número direto. Diaristas têm os botões Meio e Dia.
- **Pessoal:** cadastro, vales, acerto e recibo em PDF. Cada acerto fecha uma semana, de segunda a domingo, e gera um recibo. Os vales são descontados na semana em que foram dados. No acerto, quem paga escreve o valor; se pagar menos, o resto fica para o próximo.
- **Recibos:** total pago no ano, recibos de cada panhador, quais faltam assinar, relatório em PDF e planilha.
- **Sacas:** litros colhidos, estimativa, café secando com a umidade medida, lotes beneficiados, vendas e produção por talhão.
- **Produtos:** adubo, remédio de folha e remédio de chão. Compras com quantidade, preço e frete, cotações, comparação de preços, estoque e uso por talhão.
- **Contas:** entradas, saídas, a pagar, a receber, custo por saca e comparação entre safras.
- **Clima:** chance de chuva, milímetros e temperatura dos próximos 7 dias na cidade da lavoura.
- **Ajustes:** safra, talhões, medida, preços, cópia de segurança e planilhas.

## Cotação da saca

Ao abrir com internet, o app busca o indicador no quadro que o Cepea/Esalq oferece para outros sites (`cotacao.html`, isolado dos dados do caderno). Repete no máximo a cada 2 horas, ou na hora pelo botão Atualizar. O Cepea só publica em dia útil. Arábica ou conilon se escolhe em Ajustes. Sem internet, o app mostra o último preço que recebeu. O valor é uma referência, não o preço da cooperativa.

Toque no preço para ver o gráfico e criar o aviso. O app guarda um preço por dia útil em que foi aberto com internet; dias sem abrir ficam de fora. O aviso aparece no Início ao abrir o app, não como notificação do celular. O histórico de preços fica só no aparelho e não vai na cópia de segurança.

## Cópia de segurança

Em Ajustes, **Enviar cópia** abre o menu do celular para mandar o arquivo ao WhatsApp, ao Drive ou ao e-mail. Onde o navegador não tem esse menu, fica só **Baixar cópia**. O app lembra de fazer outra depois de 7 dias. O arquivo tem CPFs e valores: guarde só para você.

Para voltar o caderno, em outro celular ou no mesmo: baixe o arquivo que você guardou, abra o app e toque em Ajustes, **Restaurar cópia**. As cópias antigas, em `.json`, continuam servindo.

O app também guarda sozinho, no próprio aparelho, como o caderno ficou em cada um dos 10 últimos dias de uso, e o que havia antes de apagar ou restaurar. Para voltar: Ajustes, **Cópias automáticas**. Elas não protegem contra perder o celular ou limpar os dados do navegador.

O app instalado pelo Chrome no Android e o site aberto no mesmo Chrome usam o mesmo caderno. No iPhone, em outro navegador ou no computador o caderno é outro, a não ser com a nuvem ligada.

## Quando começa outra safra

Cada safra tem a sua conta. O que falta pagar ou receber e as sacas guardadas da safra anterior continuam aparecendo, com o nome dela, até serem resolvidos. O pagamento entra na conta da safra em que o serviço foi feito. Vale que sobrou pode ser descontado na safra nova.

## Recibo para a declaração

O recibo traz número, nome e CPF de quem paga e de quem recebe, cidade, serviço, dias, valor por extenso, data, forma de pagamento e lugar para as duas assinaturas. O app avisa quando falta algum dado.

- A Receita aceita recibo como prova de despesa rural se ele identificar quem recebeu, o valor, a data e o destino do dinheiro ([IN SRF 83/2001, arts. 10 e 22](https://www.normasbrasil.com.br/norma/instrucao-normativa-83-2001_74468.html), e [manual da atividade rural](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/arquivos/irpf-atividade-rural.pdf)).
- O total é por ano e pela data do pagamento. Vale em dinheiro conta no dia em que foi entregue.
- O papel precisa ser assinado e guardado. O PDF sozinho não prova que a pessoa recebeu.
- Para empregado, inclusive safrista, o recibo não substitui eSocial, INSS e FGTS ([cartilha do Ministério do Trabalho](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/trabalho-sustentavel/cartilhas/digital-cartilha-formas-de-contratacao-no-meio-rural-mte.pdf/@@download/file)).

## Previsão de chuva

Escolha a cidade na aba Clima. Só a cidade vai para o [Open-Meteo](https://open-meteo.com/), serviço grátis para uso não comercial. O app busca de novo a cada 3 horas.

## Ligar a nuvem da família (opcional)

Só é preciso para ver o mesmo caderno em mais de um aparelho ou navegador. Desligada, ela nem aparece no app. Faça uma vez só. Quem tem conta vê e muda tudo, inclusive os valores pagos.

1. Em [supabase.com](https://supabase.com/), crie um projeto novo só para a lavoura. Não use o de outro aplicativo.
2. Em Authentication, na parte de provedores de login, desligue "Allow new users to sign up".
3. Em Authentication > Users > Add user, crie uma conta para cada pessoa, com "Auto Confirm User" marcado.
4. No SQL Editor, cole e rode `nuvem/1-base.sql`. No fim aparece a lista de quem tem acesso; confira.
5. Copie a URL do projeto e a chave **publishable** para o `config.js`. Nunca use a "secret" nem a "service_role".
6. Aumente o número em `CACHE`, no `sw.js`, e publique.
7. No celular com o caderno mais completo, entre primeiro em Ajustes > Caderno da família. Depois entre nos outros.

Mais uma pessoa: crie a conta e rode o SQL de novo. Tirar alguém: apague a conta em Authentication > Users. Esqueceu a senha: troque por lá também.

Se duas pessoas mudarem a mesma anotação ao mesmo tempo, vale a última que chegar na nuvem. Os toques de +1 não se perdem, porque cada celular soma no seu.

## Regras usadas nas contas

| Regra | Valor inicial | De onde veio |
|---|---|---|
| Medida | 60 litros | Aegro, CNA/Campo Futuro |
| Litros da roça por saca de 60 kg | 480 | Estudos citam de 380 a 500; mude em Ajustes |
| Aviso de mínimo por dia (não muda o pagamento) | salário mínimo ÷ 26 | A garantia vem da cartilha Faemg/Senar; dividir por 26 é escolha do app |
| Salário mínimo | R$ 1.743 | Valor de 2027; em 2026 é R$ 1.621 |
| Desconto de moradia e alimentação | até 20% e 25% do mínimo | Lei 5.889/73 |
| Prazo do pagamento | quinto dia útil do mês seguinte | Cartilha Faemg/Senar; feriados não são descontados |
| Funrural e Senar | 1,63% | Produtor pessoa física em 2026; segurado especial, 1,5% |

O app não calcula INSS, FGTS, férias, 13º nem horas extras. Confirme esses pontos com o contador ou o sindicato rural.

## Para quem for mexer no código

Sem instalação e sem dependências. As contas ficam em `dados.js`, o PDF em `recibo.js`, a nuvem em `nuvem.js` e as telas em `app.js`.

    node --test testes.js
    python -m http.server 8347

Ao mudar um arquivo publicado, aumente o número em `CACHE`, no `sw.js`.
