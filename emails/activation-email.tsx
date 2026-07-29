import * as React from "react";

export function ActivationEmail({
  ownerName,
  code,
  activationUrl,
}: {
  ownerName: string;
  code: string;
  activationUrl: string;
}) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#1f1d1b", color: "#f8f5ef", fontFamily: "Arial, sans-serif" }}>
        <div style={{ display: "none", maxHeight: 0, overflow: "hidden" }}>
          Confirme seu e-mail para criar sua oficina no Novomec.
        </div>
        <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ padding: "28px 12px" }}>
          <tbody>
            <tr>
              <td align="center">
                <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ maxWidth: 520, border: "1px solid #514a42", background: "#292622" }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: "28px" }}>
                        <div style={{ color: "#e5b62f", fontSize: 24, fontWeight: 800 }}>NOVOMEC</div>
                        <h1 style={{ margin: "28px 0 8px", fontSize: 24 }}>Ative sua conta</h1>
                        <p style={{ color: "#c9c1b7", lineHeight: 1.6 }}>Olá, {ownerName}.</p>
                        <p style={{ color: "#c9c1b7", lineHeight: 1.6 }}>Use este código para confirmar seu e-mail:</p>
                        <div style={{ margin: "24px 0", padding: "18px", border: "1px solid #e5b62f", background: "#211f1c", color: "#ffffff", fontFamily: "monospace", fontSize: 32, fontWeight: 800, letterSpacing: 8, textAlign: "center" }}>
                          {code.slice(0, 3)} {code.slice(3)}
                        </div>
                        <p style={{ color: "#c9c1b7", fontSize: 14 }}>O código expira em 15 minutos.</p>
                        <a href={activationUrl} style={{ display: "block", marginTop: 24, padding: "14px 18px", background: "#e5b62f", color: "#1f1d1b", fontWeight: 800, textAlign: "center", textDecoration: "none" }}>
                          ATIVAR MINHA CONTA
                        </a>
                        <p style={{ marginTop: 28, color: "#918980", fontSize: 12, lineHeight: 1.5 }}>Se você não solicitou este cadastro, ignore esta mensagem.</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}

export function activationEmailText(input: {
  ownerName: string;
  code: string;
  activationUrl: string;
}): string {
  return [
    "Ative sua conta Novomec",
    "",
    `Olá, ${input.ownerName}.`,
    "",
    `Seu código de ativação é ${input.code.slice(0, 3)} ${input.code.slice(3)}.`,
    "O código expira em 15 minutos.",
    "",
    `Ativar: ${input.activationUrl}`,
    "",
    "Se você não solicitou este cadastro, ignore esta mensagem.",
  ].join("\n");
}
