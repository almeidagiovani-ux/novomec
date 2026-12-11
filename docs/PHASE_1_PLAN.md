# Fundação local da Novomec

O [blueprint](PRODUCT_BLUEPRINT.md) e o [roadmap](ROADMAP.md) delimitam a implementação.

- Preparar PostgreSQL portátil 17.12-3 verificado por SHA-256, com cluster local, papel de aplicação e bancos de desenvolvimento, demonstração e teste. Exercitar setup, parada e reinício.
- Criar o monólito Next.js com Tailwind, TypeScript e ferramentas de verificação. Manter configuração e arquivos de dados fora do Git.
- Modelar usuários, identidades e sessões com Drizzle. Provar migração vazia e repetição do seed.
- Integrar Google por Auth.js e usar sessão revogável no banco. Provar proteção de rotas, saída e revogação.
- Isolar demonstração por ambiente, origem local, marca do banco e conta fictícia. Provar que a produção não permite seu uso.
- Verificar na aplicação a navegação e os fluxos em duas configurações no Windows. Rodar lint, tipos, testes e build. Informar separadamente a situação do OAuth real.
