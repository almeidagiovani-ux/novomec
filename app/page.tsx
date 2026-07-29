import { ArrowRight, CircleGauge, Database, ScanSearch } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";

const pillars = [
  {
    icon: ScanSearch,
    label: "Identificação",
    text: "O veículo certo, sem depender de memória.",
  },
  {
    icon: Database,
    label: "Aplicação",
    text: "Catálogos consolidados em uma única consulta.",
  },
  {
    icon: CircleGauge,
    label: "Decisão",
    text: "Óleo e filtros apresentados com contexto.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="relative isolate h-[clamp(30rem,calc(100svh-8rem),45rem)] min-h-0 overflow-hidden border-b border-border-subtle">
        <Image
          src="/images/novomec-oficina.png"
          alt="Mecânico consultando informações diante do motor de um veículo"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[64%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-black/55" aria-hidden="true" />

        <div className="relative mx-auto flex h-full w-full max-w-6xl items-center px-4 py-12 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <p className="mb-5 text-xs font-bold uppercase text-primary">
              Conhecimento de oficina
            </p>
            <h1
              className="font-brand text-5xl leading-none text-foreground sm:text-7xl"
              aria-label="Novomec"
            >
              <span>Novo</span>
              <span className="text-primary">mec</span>
            </h1>
            <p className="mt-6 max-w-lg text-xl font-medium leading-relaxed text-foreground sm:text-2xl">
              Informação técnica para quem conhece o valor de fazer o trabalho
              direito.
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-foreground/70 sm:text-base">
              Veículo, filtros e óleo. Cada consulta com contexto.
            </p>

            <div className="mt-8 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link href="/login">
                  Entrar na oficina
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/cadastro">Criar oficina</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-border-subtle bg-background">
        <div className="mx-auto grid w-full max-w-6xl divide-y divide-border-subtle px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
          {pillars.map(({ icon: Icon, label, text }) => (
            <div
              className="flex min-h-36 items-start gap-4 py-7 sm:px-6 sm:first:pl-0 sm:last:pr-0"
              key={label}
            >
              <Icon
                className="mt-0.5 size-5 shrink-0 text-technical"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-foreground">{label}</h2>
                <p className="mt-2 max-w-60 text-sm leading-relaxed text-muted-foreground">
                  {text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-sidebar">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-16 sm:px-6 lg:px-8">
          <p className="max-w-2xl text-2xl font-medium leading-relaxed text-foreground sm:text-3xl">
            No fim, o que importa é simples: reconhecer o carro, conferir a
            aplicação e seguir o serviço com confiança.
          </p>
          <p className="text-sm text-muted-foreground">
            Novomec. Feito perto da oficina.
          </p>
        </div>
      </section>
    </>
  );
}
