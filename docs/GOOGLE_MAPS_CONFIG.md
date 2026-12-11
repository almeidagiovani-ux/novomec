# Google Maps — configuração pendente de autorização

O código da tela `/vagas/mapa` está preparado para carregar a Maps JavaScript API somente depois do clique em **Carregar Google Maps**. Sem os dois valores de configuração, a aplicação não injeta o script do Google, não faz requisições ao serviço e mostra uma lista útil das vagas abertas. Não há imagem, mapa de exemplo ou marcador fictício.

## Dados geográficos e consentimento

- O ponto vem das coordenadas do **estabelecimento comercial** informadas pelo contratante na publicação da vaga.
- Latitude e longitude são opcionais, precisam ser preenchidas juntas e passam por validação numérica (`-90..90` e `-180..180`).
- Coordenadas só são aceitas se o contratante marcar **Autorizar a localização comercial desta vaga no mapa**. A validação rejeita par incompleto ou coordenada sem consentimento; a restrição do banco impede coordenadas sem endereço comercial autorizado e pares incompletos.
- A tela usa somente vagas de contas não demonstrativas e somente registros com autorização e coordenadas válidas. Nunca lê endereço, bairro ou coordenadas do perfil residencial do trabalhador.
- A rua e o número completos não são enviados ao componente do mapa. Ele recebe apenas o ponto autorizado, estabelecimento, cidade/bairro, vagas abertas e contagem de publicações.
- A aplicação não usa GPS do visitante nem serviço de geocodificação. O mapa começa centrado em Limeira.

## Configuração futura pelo responsável

1. O responsável decide qual caminho autoriza: **Maps Demo Key**, que a documentação atual descreve como sem custo e para prototipagem, sem projeto/billing; ou chave padrão, que requer projeto Google Cloud com cobrança habilitada. A Demo Key exige conta Google pessoal e não é para produção. Esta entrega não cria conta, projeto ou chave.
2. Para Advanced Markers, usar `DEMO_MAP_ID` no protótipo, ou criar um Map ID JavaScript no projeto do responsável. Habilitar Maps JavaScript API somente após a autorização correspondente. Não ativar cobrança automaticamente.
3. Usar uma chave separada para este aplicativo. A chave da Maps JavaScript API aparecerá nas requisições do navegador por natureza; ela não é um segredo OAuth. Restringir por **HTTP referrer** (primeiro `127.0.0.1:3000/*` e depois apenas o domínio aprovado) e limitar às APIs necessárias. Consultar o uso e os termos antes de qualquer mudança de faturamento.
4. Preencher somente no arquivo local ignorado pelo Git, `.env.local`:

   ```dotenv
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
   NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=
   ```

   Não colocar valores no chat, em capturas, testes, seeds ou commits. Reiniciar o servidor local para carregar as variáveis.
5. O revisor deve abrir `/vagas/mapa`, acionar **Carregar Google Maps** e verificar os erros de autorização/console, marcadores e sincronização da seleção com a lista. Linhas do modo `/dev/demo` são excluídas dos marcadores. `/dev/mapa-fixture` usa somente dados em memória; quando chave e Map ID existem, prepara os marcadores reais e ainda aguarda clique explícito para carregar o Google. Sem configuração, fica na lista e não simula o provedor. Não usar conta ou endereço real.
6. Ao terminar o reteste, remover a configuração local ou manter a chave estritamente restrita; não publicar enquanto o responsável não autorizar.

Estado em 10/12/2026: o WALL-E autorizou e validou uma Demo Key sem custo em prévia loopback isolada, com Map ID demonstrativo e dados fictícios. Confirmou cartografia, marcadores, sincronização com a lista e filtro mobile; o processo temporário foi encerrado. Não há chave/Map ID persistentes nesta prévia, autorização de produção ou cobrança. Assim, a integração local de demonstração foi validada; configuração de produção exige decisão separada. Referências oficiais: [Demo Key e chave padrão](https://developers.google.com/maps/documentation/javascript/get-api-key), [uso e cobrança](https://developers.google.com/maps/documentation/javascript/usage-and-billing), [segurança de chaves](https://developers.google.com/maps/api-security-best-practices), [carregamento dinâmico](https://developers.google.com/maps/documentation/javascript/load-maps-js-api), [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/migration).

## Comportamento da tela

- “Vagas abertas agora” e “Costumam contratar” são opções independentes e podem coexistir no mesmo local.
- Um contratante recorrente exige três vagas distintas na janela móvel inclusiva de 90 dias. A camada aberta exige vaga com status aberta e prazo vigente.
- As duas camadas e a lista sincronizada são produzidas pela mesma projeção de dados. Marcadores têm rótulos textuais, além de cor, e selecioná-los sincroniza o estabelecimento na lista.
- Sem configuração, os controles continuam operáveis como grupos independentes da lista: **Vagas abertas agora**, **Costumam contratar** ou ambos. Desligar os dois exibe um estado vazio claro. As vagas abertas sem coordenadas comerciais autorizadas permanecem em uma seção de lista separada.
- A fixture local mostra somente “presente”/“ausente” para chave e Map ID; nunca escreve os valores no HTML explicativo nem nos logs do verificador. A rota é protegida pela política de demonstração local e não consulta nem grava o banco.
- Se a API falhar depois de ser solicitada pelo usuário, a lista permanece visível com uma mensagem de recuperação.
