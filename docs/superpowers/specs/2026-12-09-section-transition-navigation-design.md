# Menu full width fixo e alinhado às seções

## Intenção

Manter uma única navegação da landing page da Freela Limeira fixa no topo, com faixa de fundo em largura total, conteúdo centralizado e destaque atualizado conforme a pessoa percorre as seções.

## Objetivos

- Usar um único menu de topo, fixo, full width e com fundo claro sólido como o cabeçalho anterior.
- Manter marca, links e botão de acesso alinhados ao shell central de 70rem.
- Fazer “O que oferecemos”, “Categorias”, “Como funciona” e “Cadastre-se” pousarem sempre abaixo da altura real do menu.
- Atualizar `aria-current` de acordo com a seção cujo topo cruza a borda inferior do menu.
- Preservar rótulos, destinos, rotas e conteúdo existente.
- Manter tipografia em caixa alta e negrito, contorno/sombra discretos, destaque dourado, foco visível e layout móvel horizontalmente navegável.

## Fora do escopo

- Não duplicar menus ao início de cada seção.
- Não alterar cadastro, autenticação, backend nem conteúdo da landing page.
- Não abrir o navegador para revisão visual nem executar testes.

## Abordagens consideradas

1. **Menus repetidos em cada seção:** a barra anterior sai do ecrã e outra surge junto ao começo da seção seguinte. A pessoa escolheu manter uma única faixa que acompanha a rolagem, por isso esta abordagem não será usada.
2. **Uma faixa sticky compartilhada (escolhida):** a barra ocupa a largura inteira, permanece no topo e acompanha a seção ativa. Um offset comum nas âncoras impede que o cabeçalho esconda os títulos.

## Restrições e decisões

- O cabeçalho exterior ocupa toda a viewport; a grelha interna continua usando `.shell`.
- O menu segue a altura responsiva medida do cabeçalho usando `scroll-padding-top`, conforme o guia instalado do Next.js.
- A seção ativa é escolhida pela primeira linha de conteúdo abaixo do cabeçalho, em vez da proporção visível de cada seção.
- A faixa clara sólida garante contraste em cima das fotos e do fundo de doodles; o conteúdo da página mantém seu comportamento atual.
- Fazer revisão estática apenas, conforme preferência expressa; não usar o navegador nem executar testes.

## A cargo da implementação

Tornar o cabeçalho full width sem deslocar a grelha interna, medir a altura responsiva, alinhar todas as âncoras e sincronizar o link ativo com a seção atual.
