import { validateStripeCatalog } from "../../features/billing/catalog.service";

async function main() {
  const { product, price } = await validateStripeCatalog();
  console.log(
    `Catálogo válido: ${product.name} | ${price.unit_amount} ${price.currency.toUpperCase()} | ${price.recurring?.interval}`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
