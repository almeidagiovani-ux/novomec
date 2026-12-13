"use client";

import { useActionState, useState, type FormEvent } from "react";
import { vacancyReviewLines } from "@/domain/discovery";
import { createVacancyAction } from "./actions";
import styles from "./vacancies.module.css";

export type VacancyFormState = {
  errors: Record<string, string>;
  draft?: {
    title: string; type: string; functionSlug: string; description: string; workDate: string;
    startsAt: string; endsAt: string; endsNextDay: boolean; amount: string; closesOn: string;
    publishWorkplaceAddress: boolean;
    latitude?: string; longitude?: string;
  };
};

const initialState: VacancyFormState = { errors: {} };

export function VacancyForm({ functions, addressAvailable }: {
  functions: { slug: string; name: string }[];
  addressAvailable: boolean;
}) {
  const [state, formAction, pending] = useActionState(createVacancyAction, initialState);
  const draft = state.draft;
  const [values, setValues] = useState<Record<string, string>>(() => ({
    title: draft?.title ?? "", type: draft?.type ?? "diaria", functionSlug: draft?.functionSlug ?? "",
    workDate: draft?.workDate ?? "", startsAt: draft?.startsAt ?? "18:00", endsAt: draft?.endsAt ?? "23:00",
    endsNextDay: draft?.endsNextDay ? "on" : "", amount: draft?.amount ?? "", closesOn: draft?.closesOn ?? "",
    publishWorkplaceAddress: draft?.publishWorkplaceAddress ? "on" : "",
  }));
  const onInput = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    setValues(Object.fromEntries([...data.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string")));
  };
  const review = vacancyReviewLines(values, new Map(functions.map((item) => [item.slug, item.name])));
  const error = (name: string) => state.errors[name] ? <small className={styles.error} id={`${name}-error`} role="alert">{state.errors[name]}</small> : null;

  return <form className={styles.form} action={formAction} onInput={onInput} onChange={onInput}>
    {state.errors.account && <p className={styles.formError} role="alert">{state.errors.account}</p>}
    {state.errors.form && <p className={styles.formError} role="alert">{state.errors.form}</p>}
    <fieldset className={styles.formGroup}>
      <legend><span aria-hidden="true">1</span> O trabalho</legend>
      <div className={styles.formGrid}>
      <label className={styles.wide}>Título da vaga
        <input name="title" required minLength={4} maxLength={100} defaultValue={draft?.title ?? ""} aria-invalid={Boolean(state.errors.title)} aria-describedby={state.errors.title ? "title-error" : undefined} placeholder="Ex.: Barman para sexta à noite" />
        {error("title")}
      </label>
      <label>Tipo de vaga
        <select name="type" defaultValue={draft?.type ?? "diaria"} required><option value="diaria">Diária</option><option value="fixa">Vaga fixa</option></select>
        {error("type")}
      </label>
      <label>Função
        <select name="functionSlug" defaultValue={draft?.functionSlug ?? ""} required aria-invalid={Boolean(state.errors.functionSlug)} aria-describedby={state.errors.functionSlug ? "functionSlug-error" : undefined}>
          <option value="" disabled>Escolha uma função</option>
          {functions.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}
        </select>
        {error("functionSlug")}
      </label>
      <label className={styles.wide}>Descrição
        <textarea name="description" required minLength={20} maxLength={1500} rows={5} defaultValue={draft?.description ?? ""} aria-invalid={Boolean(state.errors.description)} aria-describedby={state.errors.description ? "description-error" : "description-hint"} placeholder="Conte as responsabilidades e condições do turno." />
        {error("description") ?? <small id="description-hint">De 20 a 1.500 caracteres.</small>}
      </label>
      </div>
    </fieldset>
    <fieldset className={styles.formGroup}>
      <legend><span aria-hidden="true">2</span> Quando e quanto</legend>
      <p className={styles.groupHint}>Horários no fuso de Brasília (Limeira).</p>
      <div className={styles.formGrid}>
      <label>Data do serviço ou primeiro turno
        <input type="date" name="workDate" required defaultValue={draft?.workDate ?? ""} aria-invalid={Boolean(state.errors.workDate)} aria-describedby={state.errors.workDate ? "workDate-error" : undefined} />
        {error("workDate")}
      </label>
      <label>De<input type="time" name="startsAt" required defaultValue={draft?.startsAt ?? "18:00"} aria-invalid={Boolean(state.errors.startsAt)} aria-describedby={state.errors.startsAt ? "startsAt-error" : undefined} />{error("startsAt")}</label>
      <label>Até<input type="time" name="endsAt" required defaultValue={draft?.endsAt ?? "23:00"} aria-invalid={Boolean(state.errors.endsAt)} aria-describedby={state.errors.endsAt ? "endsAt-error" : undefined} />{error("endsAt")}</label>
      <label>Pagamento (R$)
        <input name="amount" type="text" inputMode="decimal" required maxLength={14} defaultValue={draft?.amount ?? ""} aria-invalid={Boolean(state.errors.amount)} aria-describedby={state.errors.amount ? "amount-error" : "amount-hint"} placeholder="180,00" />
        {error("amount") ?? <small id="amount-hint">Valor combinado pelo turno informado.</small>}
      </label>
      <label>Receber candidaturas até
        <input type="date" name="closesOn" required defaultValue={draft?.closesOn ?? ""} aria-invalid={Boolean(state.errors.closesOn)} aria-describedby={state.errors.closesOn ? "closesOn-error" : "closesOn-hint"} />
        {error("closesOn") ?? <small id="closesOn-hint">A diária fecha no início do turno; a vaga fixa encerra ao fim do dia.</small>}
      </label>
      <label className={`${styles.check} ${styles.wide}`}><input type="checkbox" name="endsNextDay" defaultChecked={draft?.endsNextDay ?? false} />Este turno termina no dia seguinte</label>
      </div>
    </fieldset>
    <fieldset className={styles.formGroup}>
      <legend><span aria-hidden="true">3</span> Local e revisão</legend>
      <div className={styles.formGrid}>
      <label className={`${styles.check} ${styles.wide}`}>
        <input type="checkbox" name="publishWorkplaceAddress" disabled={!addressAvailable} defaultChecked={draft?.publishWorkplaceAddress ?? false} />
        <span>Publicar o endereço comercial completo desta vaga e autorizar sua localização no mapa. A rua e o número aparecem nos detalhes; o ponto no mapa exige as duas coordenadas. O endereço residencial nunca será usado.{!addressAvailable && <small> Complete o endereço comercial do estabelecimento para ativar.</small>}{error("publishWorkplaceAddress")}</span>
      </label>
      <p className={`${styles.mapLocationHint} ${styles.wide}`}>
        Para posicionar a vaga no Google Maps, informe as coordenadas do estabelecimento. Elas só serão salvas e exibidas quando esta autorização estiver marcada. Não use coordenadas de residência.
      </p>
      <label>Latitude comercial
        <input name="latitude" type="text" inputMode="decimal" maxLength={14} defaultValue={draft?.latitude ?? ""} aria-invalid={Boolean(state.errors.latitude)} aria-describedby={state.errors.latitude ? "latitude-error" : "latitude-hint"} placeholder="Ex.: -22,5648" />
        {error("latitude") ?? <small id="latitude-hint">Opcional · entre -90 e 90.</small>}
      </label>
      <label>Longitude comercial
        <input name="longitude" type="text" inputMode="decimal" maxLength={14} defaultValue={draft?.longitude ?? ""} aria-invalid={Boolean(state.errors.longitude)} aria-describedby={state.errors.longitude ? "longitude-error" : "longitude-hint"} placeholder="Ex.: -47,4014" />
        {error("longitude") ?? <small id="longitude-hint">Opcional · entre -180 e 180.</small>}
      </label>
      </div>
      <section className={styles.review} aria-labelledby="review-title">
        <h3 id="review-title">Como a vaga vai aparecer</h3>
        <dl>{review.map((line) => <div key={line.label}><dt>{line.label}</dt><dd>{line.value}</dd></div>)}</dl>
        <p>Estes são os termos que a pessoa selecionada vai aceitar. Depois de publicada, a vaga não muda um compromisso já aceito.</p>
      </section>
    </fieldset>
    <button className={styles.submit} type="submit" disabled={pending}>{pending ? "Publicando…" : "Publicar vaga"}<span aria-hidden="true">→</span></button>
  </form>;
}
