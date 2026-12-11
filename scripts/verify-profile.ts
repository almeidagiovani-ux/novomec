import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { functionCatalog, profiles, sessions, users, workerFunctions } from "../src/db/schema";
import { removeProfilePhoto } from "../src/server/profile-photo";

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute esta verificação sem DATABASE_URL herdada; ela lê .env.local.");
  loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("A verificação requer o banco local fictício novomec_demo.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");

  const firstId = `verify-${randomUUID()}`;
  const secondId = `verify-${randomUUID()}`;
  const inactiveSlug = `verify-${randomUUID().toLowerCase()}`;
  const { db, sql } = connect(url.href);
  let firstSession = "";
  let secondSession = "";
  try {
    await db.insert(users).values([
      { id: firstId, name: "Perfil de teste", worker: false, hirer: false, demo: true },
      { id: secondId, name: "Outra conta de teste", worker: false, hirer: false, demo: true },
    ]);
    const { readProfileForUser, saveProfileForUser } = await import("../src/server/profile");
    const saved = await saveProfileForUser(firstId, {
      worker: true,
      hirer: false,
      displayName: "Perfil de teste",
      city: "Limeira",
      neighborhood: "Centro",
      postalCode: "13481-341",
      street: "Rua Fictícia do Teste",
      streetNumber: "123X",
      complement: "Sala privada 9",
      state: "SP",
      bio: "Conta fictícia de verificação",
      establishmentName: "Bar de teste",
      establishmentCity: "Limeira",
      establishmentNeighborhood: "Centro",
      functions: [{ slug: "barman", level: "experiente" }],
      availabilityWindows: [
        { weekday: 5, startTime: "18:00", endTime: "23:00", endsNextDay: false },
        { weekday: 5, startTime: "23:00", endTime: "02:00", endsNextDay: true },
      ],
      availabilityExceptions: [{ date: "2027-01-01", kind: "indisponivel" }],
    });
    assert.equal(saved.ok, true);

    const beforeToggle = await readProfileForUser(firstId);
    assert.ok(beforeToggle);
    assert.equal(beforeToggle.missing.length, 0);
    assert.equal(beforeToggle.functions.find((item) => item.slug === "barman")?.selected, true);
    assert.equal(beforeToggle.availabilityWindows.length, 2);
    assert.equal(beforeToggle.availabilityWindows[1]?.endsNextDay, true);
    assert.equal((await readProfileForUser(secondId))?.profile, null);

    await db.insert(functionCatalog).values({ slug: inactiveSlug, name: `Função verificada ${randomUUID()}`, active: false });
    await db.insert(workerFunctions).values({ userId: firstId, functionSlug: inactiveSlug, level: "experiente", active: true });

    const toggled = await saveProfileForUser(firstId, {
      worker: false,
      hirer: true,
      displayName: "Perfil de teste",
      city: "Limeira",
      neighborhood: "Centro",
      bio: "",
      establishmentName: "Bar de teste atualizado",
      establishmentCity: "Limeira",
      establishmentNeighborhood: "Vila Teste",
      establishmentPostalCode: "13481-342",
      establishmentStreet: "Avenida Fictícia do Teste",
      establishmentStreetNumber: "456Y",
      establishmentComplement: "Fundos privados",
      establishmentState: "SP",
      functions: [],
      availabilityWindows: [],
      availabilityExceptions: [],
    });
    assert.equal(toggled.ok, true);
    const afterToggle = await readProfileForUser(firstId);
    assert.ok(afterToggle);
    assert.equal(afterToggle.worker, false);
    assert.equal(afterToggle.hirer, true);
    assert.equal(afterToggle.functions.find((item) => item.slug === "barman")?.selected, true);
    assert.equal(afterToggle.availabilityWindows.length, 2);
    assert.equal(afterToggle.availabilityExceptions.length, 1);
    assert.equal(afterToggle.establishment?.name, "Bar de teste atualizado");

    const reactivated = await saveProfileForUser(firstId, {
      worker: true,
      hirer: false,
      displayName: "Perfil reativado",
      city: "Limeira",
      neighborhood: "Centro",
      bio: "",
      establishmentName: "Bar de teste atualizado",
      establishmentCity: "Limeira",
      establishmentNeighborhood: "Vila Teste",
      functions: [{ slug: "barman", level: "experiente" }],
      availabilityWindows: [
        { weekday: 5, startTime: "18:00", endTime: "23:00", endsNextDay: false },
        { weekday: 5, startTime: "23:00", endTime: "02:00", endsNextDay: true },
      ],
      availabilityExceptions: [{ date: "2027-01-01", kind: "indisponivel" }],
    });
    assert.equal(reactivated.ok, true);
    const afterReactivation = await readProfileForUser(firstId);
    assert.equal(afterReactivation?.worker, true);
    assert.equal(afterReactivation?.hirer, false);
    assert.equal(afterReactivation?.establishment?.name, "Bar de teste atualizado");
    assert.equal(afterReactivation?.functions.find((item) => item.slug === inactiveSlug)?.selected, true);
    assert.equal(afterReactivation?.functions.find((item) => item.slug === inactiveSlug)?.level, "experiente");

    const secondSaved = await saveProfileForUser(secondId, {
      worker: false,
      hirer: true,
      displayName: "Outra conta",
      city: "Limeira",
      neighborhood: "Vila Teste",
      bio: "",
      establishmentName: "Outro estabelecimento",
      establishmentCity: "Limeira",
      establishmentNeighborhood: "Vila Teste",
      functions: [],
      availabilityWindows: [],
      availabilityExceptions: [],
    });
    assert.equal(secondSaved.ok, true);

    const invalidSave = await saveProfileForUser(firstId, {
      worker: true,
      hirer: true,
      displayName: "Não deve gravar",
      city: "Limeira",
      neighborhood: "Centro",
      bio: "",
      establishmentName: "Bar de teste atualizado",
      establishmentCity: "Limeira",
      establishmentNeighborhood: "Vila Teste",
      functions: [{ slug: "barman", level: "experiente" }],
      availabilityWindows: [
        { weekday: 5, startTime: "18:00", endTime: "23:00", endsNextDay: false },
        { weekday: 5, startTime: "23:00", endTime: "02:00", endsNextDay: true },
      ],
      availabilityExceptions: [{ date: "", kind: "disponivel", startTime: "20:00", endTime: "02:00", endsNextDay: true }],
    });
    assert.equal(invalidSave.ok, false);
    if (!invalidSave.ok) assert.match(invalidSave.errors.modes, /único modo/);
    assert.equal((await readProfileForUser(firstId))?.profile?.displayName, "Perfil reativado");

    firstSession = randomBytes(32).toString("hex");
    secondSession = randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 60_000);
    await db.insert(sessions).values([
      { sessionToken: firstSession, userId: firstId, expires },
      { sessionToken: secondSession, userId: secondId, expires },
    ]);
    const base = process.env.AUTH_URL ?? "http://localhost:3000";
    const accountResponse = await fetch(`${base}/conta`, { headers: { Cookie: `authjs.session-token=${firstSession}` } });
    assert.equal(accountResponse.status, 200);
    const accountHtml = await accountResponse.text();
    for (const privateValue of [
      "Rua Fictícia do Teste", "123X", "Sala privada 9", "13481-341",
      "Avenida Fictícia do Teste", "456Y", "Fundos privados", "13481-342",
    ]) assert.equal(accountHtml.includes(privateValue), false, `endereço privado não deve aparecer na conta pública: ${privateValue}`);
    assert.ok(accountHtml.includes("Centro"), "cidade e bairro seguem visíveis no perfil da conta");
    const unauthenticatedPhoto = await fetch(`${base}/api/conta/foto`);
    assert.equal(unauthenticatedPhoto.status, 401);

    const sharp = (await import("sharp")).default;
    const png = await sharp({ create: { width: 1, height: 1, channels: 3, background: "#cc8844" } }).png().toBuffer();
    const form = new FormData();
    form.append("photo", new File([png], "photo.png", { type: "image/png" }));
    const upload = await fetch(`${base}/api/conta/foto`, {
      method: "POST",
      headers: { Cookie: `authjs.session-token=${firstSession}`, Origin: base },
      body: form,
      redirect: "manual",
    });
    assert.equal(upload.status, 303);
    assert.match(upload.headers.get("location") ?? "", /foto=salva/);
    const ownPhoto = await fetch(`${base}/api/conta/foto`, { headers: { Cookie: `authjs.session-token=${firstSession}` } });
    assert.equal(ownPhoto.status, 200);
    assert.equal(ownPhoto.headers.get("content-type"), "image/jpeg");
    const ownBytes = Buffer.from(await ownPhoto.arrayBuffer());
    assert.equal(ownBytes.subarray(0, 3).toString("hex"), "ffd8ff");
    const [savedPhoto] = await db.select({ photoKey: profiles.photoKey }).from(profiles).where(eq(profiles.userId, firstId));
    assert.ok(savedPhoto?.photoKey);
    const otherPhoto = await fetch(`${base}/api/conta/foto`, { headers: { Cookie: `authjs.session-token=${secondSession}` } });
    assert.equal(otherPhoto.status, 404);
    const invalidForm = new FormData();
    invalidForm.append("photo", new File([Buffer.from("<html>fake</html>")], "fake.png", { type: "image/png" }));
    const invalidUpload = await fetch(`${base}/api/conta/foto`, {
      method: "POST",
      headers: { Cookie: `authjs.session-token=${firstSession}`, Origin: base },
      body: invalidForm,
      redirect: "manual",
    });
    assert.equal(invalidUpload.status, 303);
    assert.match(invalidUpload.headers.get("location") ?? "", /Foto/);
    const [photoAfterRejection] = await db.select({ photoKey: profiles.photoKey }).from(profiles).where(eq(profiles.userId, firstId));
    assert.equal(photoAfterRejection?.photoKey, savedPhoto.photoKey);
    console.log("PostgreSQL: perfil completo, turno noturno, isolamento entre contas e preservação de dados ao trocar modo verificados.");
  } finally {
    const [photo] = await db.select({ photoKey: profiles.photoKey }).from(profiles).where(eq(profiles.userId, firstId)).limit(1);
    if (photo?.photoKey) await removeProfilePhoto(photo.photoKey).catch(() => undefined);
    await db.delete(users).where(inArray(users.id, [firstId, secondId]));
    await db.delete(functionCatalog).where(eq(functionCatalog.slug, inactiveSlug));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
