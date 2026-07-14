"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Alert variant="destructive">
        <TriangleAlert className="size-4" aria-hidden="true" />
        <AlertTitle>Algo deu errado</AlertTitle>
        <AlertDescription>
          Não foi possível concluir a operação. Tente novamente.
        </AlertDescription>
      </Alert>
      <Button type="button" variant="secondary" onClick={reset} className="self-start">
        Tentar novamente
      </Button>
    </div>
  );
}
