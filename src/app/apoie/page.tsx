import Link from "next/link";
import { connection } from "next/server";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { Icon } from "@/app/_components/icons";
import { readPixConfig, staticPixPayload } from "@/domain/pix";
import { encodeQr, qrSvgPath } from "@/domain/qr";
import { CopyPix } from "./copy-pix";
import styles from "./support.module.css";

export const metadata = { ...privatePageMetadata, title: "Apoie a Freela Limeira" };

export default async function SupportPage() {
  await connection();
  const config = readPixConfig(process.env);
  const payload = config ? staticPixPayload(config) : null;
  const qr = payload ? qrSvgPath(encodeQr(payload)) : null;

  return <article className={styles.page}>
    <Link className={styles.back} href="/">Voltar para o início</Link>
    <header>
      <span className={styles.mark}><Icon name="heart" size={24} /></span>
      <h1>Apoie a Freela Limeira</h1>
      <p>Se quiser ajudar a manter a plataforma, você pode contribuir com qualquer valor. O apoio é voluntário e não muda o acesso, o destaque nem a posição nas buscas.</p>
    </header>
    {config && payload && qr ? <section className={styles.card} aria-labelledby="pix-title">
      <svg className={styles.qr} viewBox={qr.viewBox} width={224} height={224} shapeRendering="crispEdges" role="img" aria-label="QR Code do Pix de apoio">
        <rect width="100%" height="100%" fill="#fff" />
        <path d={qr.path} fill="#000" />
      </svg>
      <div>
        <h2 id="pix-title">Contribuir via Pix</h2>
        <p>Escaneie o QR Code ou use o Pix Copia e Cola no app do banco. Confira o recebedor e escolha o valor antes de confirmar.</p>
        <CopyPix payload={payload} />
      </div>
    </section> : <p className={styles.unavailable}>O Pix de apoio está indisponível no momento.</p>}
  </article>;
}
