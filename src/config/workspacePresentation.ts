import { Bot, Briefcase, FolderKanban, Headphones, Package, Receipt, UserCheck, Users } from 'lucide-react';
export const WORKSPACE_PRESENTATION = {
  crm: { title: 'Sales & CRM', description: 'Good relationships start with a clear view. Keep every contact and opportunity moving.', icon: Briefcase, accent: 'coral' },
  finance: { title: 'Finance', description: 'Stay on top of what comes in, what goes out and what’s due next.', icon: Receipt, accent: 'teal' },
  hr: { title: 'People & HR', description: 'A connected home for your people, departments and time away.', icon: Users, accent: 'purple' },
  inventory: { title: 'Inventory', description: 'Keep your products, stock and purchasing in balance.', icon: Package, accent: 'blue' },
  projects: { title: 'Projects', description: 'Turn plans into progress. Bring your projects, milestones and tasks together.', icon: FolderKanban, accent: 'amber' },
  support: { title: 'Customer support', description: 'Give every request the attention it deserves, with the context to help.', icon: Headphones, accent: 'teal' },
  recruitment: { title: 'Recruitment', description: 'Find your next great teammate. Keep openings and candidates in one place.', icon: UserCheck, accent: 'purple' },
  assistant: { title: 'Company knowledge', description: 'Keep your team’s policies, playbooks and business knowledge close at hand.', icon: Bot, accent: 'purple' },
};
