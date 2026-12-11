"use client";

import { useActionState, useRef, useState, type KeyboardEvent } from "react";
import type { readProfileForUser } from "@/server/profile";
import { CategoryIcon } from "@/app/_components/category-icon";
import {
  profileFunctionCategories,
  profileFunctions,
  type ProfileFunctionIcon,
} from "@/domain/profile-functions";
import { updateFunctionLevel, updateFunctionSelection } from "@/domain/profile-form-state";
import { accountModeOf, type AccountMode } from "@/domain/login-modes";
import { lookupCepAction, saveProfileAction } from "./actions";
import type { ProfileFormState } from "./actions";

type ProfileData = NonNullable<Awaited<ReturnType<typeof readProfileForUser>>>;
type ProfileTab = "basicos" | "contratado" | "contratante";
type AddressValue = { postalCode: string; street: string; streetNumber: string; complement: string; neighborhood: string; city: string; state: string };

const weekdays = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const initialProfileFormState: ProfileFormState = { errors: {} };
const tabs: { id: ProfileTab; label: string; hint: string }[] = [
  { id: "basicos", label: "Dados básicos", hint: "Conta e endereço" },
  { id: "contratado", label: "Contratado", hint: "Funções e horários" },
  { id: "contratante", label: "Contratante", hint: "Estabelecimento" },
];
const fieldTab: Record<string, ProfileTab> = {
  account: "basicos", modes: "basicos", displayName: "basicos", city: "basicos", neighborhood: "basicos",
  postalCode: "basicos", street: "basicos", streetNumber: "basicos", address: "basicos", bio: "basicos",
  functions: "contratado", availabilityWindows: "contratado", availabilityExceptions: "contratado",
  establishmentName: "contratante", establishmentLocation: "contratante", establishmentPostalCode: "contratante",
  establishmentStreet: "contratante", establishmentStreetNumber: "contratante", establishmentNeighborhood: "contratante",
};

