import type { ReactNode } from 'react';

import LabIcon from './LabIcon';

export default function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="lab-login">
      <div className="lab-login-brand animate-fade-in-up">
        <span className="lab-brand-mark">
          <LabIcon name="flask" />
        </span>
        <strong>
          Fruits Quality <span>AI</span>
        </strong>
        <p>CNN Quality Assessment System</p>
      </div>
      <div className="lab-card lab-panel animate-fade-in-up">
        <span className="lab-eyebrow">INSPECTION WORKSPACE</span>
        <h1 className="my-2 text-xl font-bold">{title}</h1>
        <p className="mb-6 text-xs text-slate-500">{description}</p>
        {children}
      </div>
    </main>
  );
}
