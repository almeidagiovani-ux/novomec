import assert from "node:assert/strict";

const origin = process.argv[2] ?? "http://127.0.0.1:3000";
const request = async (path) => {
  const response = await fetch(new URL(path, origin), { redirect: "manual" });
  assert.equal(response.status, 200, `${path} deve responder HTTP 200`);
  const html = await response.text();
  assert.ok(!html.includes("maps.googleapis.com/maps/api/js"), `${path} não pode carregar o serviço Google neste teste`);
  assert.ok(!html.includes("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY="), `${path} não pode revelar configuração de chave`);
  return html;
};

const home = await request("/");
assert.ok(home.includes("Freela Limeira") || home.includes("Entre agora"), "a prévia deve continuar atendendo na landing");

const noConfig = await request("/vagas/mapa");
assert.ok(noConfig.includes("descoberta no mapa"), "a rota deve identificar a tela do mapa");
assert.ok(noConfig.includes("Google Maps ainda não está configurado"), "a prévia sem chave deve explicar a ausência do mapa real");
assert.ok(noConfig.includes("Grupos da lista"), "sem Google, os controles devem estar rotulados como grupos da lista");
assert.ok(noConfig.includes('name="open"') && noConfig.includes('name="frequent"'), "os dois grupos continuam filtráveis sem credenciais");
assert.ok(!/<fieldset[^>]*disabled|<input[^>]*name="(?:open|frequent)"[^>]*disabled/.test(noConfig), "os controles de grupo não devem ser desabilitados no fallback");
assert.ok(noConfig.includes("Locais por tipo de sinal"), "o fallback precisa separar os sinais em lista acessível");
assert.ok(noConfig.includes("Vagas abertas sem marcador no mapa") || noConfig.includes("Abrir lista completa e paginação"), "o fallback explica a continuidade da lista sem ponto público");
console.log("OK /vagas/mapa: grupos operáveis na lista local, sem chamada ao Google.");

for (const [query, expected, absent] of [
  ["?layers=1&open=1&frequent=0", "fallback-open-heading", "fallback-frequent-heading"],
  ["?layers=1&open=0&frequent=1", "fallback-frequent-heading", "fallback-open-heading"],
  ["?layers=1&open=0&frequent=0", "Nenhuma camada selecionada", "fallback-open-heading"],
]) {
  const html = await request(`/vagas/mapa${query}`);
  assert.ok(html.includes(expected), `${query} deve ativar o estado esperado ${expected}`);
  assert.ok(!html.includes(absent), `${query} não deve renderizar a camada desligada ${absent}`);
}
console.log("OK /vagas/mapa: cada grupo pode ser ativado e desativado por separado; ambos desligados têm estado claro.");

const fixture = await fetch(new URL("/dev/mapa-fixture", origin), { redirect: "manual" });
if (fixture.status === 200) {
  const initial = await fixture.text();
  assert.ok(initial.includes("somente dados fictícios"), "a fixture deve estar claramente identificada como fictícia");
  assert.ok(initial.includes("Nenhum registro é gravado no banco"), "a fixture deve declarar que não persiste dados");
  assert.ok(initial.includes("Café do Largo · QA") && initial.includes("Cozinha da Praça · QA") && initial.includes("Bistrô Amarelo · QA"), "a fixture deve cobrir grupo aberto, recorrente e sobreposto");
  assert.ok(initial.includes("Vagas abertas sem marcador no mapa") && initial.includes("Sem localização comercial autorizada"), "a fixture deve cobrir vaga sem ponto autorizado");
  assert.ok(!initial.includes("Endereço fictício de QA") && !/22\.5601|-47\.4001|22\.5611|-47\.4011/.test(initial), "a fixture não deve renderizar endereço ou coordenadas internas");
  assert.ok(!initial.includes("Invalid Date"), "as datas da fixture precisam ser apresentadas em formato válido");
  const visibleFixtureText = initial.replace(/<!--.*?-->/g, " ").replace(/<[^>]*>/g, " ");
  const configStatus = visibleFixtureText.match(/Chave Maps:\s*(presente|ausente)\s*·\s*Map ID:\s*(presente|ausente)/);
  assert.ok(configStatus, "a fixture deve indicar somente presença/ausência da configuração");
  const hasMapConfig = configStatus[1] === "presente" && configStatus[2] === "presente";
  if (hasMapConfig) assert.ok(initial.includes("Carregar Google Maps"), "com configuração, o fixture só prepara o mapa para ação explícita");
  else assert.ok(initial.includes("Sem os dois valores"), "sem chave e Map ID, a fixture fica em lista e não simula o mapa");

  const openOnly = await request("/dev/mapa-fixture?layers=1&open=1&frequent=0");
  if (hasMapConfig) {
    assert.ok(openOnly.includes("Café do Largo · QA") && openOnly.includes("Bistrô Amarelo · QA"), "abertas inclui o local aberto e o que atende aos dois critérios");
    assert.ok(!openOnly.includes("Cozinha da Praça · QA"), "abertas não inclui o local só recorrente");
  } else {
    assert.ok(openOnly.includes("Café do Largo · QA") && openOnly.includes("Bistrô Amarelo · QA"), "abertas inclui o local aberto e o que atende aos dois critérios");
    assert.ok(!openOnly.includes("Cozinha da Praça · QA"), "abertas não inclui o local só recorrente");
  }

  const frequentOnly = await request("/dev/mapa-fixture?layers=1&open=0&frequent=1");
  assert.ok(frequentOnly.includes("Cozinha da Praça · QA") && frequentOnly.includes("Bistrô Amarelo · QA"), "recorrentes inclui o local frequente e o que atende aos dois critérios");
  assert.ok(!frequentOnly.includes("Café do Largo · QA"), "recorrentes não inclui o local somente aberto");

  const none = await request("/dev/mapa-fixture?layers=1&open=0&frequent=0");
  assert.ok(none.includes(hasMapConfig ? "Nenhum estabelecimento para esses filtros" : "Nenhuma camada selecionada"), "fixture sem camadas mostra estado vazio próprio");
  assert.ok(!none.includes("Vagas abertas sem marcador no mapa"), "desligar vagas abertas também oculta a seção sem localização");
  console.log(`OK configuração sem valores: chave ${configStatus[1]}, Map ID ${configStatus[2]}.`);
  console.log("OK /dev/mapa-fixture: aberta, recorrente, sobreposição, ponto ausente e nenhuma camada; sem banco ou chamada Google.");
} else {
  assert.equal(fixture.status, 404, "a rota de fixture só fica exposta no ambiente local de demonstração autorizado");
  console.log("SKIP /dev/mapa-fixture: a rota local está fechada (ative DEMO_MODE e banco demo local para habilitá-la).");
}

console.log("OK prévia HTTP: landing, filtros independentes e sem execução de navegador.");
