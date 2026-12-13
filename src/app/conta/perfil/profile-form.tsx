"use client";

import { useActionState, useId, useState } from "react";
import type { readProfileForUser } from "@/server/profile";
import { CategoryIcon } from "@/app/_components/category-icon";
import {
  profileFunctionCategories,
  profileFunctions,
  type ProfileFunctionIcon,
} from "@/domain/profile-functions";
import { updateFunctionLevel, updateFunctionSelection } from "@/domain/profile-form-state";
import { accountModeOf, type AccountMode } from "@/domain/login-modes";
import { toggleWeekday, weekdayLong, weekdayShort } from "@/domain/app-shell";
import { Icon } from "@/app/_components/icons";
import ui from "@/app/_components/ui/ui.module.css";
import styles from "./profile.module.css";
import { lookupCepAction, saveProfileAction } from "./actions";
import type { ProfileFormState } from "./actions";

type ProfileData = NonNullable<Awaited<ReturnType<typeof readProfileForUser>>>;
type AddressValue = { postalCode: string; street: string; streetNumber: string; complement: string; neighborhood: string; city: string; state: string };

const initialProfileFormState: ProfileFormState = { errors: {} };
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
    <p className={styles.lockNote}><Icon name="lock" size={16} />O endereço do estabelecimento só aparece para quem for selecionado. Na lista, aparecem bairro e cidade.</p>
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

export function ProfileForm({ data, preferredMode }: { data: ProfileData; preferredMode?: AccountMode | null }) {
  const [state, formAction, pending] = useActionState(saveProfileAction, initialProfileFormState);
  const formKey = JSON.stringify({ draft: state.draft ?? null, errors: state.errors });
  return <ProfileFormContent key={formKey} data={data} state={state} formAction={formAction} pending={pending} preferredMode={preferredMode} />;
}

type WindowRow = { key: number; weekday: number; startTime: string; endTime: string; endsNextDay: boolean };
let rowKey = 0;
const nextKey = () => ++rowKey;

