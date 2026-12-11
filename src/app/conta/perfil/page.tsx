import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ foto?: string }> }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/entrar");
  const data = await readProfileForUser(userId);
  if (!data) redirect("/entrar");
  const { foto } = await searchParams;
  const profile = data.profile;

  return <div className="profile-page"><section className="panel profile-panel">
    {data.demo && <p className="local">Demonstração local</p>}
    <p className="local">Perfil e modo</p>
    <h1>Complete seu perfil</h1>
    <p>Configure seu perfil para trabalhar ou contratar pela Freela Limeira.</p>
    <p>Itens que faltam: {data.missing.length ? data.missing.join(" · ") : "nenhum"}.</p>
    {foto && <p className="success" role="status">Foto atualizada.</p>}
    {profile?.photoKey && <Image className="profile-photo" src="/api/conta/foto" alt={`Foto de ${profile.displayName ?? "perfil"}`} width={160} height={160} unoptimized />}

    {profile && <form action="/api/conta/foto" method="post" encType="multipart/form-data" className="profile-form photo-upload">
      <fieldset>
        <legend>Foto de perfil</legend>
        <p>Imagem JPG, PNG ou WebP de até 2 MB. A foto é redimensionada e os metadados são removidos.</p>
        <label>Escolher foto<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
        <button className="action" type="submit">Enviar foto</button>
      </fieldset>
    </form>}

    <ProfileForm data={data} />
  </section></div>;
}
