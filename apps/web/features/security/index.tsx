import { DepartmentWorkbench } from '../../components/DepartmentWorkbench';
import { EntitlementSettings } from '../../components/EntitlementSettings';
export default function Security({role}:{role:string}) {return <><DepartmentWorkbench department="security" role={role}/><EntitlementSettings/></>;}
