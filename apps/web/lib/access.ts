import { DEPARTMENTS, assertEntitled, parseDepartment, type Department, type Principal } from '../../../packages/contracts/src/index';

export const MODULES: Readonly<Record<Department,{title:string;description:string;minRole:'staff'|'manager'|'admin'}>> = {
  sales:{title:'Sales',description:'Close opportunities with reserved stock and durable billing hand-off.',minRole:'staff'},
  support:{title:'Support',description:'Inspect permitted ticket references and service status.',minRole:'staff'},
  inventory:{title:'Inventory',description:'Review stock availability and workflow reservations.',minRole:'staff'},
  billing:{title:'Billing',description:'Track invoice states without sending financial figures to AI services.',minRole:'staff'},
  hr:{title:'HR',description:'Access employee references only within your selected department.',minRole:'manager'},
  analytics:{title:'Analytics',description:'Read current permitted department summaries.',minRole:'staff'},
  security:{title:'Security',description:'Manage department entitlements and inspect the privacy boundary.',minRole:'admin'},
};
export function availableModules(principal:Principal):Department[] {
  return DEPARTMENTS.filter(department=>{
    try { assertEntitled(principal,department,MODULES[department].minRole);return true; }
    catch {return false;}
  });
}
export function requireModule(principal:Principal,value:unknown):Department {
  const department=parseDepartment(value);assertEntitled(principal,department,MODULES[department].minRole);return department;
}
