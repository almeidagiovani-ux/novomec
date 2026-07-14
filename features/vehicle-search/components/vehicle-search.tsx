"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Search } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  normalizarPlaca,
  searchVehicleSchema,
  type SearchVehicleInput,
  type SearchVehicleValues,
} from "../schemas/search-vehicle.schema";
import type { ConsultaVeiculo } from "../types/vehicle";
import { VehicleSearchResult } from "./vehicle-search-result";

type LoadState =
  | { status: "idle" }
  | { status: "loading"; placa: string }
  | { status: "success"; data: ConsultaVeiculo }
  | { status: "error"; message: string };

export function VehicleSearch() {
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const form = useForm<SearchVehicleInput, unknown, SearchVehicleValues>({
    resolver: zodResolver(searchVehicleSchema),
    defaultValues: { placa: "" },
  });

  async function onSubmit(values: SearchVehicleValues) {
    setState({ status: "loading", placa: values.placa });

    try {
      const response = await fetch(`/api/consulta/${values.placa}`, {
        signal: AbortSignal.timeout(90000),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const erro =
          payload && typeof payload === "object" && "erro" in payload
            ? String(payload.erro)
            : "Nao foi possivel consultar esta placa.";
        setState({ status: "error", message: erro });
        return;
      }
      setState({ status: "success", data: payload as ConsultaVeiculo });
    } catch (error) {
      const isTimeout = error instanceof DOMException && error.name === "TimeoutError";
      setState({
        status: "error",
        message: isTimeout
          ? "A consulta demorou muito. Tente novamente."
          : "Servidor local indisponivel. Verifique se o app esta rodando.",
      });
    }
  }

  const isLoading = state.status === "loading";

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Card className="border-primary/20">
        <CardContent className="pt-6">
          <Form {...form}>
            <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(onSubmit)}>
              <FormField
                control={form.control}
                name="placa"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Placa do veiculo</FormLabel>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <FormControl>
                        <Input
                          {...field}
                          autoFocus
                          autoComplete="off"
                          disabled={isLoading}
                          maxLength={7}
                          placeholder="ABC1234 ou ABC1D23"
                          className="h-12 font-mono text-xl font-bold uppercase tracking-[0.18em]"
                          onChange={(event) => field.onChange(normalizarPlaca(event.target.value))}
                        />
                      </FormControl>
                      <Button type="submit" disabled={isLoading} size="lg" className="sm:w-auto">
                        {isLoading ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Search className="size-4" aria-hidden="true" />
                        )}
                        Consultar
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Formatos aceitos: antiga ABC1234 ou Mercosul ABC1D23.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </form>
          </Form>
        </CardContent>
      </Card>

      <div aria-live="polite">
        {state.status === "loading" ? (
          <Card>
            <CardContent className="flex items-center justify-center gap-3 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              Consultando placa {state.placa}...
            </CardContent>
          </Card>
        ) : null}

        {state.status === "error" ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>Consulta nao concluida</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        {state.status === "success" ? <VehicleSearchResult data={state.data} /> : null}
      </div>
    </div>
  );
}
