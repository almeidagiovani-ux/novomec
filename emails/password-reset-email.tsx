import * as React from "react";

export function PasswordResetEmail({
  name,
  resetUrl,
}: {
  name: string;
  resetUrl: string;
}) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#1f1d1b", color: "#f8f5ef", fontFamily: "Arial, sans-serif" }}>
        <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ padding: "28px 12px" }}>
          <tbody><tr><td align="center">
            <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ maxWidth: 520, border: "1px solid #514a42", background: "#292622" }}>
              <tbody><tr><td style={{ padding: 28 }}>
                <div style={{ color: "#e5b62f", fontSize: 24, fontWeight: 800 }}>NOVOMEC</div>
                <h1 style={{ margin: "28px 0 8px", fontSize: 24 }}>Redefina sua senha</h1>
                <p style={{ color: "#c9c1b7", lineHeight: 1.6 }}>Olá, {name}.</p>
                <p style={{ color: "#c9c1b7", lineHeight: 1.6 }}>Recebemos uma solicitação para redefinir sua senha. O link é válido por 30 minutos.</p>
                <a href={resetUrl} style={{ display: "block", marginTop: 24, padding: "14px 18px", background: "#e5b62f", color: "#1f1d1b", fontWeight: 800, textAlign: "center", textDecoration: "none" }}>CRIAR NOVA SENHA</a>
                <p style={{ marginTop: 28, color: "#918980", fontSize: 12 }}>Se você não solicitou, ignore esta mensagem. Sua senha atual continuará válida.</p>
              </td></tr></tbody>
            </table>
          </td></tr></tbody>
        </table>
      </body>
    </html>
  );
}
