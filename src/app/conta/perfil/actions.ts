"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readAccountMode } from "@/domain/login-modes";
import { parseAvailabilityExceptions, parseAvailabilityWindows } from "@/domain/profile-rules";
import { lookupBrazilianCep, type BrazilianAddress } from "@/server/cep";
import { readProfileForUser, saveProfileForUser } from "@/server/profile";

type AddressDraft = {
  postalCode: string;
  street: string;
  streetNumber: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type ProfileFormState = { errors: Record<string, string>; draft?: {
  worker: boolean;
  hirer: boolean;
  displayName: string;
  city: string;
  neighborhood: string;
  postalCode: string;
  street: string;
  streetNumber: string;
  complement: string;
  state: string;
  bio: string;
  establishmentName: string;
  establishmentCity: string;
  establishmentNeighborhood: string;
  establishmentPostalCode: string;
  establishmentStreet: string;
  establishmentStreetNumber: string;
  establishmentComplement: string;
  establishmentState: string;
  functions: { slug: string; level: string }[];
  availabilityWindows: { weekday: number; startTime: string; endTime: string; endsNextDay: boolean }[];
  availabilityExceptions: { date: string; kind: string; startTime: string; endTime: string; endsNextDay: boolean }[];
} };

function stringValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function readAddress(formData: FormData, prefix = ""): AddressDraft {
  const field = (name: string) => stringValue(formData, prefix ? `${prefix}${name[0].toUpperCase()}${name.slice(1)}` : name);
  return {
    postalCode: field("postalCode"),
    street: field("street"),
    streetNumber: field("streetNumber"),
    complement: field("complement"),
    neighborhood: field("neighborhood"),
    city: field("city"),
    state: field("state").toUpperCase(),
  };
}

function resolveAddress(address: AddressDraft, resolved: BrazilianAddress): AddressDraft {
  return {
    postalCode: resolved.postalCode,
    street: address.street || resolved.street,
    streetNumber: address.streetNumber,
    complement: address.complement || resolved.complement,
    neighborhood: address.neighborhood || resolved.neighborhood,
    city: resolved.city,
    state: resolved.state,
  };
}

export async function lookupCepAction(value: string) {
  const session = await auth();
  if (!session?.user?.id) return { ok: false as const, message: "Entre novamente para validar o CEP." };
  return lookupBrazilianCep(value);
}

export async function saveProfileAction(_previousState: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { errors: { account: "Entre novamente para salvar o perfil." } };
  const current = await readProfileForUser(userId);
  if (!current) return { errors: { account: "Esta conta não pode salvar este perfil agora." } };

  const mode = readAccountMode(formData);
  const worker = mode ? mode === "worker" : current.worker;
  const hirer = mode ? mode === "hirer" : current.hirer;
  const functions = current.functions.filter((item) => item.active).flatMap((item) => {
    const selected = formData.get(`function-selected-${item.slug}`) === "on";
    const level = stringValue(formData, `function-${item.slug}`);
    return selected && level ? [{ slug: item.slug, level }] : [];
  });
  const personalAddress = readAddress(formData);
  const businessAddress = readAddress(formData, "establishment");
  const draft = {
    worker,
    hirer,
    displayName: stringValue(formData, "displayName"),
    city: personalAddress.city,
    neighborhood: personalAddress.neighborhood,
    postalCode: personalAddress.postalCode,
    street: personalAddress.street,
    streetNumber: personalAddress.streetNumber,
    complement: personalAddress.complement,
    state: personalAddress.state,
    bio: stringValue(formData, "bio"),
    establishmentName: stringValue(formData, "establishmentName"),
    establishmentCity: businessAddress.city,
    establishmentNeighborhood: businessAddress.neighborhood,
    establishmentPostalCode: businessAddress.postalCode,
    establishmentStreet: businessAddress.street,
    establishmentStreetNumber: businessAddress.streetNumber,
    establishmentComplement: businessAddress.complement,
    establishmentState: businessAddress.state,
    functions,
    availabilityWindows: parseAvailabilityWindows(formData),
    availabilityExceptions: parseAvailabilityExceptions(formData),
  };

  if (!mode) return { errors: { modes: "Escolha um único modo para continuar." }, draft };

  const errors: Record<string, string> = {};
  if (!current.demo) {
    const [personalResult, businessResult] = await Promise.all([
      lookupBrazilianCep(personalAddress.postalCode),
      hirer ? lookupBrazilianCep(businessAddress.postalCode) : Promise.resolve(null),
    ]);

    if (!personalResult.ok) errors.postalCode = personalResult.message;
    else {
      Object.assign(personalAddress, resolveAddress(personalAddress, personalResult.address));
      draft.city = personalAddress.city;
      draft.neighborhood = personalAddress.neighborhood;
      draft.postalCode = personalAddress.postalCode;
      draft.street = personalAddress.street;
      draft.complement = personalAddress.complement;
      draft.state = personalAddress.state;
      if (!personalAddress.street) errors.street = "Informe o nome da rua ou avenida.";
      if (!personalAddress.streetNumber) errors.streetNumber = "Informe o número do endereço.";
      if (!personalAddress.neighborhood) errors.neighborhood = "Informe o bairro do endereço.";
    }

    if (hirer && businessResult) {
      if (!businessResult.ok) errors.establishmentPostalCode = businessResult.message;
      else {
        Object.assign(businessAddress, resolveAddress(businessAddress, businessResult.address));
        draft.establishmentCity = businessAddress.city;
        draft.establishmentNeighborhood = businessAddress.neighborhood;
        draft.establishmentPostalCode = businessAddress.postalCode;
        draft.establishmentStreet = businessAddress.street;
        draft.establishmentComplement = businessAddress.complement;
        draft.establishmentState = businessAddress.state;
        if (!businessAddress.street) errors.establishmentStreet = "Informe o nome da rua ou avenida do estabelecimento.";
        if (!businessAddress.streetNumber) errors.establishmentStreetNumber = "Informe o número do estabelecimento.";
        if (!businessAddress.neighborhood) errors.establishmentNeighborhood = "Informe o bairro do estabelecimento.";
      }
    }
  }
  if (Object.keys(errors).length) return { errors, draft };

  const input = {
    ...draft,
    functions,
    availabilityWindows: draft.availabilityWindows,
    availabilityExceptions: draft.availabilityExceptions,
  };
  const result = await saveProfileForUser(userId, input);
  if (!result.ok) return { errors: result.errors, draft };
  redirect("/conta?salvo=1");
}
