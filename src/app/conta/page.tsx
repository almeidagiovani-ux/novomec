import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { buildWorkerHeadline } from "@/domain/profile-rules";
import { readProfileForUser } from "@/server/profile";

export default async function Account({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const data = await readProfileForUser(session.user.id);
  if (!data || (data.demo && (process.env.NODE_ENV !== "development" || process.env.DEMO_MODE !== "true"))) redirect("/entrar");
  if (data.missing.length) redirect("/conta/perfil");
  const { salvo } = await searchParams;
  const workerFunctions = data.functions.filter((item) => item.selected).map((item) => ({ name: item.name, level: item.level, active: item.selected }));
  const headline = buildWorkerHeadline({
    functions: workerFunctions,
    availabilityWindows: data.availabilityWindows.map((window) => ({
      weekday: window.weekday,
      startTime: window.startsAt,
      endTime: window.endsAt,
      endsNextDay: window.endsNextDay,
    })),
    neighborhood: data.profile?.neighborhood ?? "",
  });

  return <section className="panel">
    {data.demo && <p className="local">Demonstração local</p>}
    {salvo && <p className="success" role="status">Perfil salvo.</p>}
    <h1>{data.profile?.displayName ?? "Sua conta"}</h1>
    <div className="mode-list">
      {data.worker && <span>Quero trabalhar</span>}
      {data.hirer && <span>Quero contratar</span>}
    </div>
    <p>{data.profile?.city} · {data.profile?.neighborhood}</p>
    {data.worker && <>
      <h2>Seu perfil profissional</h2>
      <p>{headline}</p>
      {workerFunctions.length > 1 && <p>Outras funções: {workerFunctions.slice(1).map((item) => item.name).join(", ")}</p>}
    </>}
    {data.hirer && data.establishment && <p>Estabelecimento: {data.establishment.name} · {data.establishment.city}</p>}
    {data.profile?.bio && <p>{data.profile.bio}</p>}
    <nav className="actions" aria-label="Ações da conta">
      {data.worker && <>
        <Link className="action" href="/vagas">Encontrar vagas</Link>
        <Link className="action" href="/vagas/interesses">Minhas candidaturas</Link>
      </>}
      {data.hirer && <>
        <Link className="action" href="/profissionais">Ver profissionais indicados</Link>
        <Link className="action" href="/vagas/nova">Publicar uma vaga</Link>
        <Link className="action" href="/vagas/minhas">Gerenciar publicações</Link>
      </>}
      {(data.worker || data.hirer) && <Link className="action" href="/compromissos">Compromissos</Link>}
      {(data.worker || data.hirer) && <Link className="action" href="/conversas">Conversas</Link>}
      {(data.worker || data.hirer) && <Link className="action" href="/avisos">Avisos</Link>}
    </nav>
    <div className="actions"><Link className="action" href="/conta/perfil">Editar perfil</Link>
    <form action={async () => {
      "use server";
      await signOut({ redirectTo: "/entrar" });
    }}><button className="action" type="submit">Sair</button></form></div>
  </section>;
}
