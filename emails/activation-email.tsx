import * as React from "react";

const colors = {
  page: "#171614",
  surface: "#24211e",
  surfaceSoft: "#2d2925",
  border: "#494139",
  gold: "#e7b936",
  goldSoft: "#f5d66f",
  text: "#fffaf0",
  muted: "#c9c0b5",
  quiet: "#938a80",
};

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
      <body
        style={{
          margin: 0,
          padding: 0,
          background: colors.page,
          color: colors.text,
          fontFamily: "Arial, Helvetica, sans-serif",
        }}
      >
        <div
          style={{
            display: "none",
            maxHeight: 0,
            overflow: "hidden",
            opacity: 0,
          }}
        >
          Seu código Novomec é {code.slice(0, 3)} {code.slice(3)}.
        </div>
        <table
          role="presentation"
          width="100%"
          cellPadding="0"
          cellSpacing="0"
          style={{ width: "100%", background: colors.page }}
        >
          <tbody>
            <tr>
              <td align="center" style={{ padding: "36px 14px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding="0"
                  cellSpacing="0"
                  style={{
                    width: "100%",
                    maxWidth: 560,
                    border: `1px solid ${colors.border}`,
                    borderRadius: 8,
                    background: colors.surface,
                    overflow: "hidden",
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          height: 5,
                          background: colors.gold,
                          fontSize: 0,
                          lineHeight: 0,
                        }}
                      >
                        &nbsp;
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: "28px 30px 12px" }}>
                        <table
                          role="presentation"
                          cellPadding="0"
                          cellSpacing="0"
                        >
                          <tbody>
                            <tr>
                              <td
                                align="center"
                                valign="middle"
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 7,
                                  background: colors.gold,
                                  color: colors.page,
                                  fontSize: 22,
                                  fontWeight: 900,
                                }}
                              >
                                N
                              </td>
                              <td style={{ paddingLeft: 12 }}>
                                <div
                                  style={{
                                    color: colors.text,
                                    fontSize: 22,
                                    fontWeight: 900,
                                    lineHeight: 1,
                                  }}
                                >
                                  NOVO
                                  <span style={{ color: colors.gold }}>MEC</span>
                                </div>
                                <div
                                  style={{
                                    marginTop: 5,
                                    color: colors.quiet,
                                    fontSize: 11,
                                  }}
                                >
                                  Tecnologia para oficinas
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: "14px 30px 32px" }}>
                        <p
                          style={{
                            margin: "0 0 10px",
                            color: colors.goldSoft,
                            fontSize: 12,
                            fontWeight: 700,
                            textTransform: "uppercase",
                          }}
                        >
                          Confirmação de acesso
                        </p>
                        <h1
                          style={{
                            margin: "0 0 14px",
                            color: colors.text,
                            fontSize: 27,
                            lineHeight: 1.2,
                          }}
                        >
                          Sua oficina está quase pronta
                        </h1>
                        <p
                          style={{
                            margin: "0 0 8px",
                            color: colors.muted,
                            fontSize: 15,
                            lineHeight: 1.65,
                          }}
                        >
                          Olá, {ownerName}. Confirme seu e-mail com o código
                          abaixo para continuar no Novomec.
                        </p>
                        <table
                          role="presentation"
                          width="100%"
                          cellPadding="0"
                          cellSpacing="0"
                          style={{ margin: "24px 0 10px" }}
                        >
                          <tbody>
                            <tr>
                              <td
                                align="center"
                                style={{
                                  padding: "22px 16px",
                                  border: `1px solid ${colors.gold}`,
                                  borderRadius: 7,
                                  background: colors.surfaceSoft,
                                }}
                              >
                                <div
                                  style={{
                                    marginBottom: 8,
                                    color: colors.quiet,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    textTransform: "uppercase",
                                  }}
                                >
                                  Código de ativação
                                </div>
                                <div
                                  style={{
                                    color: colors.text,
                                    fontFamily:
                                      "Consolas, Monaco, Courier New, monospace",
                                    fontSize: 34,
                                    fontWeight: 900,
                                    letterSpacing: 6,
                                    lineHeight: 1.2,
                                  }}
                                >
                                  {code.slice(0, 3)} {code.slice(3)}
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                        <p
                          style={{
                            margin: "10px 0 24px",
                            color: colors.quiet,
                            fontSize: 12,
                            textAlign: "center",
                          }}
                        >
                          Válido por 15 minutos e para um único uso.
                        </p>
                        <a
                          href={activationUrl}
                          style={{
                            display: "block",
                            padding: "15px 18px",
                            borderRadius: 6,
                            background: colors.gold,
                            color: colors.page,
                            fontSize: 14,
                            fontWeight: 800,
                            textAlign: "center",
                            textDecoration: "none",
                          }}
                        >
                          CONFIRMAR MEU E-MAIL
                        </a>
                        <p
                          style={{
                            margin: "24px 0 0",
                            paddingTop: 20,
                            borderTop: `1px solid ${colors.border}`,
                            color: colors.quiet,
                            fontSize: 12,
                            lineHeight: 1.55,
                          }}
                        >
                          Se você não iniciou este cadastro, pode ignorar esta
                          mensagem com segurança.
                        </p>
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
