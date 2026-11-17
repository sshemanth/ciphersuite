import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import type {
  DepartmentId,
  GatingMode,
  WorkspaceConfig,
} from '../types/departmentGating';
import { DEFAULT_WORKSPACE_CONFIG } from '../types/departmentGating';

interface WorkspaceContextValue {
  config: WorkspaceConfig;
  activeDepartment: DepartmentId;
  setActiveDepartment: (id: DepartmentId) => void;
  toggleDepartment: (id: DepartmentId) => void;
  enableDepartment: (id: DepartmentId) => void;
  setGatingMode: (mode: GatingMode) => void;
  configuratorOpen: boolean;
  setConfiguratorOpen: (open: boolean) => void;
  isDepartmentEnabled: (id: DepartmentId) => boolean;
}

const STORAGE_KEY = 'ciphersuite_workspace_config_v1';

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<WorkspaceConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.enabledDepartments) && parsed.enabledDepartments.length > 0) {
          return {
            ...DEFAULT_WORKSPACE_CONFIG,
            ...parsed,
          };
        }
      }
    } catch {
      // Fallback to default
    }
    return DEFAULT_WORKSPACE_CONFIG;
  });

  const [activeDepartment, setActiveDepartment] = useState<DepartmentId>(() => {
    return config.enabledDepartments[0] || 'sales';
  });

  const [configuratorOpen, setConfiguratorOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Non-blocking
    }
  }, [config]);

  const toggleDepartment = (id: DepartmentId) => {
    setConfig((prev) => {
      const isCurrentlyEnabled = prev.enabledDepartments.includes(id);
      if (isCurrentlyEnabled) {
        // Prevent disabling all
        if (prev.enabledDepartments.length <= 1) return prev;
        const next = prev.enabledDepartments.filter((dep) => dep !== id);
        return { ...prev, enabledDepartments: next };
      } else {
        return { ...prev, enabledDepartments: [...prev.enabledDepartments, id] };
      }
    });
  };

  const enableDepartment = (id: DepartmentId) => {
    setConfig((prev) => {
      if (prev.enabledDepartments.includes(id)) return prev;
      return { ...prev, enabledDepartments: [...prev.enabledDepartments, id] };
    });
    setActiveDepartment(id);
  };

  const setGatingMode = (mode: GatingMode) => {
    setConfig((prev) => ({ ...prev, gatingMode: mode }));
  };

  const isDepartmentEnabled = (id: DepartmentId) => config.enabledDepartments.includes(id);

  return (
    <WorkspaceContext.Provider
      value={{
        config,
        activeDepartment,
        setActiveDepartment,
        toggleDepartment,
        enableDepartment,
        setGatingMode,
        configuratorOpen,
        setConfiguratorOpen,
        isDepartmentEnabled,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}
