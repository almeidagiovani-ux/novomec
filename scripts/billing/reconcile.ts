import { controlDb } from "../../lib/control-db";
import { reconcilePendingBilling } from "../../features/billing/reconciliation.service";

async function main() {
  const results = await reconcilePendingBilling();
  for (const result of results) {
    console.log(
      `${result.tenantId}: ${result.status} (${result.operational ? "acesso liberado" : "acesso restrito"})`,
    );
  }
  console.log(`${results.length} assinatura(s) reconciliada(s).`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await controlDb.$disconnect();
  });