function formatCep(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

function AddressFields({
  initial,
  prefix = "",
  required,
  errors,
  label,
}: {
  initial: AddressValue;
  prefix?: "" | "establishment";
  required: boolean;
  errors: Record<string, string>;
  label: string;
}) {
  const [address, setAddress] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const names = prefix ? {
    postalCode: "establishmentPostalCode", street: "establishmentStreet", streetNumber: "establishmentStreetNumber",
    complement: "establishmentComplement", neighborhood: "establishmentNeighborhood", city: "establishmentCity", state: "establishmentState",
  } : {
    postalCode: "postalCode", street: "street", streetNumber: "streetNumber", complement: "complement",
    neighborhood: "neighborhood", city: "city", state: "state",
  };

  async function validateCep() {
    setLoading(true);
    setMessage("");
    const result = await lookupCepAction(address.postalCode);
    setLoading(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAddress((current) => ({
      ...current,
      ...result.address,
      street: result.address.street || current.street,
      complement: result.address.complement || current.complement,
      neighborhood: result.address.neighborhood || current.neighborhood,
    }));
    setMessage("CEP validado. Confira os dados e complete o número.");
  }

  const error = (key: keyof typeof names) => errors[names[key]] && <span id={`${names[key]}-error`} className="field-error" role="alert">{errors[names[key]]}</span>;
  const update = (key: keyof AddressValue, value: string) => {
    setAddress((current) => ({ ...current, [key]: value }));
    if (key === "postalCode") setMessage("");
  };

  return <fieldset className="address-fieldset">
    <legend>{label}</legend>
    <p className="address-privacy">O endereço completo fica privado. No perfil público, aparecem apenas cidade e bairro.</p>
    <div className="cep-row">
      <label htmlFor={`${names.postalCode}-input`}>CEP
        <input id={`${names.postalCode}-input`} name={names.postalCode} inputMode="numeric" autoComplete="postal-code" maxLength={9} required={required} value={formatCep(address.postalCode)} aria-invalid={Boolean(errors[names.postalCode])} aria-describedby={errors[names.postalCode] ? `${names.postalCode}-error` : undefined} onChange={(event) => update("postalCode", event.currentTarget.value)} />
        {error("postalCode")}
      </label>
      <button className="cep-lookup" type="button" onClick={validateCep} disabled={loading}>
        {loading ? "Validando…" : "Validar e preencher"}
      </button>
    </div>
    {message && <p className={`cep-message${message.startsWith("CEP validado") ? " is-success" : ""}`} role="status">{message}</p>}
    <div className="address-street-grid">
      <div className="address-fields-row address-fields-row-street">
        <label htmlFor={`${names.street}-input`}>Rua ou avenida
          <input id={`${names.street}-input`} name={names.street} autoComplete="address-line1" maxLength={140} required={required} value={address.street} aria-invalid={Boolean(errors[names.street])} aria-describedby={errors[names.street] ? `${names.street}-error` : undefined} onChange={(event) => update("street", event.currentTarget.value)} />
          {error("street")}
        </label>
        <label htmlFor={`${names.streetNumber}-input`}>Número
          <input id={`${names.streetNumber}-input`} name={names.streetNumber} autoComplete="address-line2" maxLength={20} required={required} value={address.streetNumber} aria-invalid={Boolean(errors[names.streetNumber])} aria-describedby={errors[names.streetNumber] ? `${names.streetNumber}-error` : undefined} onChange={(event) => update("streetNumber", event.currentTarget.value)} />
          {error("streetNumber")}
        </label>
        <label htmlFor={`${names.complement}-input`}>Complemento <span>(opcional)</span>
          <input id={`${names.complement}-input`} name={names.complement} maxLength={80} value={address.complement} onChange={(event) => update("complement", event.currentTarget.value)} />
        </label>
      </div>
      <div className="address-fields-row address-fields-row-location">
        <label htmlFor={`${names.neighborhood}-input`}>Bairro
          <input id={`${names.neighborhood}-input`} name={names.neighborhood} autoComplete="address-level3" maxLength={80} required={required} value={address.neighborhood} aria-invalid={Boolean(errors[names.neighborhood])} aria-describedby={errors[names.neighborhood] ? `${names.neighborhood}-error` : undefined} onChange={(event) => update("neighborhood", event.currentTarget.value)} />
          {error("neighborhood")}
        </label>
        <label htmlFor={`${names.city}-input`}>Cidade
          <input id={`${names.city}-input`} name={names.city} autoComplete="address-level2" maxLength={80} required value={address.city} aria-invalid={Boolean(errors[names.city])} onChange={(event) => update("city", event.currentTarget.value)} />
          {error("city")}
        </label>
        <label htmlFor={`${names.state}-input`}>UF
          <input id={`${names.state}-input`} name={names.state} autoComplete="address-level1" maxLength={2} minLength={2} required value={address.state} aria-invalid={Boolean(errors[names.state])} onChange={(event) => update("state", event.currentTarget.value.toUpperCase())} />
        </label>
      </div>
    </div>
  </fieldset>;
}

export function ProfileForm({ data }: { data: ProfileData }) {
  const [state, formAction, pending] = useActionState(saveProfileAction, initialProfileFormState);
  const formKey = JSON.stringify({ draft: state.draft ?? null, errors: state.errors });
  return <ProfileFormContent key={formKey} data={data} state={state} formAction={formAction} pending={pending} />;
}

function ProfileFormContent({
  data,
  state,
  formAction,
  pending,
}: {
  data: ProfileData;
  state: ProfileFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  const draft = state.draft;
  const [mode, setMode] = useState<AccountMode | null>(accountModeOf(draft ?? data));
  const worker = mode === "worker";
  const hirer = mode === "hirer";
  const initialFunctions = draft?.functions ?? data.functions.filter((item) => item.selected).map((item) => ({ slug: item.slug, level: item.level }));
  const [selectedFunctions, setSelectedFunctions] = useState(() => new Set(initialFunctions.map((item) => item.slug)));
  const [levels, setLevels] = useState<Record<string, string>>(() => Object.fromEntries(initialFunctions.map((item) => [item.slug, item.level])));
  const firstErrorTab = Object.keys(state.errors).map((key) => fieldTab[key]).find(Boolean);
  const [activeTab, setActiveTab] = useState<ProfileTab>(firstErrorTab ?? "basicos");
  const tablistRef = useRef<HTMLDivElement>(null);
  const isEditing = data.missing.length === 0;
  const error = (name: string) => state.errors[name] && <span className="field-error" role="alert">{state.errors[name]}</span>;

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = tabs.findIndex((tab) => tab.id === activeTab);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = tabs[next];
    setActiveTab(nextTab.id);
    tablistRef.current?.querySelector<HTMLButtonElement>(`#profile-tab-${nextTab.id}`)?.focus();
  }

  const catalogCategory = new Map(profileFunctions.map((item) => [item.slug, item.category]));
  const categories = profileFunctionCategories.map((category) => ({
    ...category,
    items: data.functions.filter((item) => item.active || item.selected).filter((item) => catalogCategory.get(item.slug) === category.key),
  })).filter((category) => category.items.length > 0);
  const uncategorized = data.functions.filter((item) => (item.active || item.selected) && !catalogCategory.has(item.slug));
  const groupedFunctions = [
    ...categories,
    ...(uncategorized.length ? [{ key: "outros", title: "Outras funções", icon: "operations" as ProfileFunctionIcon, items: uncategorized }] : []),
  ];
  const windows = draft?.availabilityWindows ?? data.availabilityWindows.map((item) => ({ weekday: item.weekday, startTime: item.startsAt, endTime: item.endsAt, endsNextDay: item.endsNextDay }));
  const exceptions = draft?.availabilityExceptions ?? data.availabilityExceptions.map((item) => ({ date: item.date, kind: item.kind, startTime: item.startsAt ?? "", endTime: item.endsAt ?? "", endsNextDay: item.endsNextDay }));
  const initialPersonalAddress: AddressValue = {
    postalCode: draft?.postalCode ?? data.profile?.postalCode ?? "",
    street: draft?.street ?? data.profile?.street ?? "",
    streetNumber: draft?.streetNumber ?? data.profile?.streetNumber ?? "",
    complement: draft?.complement ?? data.profile?.complement ?? "",
    neighborhood: draft?.neighborhood ?? data.profile?.neighborhood ?? "",
    city: draft?.city ?? data.profile?.city ?? "Limeira",
    state: draft?.state ?? data.profile?.state ?? "",
  };
  const initialBusinessAddress: AddressValue = {
    postalCode: draft?.establishmentPostalCode ?? data.establishment?.postalCode ?? "",
    street: draft?.establishmentStreet ?? data.establishment?.street ?? "",
    streetNumber: draft?.establishmentStreetNumber ?? data.establishment?.streetNumber ?? "",
    complement: draft?.establishmentComplement ?? data.establishment?.complement ?? "",
    neighborhood: draft?.establishmentNeighborhood ?? data.establishment?.neighborhood ?? "",
    city: draft?.establishmentCity ?? data.establishment?.city ?? data.profile?.city ?? "Limeira",
    state: draft?.establishmentState ?? data.establishment?.state ?? "",
  };

  return <form action={formAction} className="profile-form profile-setup" noValidate>
    {state.errors.account && <p className="form-error" role="alert">{state.errors.account}</p>}

    <div className="profile-tabs" role="tablist" aria-label="Configuração do perfil" ref={tablistRef} onKeyDown={handleTabKeyDown}>
      {tabs.map((tab) => <button
        className="profile-tab"
        id={`profile-tab-${tab.id}`}
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={activeTab === tab.id}
        aria-controls={`profile-panel-${tab.id}`}
        tabIndex={activeTab === tab.id ? 0 : -1}
        onClick={() => setActiveTab(tab.id)}
      >
        <span>{tab.label}</span><small>{tab.hint}</small>
      </button>)}
    </div>

    <section className="profile-tabpanel" id="profile-panel-basicos" role="tabpanel" aria-labelledby="profile-tab-basicos" hidden={activeTab !== "basicos"}>
      <header className="profile-section-heading">
        <span className="profile-eyebrow">Sua conta</span>
        <h2 tabIndex={-1}>Vamos deixar seu perfil completo</h2>
        <p>Escolha como pretende usar a Freela Limeira e informe seus dados principais.</p>
      </header>
      <fieldset className="mode-choice-fieldset" aria-describedby={state.errors.modes ? "profile-mode-help profile-mode-error" : "profile-mode-help"}>
        <legend>Como você quer participar?</legend>
        {state.errors.modes && <p id="profile-mode-error" className="form-error" role="alert">{state.errors.modes}</p>}
        <div className="mode-choice-grid">
          <label className="mode-choice"><input type="radio" name="mode" value="worker" checked={worker} onChange={() => setMode("worker")} required /><span><strong>Quero trabalhar</strong><small>Encontre oportunidades por função e disponibilidade.</small></span></label>
          <label className="mode-choice"><input type="radio" name="mode" value="hirer" checked={hirer} onChange={() => setMode("hirer")} /><span><strong>Quero contratar</strong><small>Apresente seu estabelecimento e organize o perfil.</small></span></label>
        </div>
        <p id="profile-mode-help">Só um modo fica ativo por vez. Ao salvar outra opção, os dados já cadastrados ficam guardados.</p>
      </fieldset>
      <fieldset>
        <legend>Seus dados básicos</legend>
        <label htmlFor="display-name">Nome de exibição
          <input id="display-name" name="displayName" autoComplete="name" maxLength={80} required aria-invalid={Boolean(state.errors.displayName)} defaultValue={draft?.displayName ?? data.profile?.displayName ?? data.accountName ?? ""} />
          {error("displayName")}
        </label>
        <AddressFields initial={initialPersonalAddress} required={!data.demo} errors={state.errors} label="Seu endereço" />
        <label htmlFor="profile-bio">Apresentação curta <span>(opcional, até 160 caracteres)</span>
          <textarea id="profile-bio" name="bio" maxLength={160} rows={3} aria-invalid={Boolean(state.errors.bio)} defaultValue={draft?.bio ?? data.profile?.bio ?? ""} />
          {error("bio")}
        </label>
      </fieldset>
    </section>

    <section className="profile-tabpanel" id="profile-panel-contratado" role="tabpanel" aria-labelledby="profile-tab-contratado" hidden={activeTab !== "contratado"}>
      <header className="profile-section-heading">
        <span className="profile-eyebrow">Perfil de profissional</span>
        <h2 tabIndex={-1}>Conte o que você sabe fazer</h2>
        <p>Marque as funções que combinam com sua experiência. Em cada uma, escolha seu nível.</p>
      </header>
      {!worker ? <div className="profile-mode-notice"><strong>Perfil de trabalho</strong><p>Escolha “Quero trabalhar” em Dados básicos para configurar suas funções e horários.</p></div> : <>
        {state.errors.functions && <p className="field-error" role="alert">{state.errors.functions}</p>}
        <div className="function-category-grid">
          {groupedFunctions.map((category) => <section className="function-category" key={category.key} aria-labelledby={`function-category-${category.key}`}>
            <header className="function-category-heading">
              <span className="function-category-icon"><CategoryIcon name={category.icon} /></span>
              <div><h3 id={`function-category-${category.key}`}>{category.title}</h3><p>{category.items.filter((item) => selectedFunctions.has(item.slug)).length} selecionadas</p></div>
            </header>
            <div className="function-option-grid">
              {category.items.map((item) => {
                const selected = selectedFunctions.has(item.slug);
                if (!item.active && item.selected) return <div className="function-unavailable" key={item.slug}><strong>{item.name}</strong><span>Indisponível no catálogo atual. Seu vínculo anterior continua preservado.</span></div>;
                return <div className={`function-option${selected ? " is-selected" : ""}`} key={item.slug}>
                  <label className="function-check" htmlFor={`function-selected-${item.slug}`}>
                    <input id={`function-selected-${item.slug}`} type="checkbox" name={`function-selected-${item.slug}`} checked={selected} onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setSelectedFunctions((current) => updateFunctionSelection(current, item.slug, checked));
                    }} />
                    <span>{item.name}</span>
                  </label>
                  {selected && <label className="function-level" htmlFor={`function-level-${item.slug}`}>Nível de experiência
                    <select id={`function-level-${item.slug}`} name={`function-${item.slug}`} required value={levels[item.slug] ?? item.level ?? "iniciante"} onChange={(event) => {
                      const level = event.currentTarget.value;
                      setLevels((current) => updateFunctionLevel(current, item.slug, level));
                    }}>
                      <option value="iniciante">Iniciante</option>
                      <option value="intermediario">Intermediário</option>
                      <option value="experiente">Experiente</option>
                    </select>
                  </label>}
                </div>;
              })}
            </div>
          </section>)}
        </div>

        <fieldset className="availability-fieldset">
          <legend>Quando você pode trabalhar?</legend>
          <p>Cadastre um ou mais horários semanais. Um turno também pode terminar no dia seguinte.</p>
          {state.errors.availabilityWindows && <span className="field-error" role="alert">{state.errors.availabilityWindows}</span>}
          <div className="availability-list">
            {[...windows, ...Array.from({ length: 3 }, () => null)].map((window, index) => <div className="availability-row" key={index}>
              <label>Dia<select name="availabilityWeekday" defaultValue={window?.weekday ?? ""}>
                <option value="">Adicionar intervalo</option>
                {weekdays.map((label, weekday) => <option value={weekday} key={weekday}>{label}</option>)}
              </select></label>
              <label>De<input type="time" name="availabilityStart" defaultValue={window?.startTime ?? ""} /></label>
              <label>Até<input type="time" name="availabilityEnd" defaultValue={window?.endTime ?? ""} /></label>
              <label>Fim do horário<select name="availabilityEndsNextDay" defaultValue={window?.endsNextDay ? "true" : "false"}><option value="false">No mesmo dia</option><option value="true">No dia seguinte</option></select></label>
              {window && <label className="check-row"><input type="checkbox" name="removeAvailabilityWindow" value={index} /> Remover este horário</label>}
            </div>)}
          </div>
        </fieldset>
        <fieldset className="availability-fieldset">
          <legend>Exceções de disponibilidade <span>(opcional)</span></legend>
          <p>Inclua datas em que sua rotina muda; uma exceção substitui o horário semanal daquele dia.</p>
          {state.errors.availabilityExceptions && <span className="field-error" role="alert">{state.errors.availabilityExceptions}</span>}
          {[...exceptions, ...Array.from({ length: 2 }, () => null)].map((exception, index) => <div className="availability-row exception-row" key={index}>
            <label>Data<input type="date" name="exceptionDate" defaultValue={exception?.date ?? ""} /></label>
            <label>Tipo<select name="exceptionKind" defaultValue={exception?.kind ?? "indisponivel"}><option value="indisponivel">Indisponível</option><option value="disponivel">Disponível em outro horário</option></select></label>
            <label>De<input type="time" name="exceptionStart" defaultValue={exception?.startTime ?? ""} /></label>
            <label>Até<input type="time" name="exceptionEnd" defaultValue={exception?.endTime ?? ""} /></label>
            <label>Fim do horário<select name="exceptionEndsNextDay" defaultValue={exception?.endsNextDay ? "true" : "false"}><option value="false">No mesmo dia</option><option value="true">No dia seguinte</option></select></label>
            {exception && <label className="check-row"><input type="checkbox" name="removeException" value={index} /> Remover esta exceção</label>}
          </div>)}
        </fieldset>
      </>}
    </section>

    <section className="profile-tabpanel" id="profile-panel-contratante" role="tabpanel" aria-labelledby="profile-tab-contratante" hidden={activeTab !== "contratante"}>
      <header className="profile-section-heading">
        <span className="profile-eyebrow">Perfil de estabelecimento</span>
        <h2 tabIndex={-1}>Apresente onde você contrata</h2>
        <p>Organize os dados do seu negócio para que profissionais reconheçam o estabelecimento.</p>
      </header>
      {!hirer ? <div className="profile-mode-notice"><strong>Perfil de contratação</strong><p>Escolha “Quero contratar” em Dados básicos para configurar seu estabelecimento.</p></div> : <fieldset>
        <legend>Dados do estabelecimento</legend>
        {state.errors.establishmentName && <span className="field-error" role="alert">{state.errors.establishmentName}</span>}
        <label htmlFor="establishment-name">Nome do estabelecimento
          <input id="establishment-name" name="establishmentName" maxLength={100} required aria-invalid={Boolean(state.errors.establishmentName)} defaultValue={draft?.establishmentName ?? data.establishment?.name ?? ""} />
          {error("establishmentName")}
        </label>
        <AddressFields prefix="establishment" initial={initialBusinessAddress} required={!data.demo && hirer} errors={state.errors} label="Endereço do estabelecimento" />
        {state.errors.establishmentLocation && <span className="field-error" role="alert">{state.errors.establishmentLocation}</span>}
      </fieldset>}
    </section>

    <footer className="profile-form-footer">
      <p>{data.missing.length ? `${data.missing.length} ${data.missing.length === 1 ? "item pendente" : "itens pendentes"} no perfil` : "Perfil atualizado"}</p>
      <button className="action" type="submit" disabled={pending}>{pending ? "Salvando…" : isEditing ? "Salvar alterações" : "Concluir perfil"}<span aria-hidden="true">→</span></button>
    </footer>
  </form>;
}
