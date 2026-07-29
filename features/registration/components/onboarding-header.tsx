import { Check } from "lucide-react";

const STEPS = ["Empresa", "E-mail", "Senha", "Assinatura"];

export function OnboardingHeader({ current }: { current: number }) {
  return (
    <div className="border-b border-border-subtle pb-5">
      <p className="text-xs font-semibold uppercase text-primary">Comece no Novomec</p>
      <div className="mt-4 grid grid-cols-4 gap-1" aria-label={`Etapa ${current} de 4`}>
        {STEPS.map((label, index) => {
          const number = index + 1;
          const complete = number < current;
          const active = number === current;
          return (
            <div key={label} className="min-w-0">
              <div
                className={`flex size-7 items-center justify-center rounded-full border text-xs font-bold ${
                  complete
                    ? "border-success bg-success text-white"
                    : active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground"
                }`}
              >
                {complete ? <Check className="size-4" /> : number}
              </div>
              <p className={`mt-2 truncate text-[10px] font-semibold ${active ? "text-foreground" : "text-muted-foreground"}`}>
                {label}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
