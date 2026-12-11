import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { demoAllowed } from "@/server/demo-policy";

export default async function LocalDemoPage() {
  const requestHeaders = await headers();
  const host = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))?.split(",")[0]?.trim() ?? "";
  const protocol = (requestHeaders.get("x-forwarded-proto") ?? "http").split(",")[0]?.trim();
  if (!demoAllowed({
    development: process.env.NODE_ENV === "development",
    enabled: process.env.DEMO_MODE === "true",
    origin: host ? `${protocol}://${host}` : null,
    host,
    database: process.env.DATABASE_URL,
  })) notFound();

  return <section className="panel">
    <p className="local">Acesso local fictício</p>
    <h1>Escolha uma conta de demonstração</h1>
    <p>Estas contas usam somente dados de exemplo no PostgreSQL local. As publicações aparecem identificadas como demonstração e não são oportunidades reais.</p>
    <div className="actions">
      <form action="/api/demo" method="post"><input type="hidden" name="profile" value="demo-trabalhador" /><button className="action" type="submit">Entrar como trabalhadora</button></form>
      <form action="/api/demo" method="post"><input type="hidden" name="profile" value="demo-contratante" /><button className="action" type="submit">Entrar como contratante</button></form>
    </div>
    <p><Link href="/vagas">Voltar à lista de vagas</Link></p>
  </section>;
}
