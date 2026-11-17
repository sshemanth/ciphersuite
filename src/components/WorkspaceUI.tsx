import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function WorkspaceHeading({ eyebrow, title, description, icon: Icon, actions }: { eyebrow: string; title: string; description: string; icon?: LucideIcon; actions?: ReactNode }) {
  return <header className="workspace-heading"><div className="workspace-heading-copy"><span className="workspace-eyebrow">{eyebrow}</span><div className="workspace-title-row">{Icon && <span className="workspace-heading-icon"><Icon size={23} /></span>}<h1>{title}</h1></div><p>{description}</p></div>{actions && <div className="workspace-heading-actions">{actions}</div>}</header>;
}
export function WorkspaceStat({ label, value, detail, icon: Icon, onClick }: { label: string; value: ReactNode; detail: string; icon: LucideIcon; onClick?: () => void }) {
  const content = <><div className="workspace-stat-top"><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><small>{detail}</small></>;
  return onClick ? <button className="workspace-stat" onClick={onClick}>{content}</button> : <div className="workspace-stat">{content}</div>;
}
export function WorkspaceEmpty({ title, description }: { title: string; description: string }) {
  return <div className="workspace-empty"><strong>{title}</strong><p>{description}</p></div>;
}
