export type BrazilianAddress = {
  postalCode: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type CepLookupResult =
  | { ok: true; address: BrazilianAddress }
  | { ok: false; message: string };

type ViaCepResponse = {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean;
};

export async function lookupBrazilianCep(value: string): Promise<CepLookupResult> {
  const digits = value.replace(/\D/g, "");
  if (!/^\d{8}$/.test(digits)) {
    return { ok: false, message: "Informe um CEP válido com oito números." };
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return { ok: false, message: "Não foi possível consultar o CEP agora. Tente novamente." };

    const result = await response.json() as ViaCepResponse;
    if (result.erro || !result.localidade || !result.uf) {
      return { ok: false, message: "Este CEP não foi encontrado. Confira os números e tente novamente." };
    }

    return {
      ok: true,
      address: {
        postalCode: (result.cep ?? digits).replace(/\D/g, ""),
        street: result.logradouro?.trim() ?? "",
        complement: result.complemento?.trim() ?? "",
        neighborhood: result.bairro?.trim() ?? "",
        city: result.localidade.trim(),
        state: result.uf.trim().toUpperCase(),
      },
    };
  } catch {
    return { ok: false, message: "A consulta do CEP está indisponível. Verifique sua conexão e tente novamente." };
  }
}
