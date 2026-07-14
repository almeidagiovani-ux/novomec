import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-12 text-center">
      <h2 className="text-2xl font-bold text-foreground">Página não encontrada</h2>
      <p className="text-muted-foreground">
        O endereço acessado não existe ou foi movido.
      </p>
      <Button asChild variant="secondary">
        <Link href="/">Voltar para a consulta</Link>
      </Button>
    </div>
  );
}
