import type { ReactNode } from "react";
import "./explain.css";

export function Explain({
  children,
  label = "Explain this",
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <details className="composer-explain">
      <summary>{label}</summary>
      <div className="composer-explain-body">{children}</div>
    </details>
  );
}
