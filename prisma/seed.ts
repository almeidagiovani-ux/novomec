import { existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const tsxCli = path.resolve(root, "node_modules", "tsx", "dist", "cli.mjs");

function run(label: string, command: string, args: string[]) {
  process.stdout.write(`\n${label}\n`);
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`${label} falhou com codigo ${result.status ?? "desconhecido"}`);
  }
}

run("Importando base legada", process.execPath, [tsxCli, "scripts/migrate-legacy-data.ts"]);
run("Importando evidencias tecnicas", process.execPath, [
  tsxCli,
  "scripts/import-technical-evidence.ts",
]);
run("Importando catalogos de oleo", process.execPath, [tsxCli, "scripts/import-oil-catalogs.ts"]);
run("Importando catalogos de filtros", process.execPath, [
  tsxCli,
  "scripts/import-filter-catalogs.ts",
]);

const oilDirectory = path.resolve(root, "oleo");
const hasNationalFleet =
  existsSync(oilDirectory) &&
  readdirSync(oilDirectory).some(
    (file) => file.startsWith("I_Frota_por_UF_Municipio_Marca_e_Modelo_Ano_") && file.endsWith("_novo.TXT"),
  );
if (hasNationalFleet) {
  run("Importando frota nacional", process.platform === "win32" ? "python" : "python3", [
    "scripts/import-national-fleet.py",
  ]);
} else {
  process.stdout.write("\nFrota nacional: fonte local ausente, mantendo a tabela atual.\n");
}
