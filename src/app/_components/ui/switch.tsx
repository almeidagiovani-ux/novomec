"use client";

import { useId, useState } from "react";
import { Icon, type IconName } from "../icons";
import styles from "./ui.module.css";

/** Interruptor acessível (role="switch"). Com `name`, envia "on" no formulário quando ligado. */
export function Switch({ label, description, icon, name, defaultChecked = false, onChange }: {
  label: string; description?: string; icon?: IconName; name?: string; defaultChecked?: boolean; onChange?: (checked: boolean) => void;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  const id = useId();
  return <div className={styles.switchField}>
    {icon && <span className={styles.rowIcon} aria-hidden="true"><Icon name={icon} size={20} /></span>}
    <span className={styles.rowText}>
      <span className={styles.rowTitle} id={`${id}-label`}>{label}</span>
      {description && <span className={styles.rowSubtitle} id={`${id}-description`}>{description}</span>}
    </span>
    <button
      type="button"
      role="switch"
      className={styles.switchButton}
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-description` : undefined}
      onClick={() => { const next = !checked; setChecked(next); onChange?.(next); }}
    >
      <span className={styles.track} aria-hidden="true"><span className={styles.thumb} /></span>
    </button>
    {name && checked && <input type="hidden" name={name} value="on" />}
  </div>;
}
