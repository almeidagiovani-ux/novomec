"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { Icon } from "./icons";
import styles from "../landing.module.css";

type DemoMode = "worker" | "hirer";

const modes: { id: DemoMode; label: string; icon: "worker" | "hirer" }[] = [
  { id: "worker", label: "Quero trabalhar", icon: "worker" },
  { id: "hirer", label: "Quero contratar", icon: "hirer" },
];

const workerDemo = {
  name: "Ana Clara Martins",
  location: "Vila Cláudia · Limeira",
  functions: [
    { role: "Garçonete", level: "Experiente" },
    { role: "Recepcionista", level: "Intermediária" },
  ],
  availability: [
    { day: "Sexta-feira", hours: "18h–23h" },
    { day: "Sábado", hours: "12h–22h" },
  ],
  presentation: "Atendimento de salão e apoio a eventos locais.",
};

const companyDemo = {
  name: "Bistrô Estação",
  location: "Centro · Limeira",
  presentation: "Restaurante de cozinha brasileira, com atendimento no salão e eventos locais.",
  daily: {
    day: "Sexta-feira",
    start: "18h",
    end: "23h",
    amount: "R$ 180,00 por diária",
  },
};

export function DemoSwitcher() {
  const [activeMode, setActiveMode] = useState<DemoMode>("worker");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | undefined;

    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % modes.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex + modes.length - 1) % modes.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = modes.length - 1;

    if (nextIndex === undefined) return;

    event.preventDefault();
    const nextMode = modes[nextIndex];
    if (!nextMode) return;
    setActiveMode(nextMode.id);
    tabRefs.current[nextIndex]?.focus();
  }

  const activeTabId = `demo-tab-${activeMode}`;

  return (
    <div className={styles.demo}>
      <div className={styles.demoTabs} role="tablist" aria-label="Escolha uma demonstração">
        {modes.map((mode, index) => (
          <button
            key={mode.id}
            ref={(node) => { tabRefs.current[index] = node; }}
            className={styles.demoTab}
            id={`demo-tab-${mode.id}`}
            type="button"
            role="tab"
            aria-selected={activeMode === mode.id}
            aria-controls="demo-panel"
            tabIndex={activeMode === mode.id ? 0 : -1}
            onClick={() => setActiveMode(mode.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            <Icon name={mode.icon} size={18} />
            {mode.label}
          </button>
        ))}
      </div>

      <section
        className={styles.demoPanel}
        id="demo-panel"
        role="tabpanel"
        aria-labelledby={activeTabId}
        tabIndex={0}
      >
        <div className={styles.demoContent} aria-hidden={activeMode !== "worker"}>
            <span className={styles.demoBadge}>Demonstração</span>
            <div className={styles.demoProfileIdentity}>
              <div className={styles.demoAvatar} aria-hidden="true">
                <Image
                  className={styles.demoAvatarImage}
                  src="/freela-demo-worker.png"
                  alt=""
                  width={128}
                  height={128}
                  sizes="48px"
                />
              </div>
              <div className={styles.demoIdentityCopy}>
                <span className={styles.demoProfileKind}>Perfil profissional · Exemplo fictício</span>
                <h3 className={styles.demoProfileName}>{workerDemo.name}</h3>
                <p className={styles.demoLocation}><Icon name="pin" size={15} /> {workerDemo.location}</p>
              </div>
            </div>
            <div className={styles.demoProfileGrid}>
              <section className={styles.demoProfileSection} aria-label="Funções e experiência">
                <h4 className={styles.demoSectionTitle}><Icon name="work" size={16} /> Funções e experiência</h4>
                <ul className={styles.demoInfoList}>
                  {workerDemo.functions.map(({ role, level }) => <li key={role}><strong>{role}</strong><span className={styles.demoLevel}>{level}</span></li>)}
                </ul>
              </section>
              <section className={styles.demoProfileSection} aria-label="Disponibilidade semanal">
                <h4 className={styles.demoSectionTitle}><Icon name="calendar" size={16} /> Horários informados</h4>
                <ul className={styles.demoInfoList}>
                  {workerDemo.availability.map(({ day, hours }) => <li key={day}><strong>{day}</strong><span>{hours}</span></li>)}
                </ul>
              </section>
              <section className={`${styles.demoProfileSection} ${styles.demoBio}`}>
                <h4 className={styles.demoSectionTitle}><Icon name="worker" size={16} /> Apresentação</h4>
                <p className={styles.demoPresentation}>{workerDemo.presentation}</p>
              </section>
            </div>
        </div>
        <div className={styles.demoContent} aria-hidden={activeMode !== "hirer"}>
            <span className={styles.demoBadge}>Demonstração</span>
            <div className={styles.demoProfileIdentity}>
              <div className={`${styles.demoAvatar} ${styles.demoBusinessAvatar}`}>
                <svg
                  className={styles.demoBusinessLogo}
                  viewBox="0 0 48 48"
                  role="img"
                  aria-label="Logo fictícia do Bistrô Estação"
                >
                  <rect x="1" y="1" width="46" height="46" rx="14" fill="#1e1b4b" />
                  <circle cx="37" cy="11" r="3.5" fill="#b4410e" />
                  <text x="24" y="30" textAnchor="middle" fill="#ffeadf" fontSize="15" fontWeight="700" fontFamily="Arial, sans-serif">BE</text>
                </svg>
              </div>
              <div className={styles.demoIdentityCopy}>
                <span className={styles.demoProfileKind}>Estabelecimento · Exemplo fictício</span>
                <h3 className={styles.demoProfileName}>{companyDemo.name}</h3>
                <p className={styles.demoLocation}><Icon name="hirer" size={15} /> Perfil de contratante</p>
              </div>
            </div>
            <div className={styles.demoProfileGrid}>
              <section className={styles.demoProfileSection} aria-label="Localização do estabelecimento">
                <h4 className={styles.demoSectionTitle}><Icon name="pin" size={16} /> Localização</h4>
                <p className={styles.demoPresentation}>{companyDemo.location}</p>
              </section>
              <section className={styles.demoProfileSection} aria-label="Modo selecionado">
                <h4 className={styles.demoSectionTitle}><Icon name="hirer" size={16} /> Modo da conta</h4>
                <p className={styles.demoPresentation}>Quero contratar</p>
              </section>
              <section className={`${styles.demoProfileSection} ${styles.demoDaily}`} aria-label="Exemplo fictício de diária">
                <h4 className={styles.demoSectionTitle}><Icon name="calendar" size={16} /> Exemplo de diária</h4>
                <div className={styles.demoDailyDetails}>
                  <p className={styles.demoDailyItem}><Icon name="clock" size={17} /><span><small>Horário</small><strong>{companyDemo.daily.day} · {companyDemo.daily.start} às {companyDemo.daily.end}</strong></span></p>
                  <p className={styles.demoDailyItem}><Icon name="money" size={17} /><span><small>Pagamento</small><strong>{companyDemo.daily.amount}</strong></span></p>
                </div>
              </section>
              <section className={`${styles.demoProfileSection} ${styles.demoBio}`}>
                <h4 className={styles.demoSectionTitle}><Icon name="work" size={16} /> Apresentação do negócio</h4>
                <p className={styles.demoPresentation}>{companyDemo.presentation}</p>
              </section>
            </div>
        </div>
      </section>
    </div>
  );
}
