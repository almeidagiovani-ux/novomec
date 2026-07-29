import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { render } from "@react-email/render";
import nodemailer from "nodemailer";

import { ActivationEmail, activationEmailText } from "@/emails/activation-email";
import { PasswordResetEmail } from "@/emails/password-reset-email";
import { controlDb } from "@/lib/control-db";

type Delivery = {
  template: string;
  recipient: string;
  subject: string;
  html: string;
  text: string;
  localMetadata: Record<string, unknown>;
};

function maskEmail(email: string): string {
  const [local = "", domain = "endereco.local"] = email.split("@");
  return `${local.slice(0, 2)}***@${domain}`;
}

function emailProvider(): "local" | "smtp" {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "local";
  if (provider !== "local" && provider !== "smtp") {
    throw new Error("email_provider_not_configured");
  }
  if (provider === "local" && process.env.NODE_ENV === "production") {
    throw new Error("email_delivery_not_configured");
  }
  return provider;
}

export function assertEmailDeliveryConfigured(): void {
  emailProvider();
}

export function isEmailDeliveryError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message === "email_delivery_failed" ||
    error.message === "email_delivery_not_configured" ||
    error.message === "email_provider_not_configured" ||
    error.message.startsWith("smtp_")
  );
}

async function deliverLocal(
  delivery: Delivery,
): Promise<{ fileName: string }> {
  const directory = resolve(process.cwd(), "data", "dev-mail");
  await mkdir(directory, { recursive: true });
  const fileName = `${Date.now()}-${randomUUID()}`;
  await Promise.all([
    writeFile(resolve(directory, `${fileName}.html`), delivery.html, "utf8"),
    writeFile(resolve(directory, `${fileName}.txt`), delivery.text, "utf8"),
    writeFile(
      resolve(directory, `${fileName}.json`),
      JSON.stringify(
        {
          recipient: delivery.recipient,
          recipientMasked: maskEmail(delivery.recipient),
          subject: delivery.subject,
          ...delivery.localMetadata,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    ),
  ]);
  return { fileName };
}

async function deliverSmtp(delivery: Delivery): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("smtp_configuration_invalid");
  }
  if (Boolean(user) !== Boolean(password)) throw new Error("smtp_auth_incomplete");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    auth: user && password ? { user, pass: password } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  await transporter.sendMail({
    from,
    to: delivery.recipient,
    subject: delivery.subject,
    html: delivery.html,
    text: delivery.text,
  });
}

async function send(delivery: Delivery): Promise<void> {
  const provider = emailProvider();
  const outbox = await controlDb.emailOutbox.create({
    data: {
      template: delivery.template,
      recipientMasked: maskEmail(delivery.recipient),
      subject: delivery.subject,
      provider,
      status: "PENDING",
    },
  });
  try {
    const local = provider === "local" ? await deliverLocal(delivery) : null;
    if (provider === "smtp") await deliverSmtp(delivery);
    await controlDb.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "SENT",
        attempts: 1,
        fileName: local?.fileName ?? null,
        sentAt: new Date(),
      },
    });
  } catch (error) {
    const code =
      (error instanceof Error ? error.message.split(":")[0] : null) || "unknown";
    await controlDb.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "FAILED",
        attempts: 1,
        lastErrorCode: code.slice(0, 100),
      },
    });
    throw new Error("email_delivery_failed", { cause: error });
  }
}

export async function sendPasswordResetEmail(input: {
  recipient: string;
  name: string;
  resetUrl: string;
}): Promise<void> {
  const html = await render(
    <PasswordResetEmail name={input.name} resetUrl={input.resetUrl} />,
  );
  const text = [
    "Redefina sua senha Novomec",
    "",
    `Olá, ${input.name}.`,
    "O link abaixo é válido por 30 minutos:",
    input.resetUrl,
    "",
    "Se você não solicitou, ignore esta mensagem.",
  ].join("\n");
  await send({
    template: "password-reset",
    recipient: input.recipient,
    subject: "Redefina sua senha Novomec",
    html,
    text,
    localMetadata: { resetUrl: input.resetUrl },
  });
}

export async function sendActivationEmail(input: {
  recipient: string;
  ownerName: string;
  code: string;
  activationUrl: string;
}): Promise<void> {
  const html = await render(
    <ActivationEmail
      ownerName={input.ownerName}
      code={input.code}
      activationUrl={input.activationUrl}
    />,
  );
  await send({
    template: "activation",
    recipient: input.recipient,
    subject: "Seu código de ativação Novomec",
    html,
    text: activationEmailText(input),
    localMetadata: {
      code: input.code,
      activationUrl: input.activationUrl,
    },
  });
}