function ProfileFormContent({
  data,
  state,
  formAction,
  pending,
  preferredMode,
}: {
  data: ProfileData;
  state: ProfileFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  preferredMode?: AccountMode | null;
}) {
  const draft = state.draft;
  const [mode, setMode] = useState<AccountMode | null>(draft ? accountModeOf(draft) : preferredMode ?? accountModeOf(data));
  const worker = mode === "worker";
  const hirer = mode === "hirer";
  const id = useId();
  const initialFunctions = draft?.functions ?? data.functions.filter((item) => item.selected).map((item) => ({ slug: item.slug, level: item.level }));
  const [selectedFunctions, setSelectedFunctions] = useState(() => new Set(initialFunctions.map((item) => item.slug)));
  const [levels, setLevels] = useState<Record<string, string>>(() => Object.fromEntries(initialFunctions.map((item) => [item.slug, item.level])));
  const isEditing = data.missing.length === 0;
  const error = (name: string) => state.errors[name] && <span id={`${name}-error`} className="field-error" role="alert">{state.errors[name]}</span>;

  const catalogCategory = new Map(profileFunctions.map((item) => [item.slug, item.category]));
  const available = data.functions.filter((item) => item.active || item.selected);
  const categories = profileFunctionCategories.map((category) => ({
    ...category,
    items: available.filter((item) => catalogCategory.get(item.slug) === category.key),
  })).filter((category) => category.items.length > 0);
  const uncategorized = available.filter((item) => !catalogCategory.has(item.slug));
  const groupedFunctions = [
    ...categories,
    ...(uncategorized.length ? [{ key: "outros", title: "Outras funções", icon: "operations" as ProfileFunctionIcon, items: uncategorized }] : []),
  ];
  const chosen = available.filter((item) => selectedFunctions.has(item.slug));

  const initialWindows = draft?.availabilityWindows ?? data.availabilityWindows.map((item) => ({ weekday: item.weekday, startTime: item.startsAt, endTime: item.endsAt, endsNextDay: item.endsNextDay }));
  const [windows, setWindows] = useState<WindowRow[]>(() => initialWindows.map((item) => ({ ...item, key: nextKey() })));
  const activeDays = new Set(windows.map((item) => item.weekday));
  const exceptions = draft?.availabilityExceptions ?? data.availabilityExceptions.map((item) => ({ date: item.date, kind: item.kind, startTime: item.startsAt ?? "", endTime: item.endsAt ?? "", endsNextDay: item.endsNextDay }));
  const initialBusinessAddress: AddressValue = {
    postalCode: draft?.establishmentPostalCode ?? data.establishment?.postalCode ?? "",
    street: draft?.establishmentStreet ?? data.establishment?.street ?? "",
    streetNumber: draft?.establishmentStreetNumber ?? data.establishment?.streetNumber ?? "",
    complement: draft?.establishmentComplement ?? data.establishment?.complement ?? "",
    neighborhood: draft?.establishmentNeighborhood ?? data.establishment?.neighborhood ?? "",
    city: draft?.establishmentCity ?? data.establishment?.city ?? data.profile?.city ?? "Limeira",
    state: draft?.establishmentState ?? data.establishment?.state ?? "",
  };
  const makeWindow = (weekday: number): WindowRow => ({ key: nextKey(), weekday, startTime: "", endTime: "", endsNextDay: false });
  const updateWindow = (key: number, patch: Partial<WindowRow>) => setWindows((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));

  return <form action={formAction} className={styles.form} noValidate>
    {state.errors.account && <p className="form-error" role="alert">{state.errors.account}</p>}

    <section className={styles.card} aria-labelledby={`${id}-mode`}>
      <h2 id={`${id}-mode`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="sliders" size={18} /></span>Como você usa a Freela</h2>
      {state.errors.modes && <p className="form-error" role="alert">{state.errors.modes}</p>}
      <div className={ui.segmented} role="radiogroup" aria-labelledby={`${id}-mode`} aria-describedby={`${id}-mode-help`}>
        <label><input type="radio" name="mode" value="worker" checked={worker} onChange={() => setMode("worker")} /><Icon name="worker" size={16} />Trabalhar</label>
        <label><input type="radio" name="mode" value="hirer" checked={hirer} onChange={() => setMode("hirer")} /><Icon name="store" size={16} />Contratar</label>
      </div>
      <p id={`${id}-mode-help`} className={styles.help}>Um modo por vez. Ao trocar, o que você já cadastrou no outro fica guardado.</p>
    </section>

    <section className={styles.card} aria-labelledby={`${id}-about`}>
      <h2 id={`${id}-about`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="user" size={18} /></span>Sobre você</h2>
      <label className={styles.field} htmlFor="display-name">Nome de exibição
        <input id="display-name" name="displayName" autoComplete="name" maxLength={80} required aria-invalid={Boolean(state.errors.displayName)} aria-describedby={state.errors.displayName ? "displayName-error" : undefined} defaultValue={draft?.displayName ?? data.profile?.displayName ?? data.accountName ?? ""} />
        {error("displayName")}
      </label>
      <label className={styles.field} htmlFor="profile-bio">Apresentação curta <span className={styles.optional}>opcional, até 160 caracteres</span>
        <textarea id="profile-bio" name="bio" maxLength={160} rows={3} aria-invalid={Boolean(state.errors.bio)} defaultValue={draft?.bio ?? data.profile?.bio ?? ""} />
        {error("bio")}
      </label>
    </section>

    <section className={styles.card} aria-labelledby={`${id}-where`}>
      <h2 id={`${id}-where`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="pin" size={18} /></span>Onde você está</h2>
      <div className={styles.twoCols}>
        <label className={styles.field} htmlFor="profile-city">Cidade
          <input id="profile-city" name="city" autoComplete="address-level2" maxLength={80} required aria-invalid={Boolean(state.errors.city)} defaultValue={draft?.city ?? data.profile?.city ?? "Limeira"} />
          {error("city")}
        </label>
        <label className={styles.field} htmlFor="profile-neighborhood">Bairro
          <input id="profile-neighborhood" name="neighborhood" autoComplete="address-level3" maxLength={80} required aria-invalid={Boolean(state.errors.neighborhood)} aria-describedby={state.errors.neighborhood ? "neighborhood-error" : undefined} defaultValue={draft?.neighborhood ?? data.profile?.neighborhood ?? ""} />
          {error("neighborhood")}
        </label>
      </div>
      <p className={styles.lockNote}><Icon name="lock" size={16} />Só cidade e bairro aparecem. Não pedimos seu endereço.</p>
    </section>

    {worker && <section className={styles.card} aria-labelledby={`${id}-functions`}>
      <h2 id={`${id}-functions`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="work" size={18} /></span>Funções</h2>
      {state.errors.functions && <p className="field-error" role="alert">{state.errors.functions}</p>}
      {chosen.length ? <ul className={styles.chosen}>
        {chosen.map((item) => item.active ? <li key={item.slug}>
          <span className={styles.chosenName}><span className={styles.chosenIcon} aria-hidden="true"><CategoryIcon name={(profileFunctionCategories.find((category) => category.key === catalogCategory.get(item.slug))?.icon) ?? "operations"} /></span>{item.name}</span>
          <label className="srOnly" htmlFor={`function-level-${item.slug}`}>Nível em {item.name}</label>
          <select id={`function-level-${item.slug}`} name={`function-${item.slug}`} value={levels[item.slug] ?? item.level ?? "iniciante"} onChange={(event) => {
            const level = event.currentTarget.value;
            setLevels((current) => updateFunctionLevel(current, item.slug, level));
          }}>
            <option value="iniciante">Iniciante</option>
            <option value="intermediario">Intermediário</option>
            <option value="experiente">Experiente</option>
          </select>
          <button type="button" className={styles.iconButton} aria-label={`Remover ${item.name}`} onClick={() => setSelectedFunctions((current) => updateFunctionSelection(current, item.slug, false))}><Icon name="plus" size={18} className={styles.rotate} /></button>
        </li> : <li key={item.slug} className={styles.unavailable}><strong>{item.name}</strong><span>Fora do catálogo atual. O vínculo anterior fica guardado.</span></li>)}
      </ul> : <p className={styles.help}>Nenhuma função escolhida ainda.</p>}
      <details className={styles.addFunction} open={chosen.length === 0 || undefined}>
        <summary><Icon name="plus" size={18} />Adicionar função</summary>
        {groupedFunctions.map((category) => <fieldset key={category.key} className={styles.catalogGroup}>
          <legend><span aria-hidden="true"><CategoryIcon name={category.icon} /></span>{category.title}</legend>
          <div className={styles.catalogChips}>
            {category.items.filter((item) => item.active).map((item) => <label key={item.slug} className={styles.toggleChip}>
              <input type="checkbox" name={`function-selected-${item.slug}`} checked={selectedFunctions.has(item.slug)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelectedFunctions((current) => updateFunctionSelection(current, item.slug, checked));
              }} />
              <Icon name={selectedFunctions.has(item.slug) ? "check" : "plus"} size={15} />{item.name}
            </label>)}
          </div>
        </fieldset>)}
      </details>
    </section>}

    {worker && <section className={styles.card} id="horarios" aria-labelledby={`${id}-days`}>
      <h2 id={`${id}-days`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="calendar" size={18} /></span>Dias e horários</h2>
      <p className={styles.help}>Toque nos dias em que você pode trabalhar e informe o horário. Um turno pode terminar no dia seguinte.</p>
      {state.errors.availabilityWindows && <p className="field-error" role="alert">{state.errors.availabilityWindows}</p>}
      <div className={styles.days} role="group" aria-label="Dias da semana">
        {weekdayShort.map((label, weekday) => <button key={label} type="button" className={styles.day} aria-pressed={activeDays.has(weekday)} aria-label={weekdayLong[weekday]}
          onClick={() => setWindows((current) => toggleWeekday(current, weekday, makeWindow))}>{label}</button>)}
      </div>
      {windows.length > 0 && <ul className={styles.windows}>
        {windows.map((window) => <li key={window.key}>
          <input type="hidden" name="availabilityWeekday" value={window.weekday} />
          <span className={styles.windowDay}>{weekdayLong[window.weekday]}</span>
          <label>De<input type="time" name="availabilityStart" value={window.startTime} onChange={(event) => updateWindow(window.key, { startTime: event.currentTarget.value })} /></label>
          <label>Até<input type="time" name="availabilityEnd" value={window.endTime} onChange={(event) => updateWindow(window.key, { endTime: event.currentTarget.value })} /></label>
          <label>Termina<select name="availabilityEndsNextDay" value={window.endsNextDay ? "true" : "false"} onChange={(event) => updateWindow(window.key, { endsNextDay: event.currentTarget.value === "true" })}><option value="false">No mesmo dia</option><option value="true">No dia seguinte</option></select></label>
          <span className={styles.windowActions}>
            <button type="button" className={styles.iconButton} aria-label={`Outro horário na ${weekdayLong[window.weekday]}`} onClick={() => setWindows((current) => [...current, makeWindow(window.weekday)].sort((a, b) => a.weekday - b.weekday))}><Icon name="plus" size={18} /></button>
            <button type="button" className={styles.iconButton} aria-label={`Remover este horário da ${weekdayLong[window.weekday]}`} onClick={() => setWindows((current) => current.filter((item) => item.key !== window.key))}><Icon name="plus" size={18} className={styles.rotate} /></button>
          </span>
        </li>)}
      </ul>}
      <details className={styles.exceptions} open={exceptions.length > 0 || Boolean(state.errors.availabilityExceptions) || undefined}>
        <summary><Icon name="calendar" size={18} />Datas diferentes <span className={styles.optional}>opcional</span></summary>
        <p className={styles.help}>Uma data aqui substitui o horário semanal daquele dia.</p>
        {state.errors.availabilityExceptions && <p className="field-error" role="alert">{state.errors.availabilityExceptions}</p>}
        {[...exceptions, ...Array.from({ length: 2 }, () => null)].map((exception, index) => <div className={styles.exceptionRow} key={index}>
          <label>Data<input type="date" name="exceptionDate" defaultValue={exception?.date ?? ""} /></label>
          <label>Tipo<select name="exceptionKind" defaultValue={exception?.kind ?? "indisponivel"}><option value="indisponivel">Indisponível</option><option value="disponivel">Disponível em outro horário</option></select></label>
          <label>De<input type="time" name="exceptionStart" defaultValue={exception?.startTime ?? ""} /></label>
          <label>Até<input type="time" name="exceptionEnd" defaultValue={exception?.endTime ?? ""} /></label>
          <label>Termina<select name="exceptionEndsNextDay" defaultValue={exception?.endsNextDay ? "true" : "false"}><option value="false">No mesmo dia</option><option value="true">No dia seguinte</option></select></label>
          {exception && <label className={styles.check}><input type="checkbox" name="removeException" value={index} /> Remover esta data</label>}
        </div>)}
      </details>
    </section>}

    {hirer && <section className={styles.card} aria-labelledby={`${id}-business`}>
      <h2 id={`${id}-business`} className={styles.cardTitle}><span aria-hidden="true"><Icon name="store" size={18} /></span>Estabelecimento</h2>
      {state.errors.establishmentLocation && <p className="field-error" role="alert">{state.errors.establishmentLocation}</p>}
      <label className={styles.field} htmlFor="establishment-name">Nome do estabelecimento
        <input id="establishment-name" name="establishmentName" maxLength={100} required aria-invalid={Boolean(state.errors.establishmentName)} defaultValue={draft?.establishmentName ?? data.establishment?.name ?? ""} />
        {error("establishmentName")}
      </label>
      <AddressFields prefix="establishment" initial={initialBusinessAddress} required={!data.demo && hirer} errors={state.errors} label="Endereço do estabelecimento" />
    </section>}

    <footer className={styles.saveBar}>
      <p>{data.missing.length ? <><Icon name="clock" size={16} />{data.missing.length} {data.missing.length === 1 ? "item pendente" : "itens pendentes"}</> : <><Icon name="check" size={16} />Perfil completo</>}</p>
      <button className={styles.save} type="submit" disabled={pending}>{pending ? "Salvando…" : isEditing ? "Salvar alterações" : "Concluir perfil"}<Icon name="arrow" size={18} /></button>
    </footer>
  </form>;
}
