import { CipherLogo } from './CipherLogo';

export function EnterpriseLoader() {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden">
      <div className="relative flex items-center justify-center">
        <div className="relative z-10 p-5 rounded-2xl bg-white border border-[#DDE4ED] shadow-md">
          <CipherLogo className="w-12 h-12" />
        </div>
      </div>

      <div className="w-36 h-1 bg-[#DDE4ED] rounded-full mt-8 overflow-hidden relative">
        <div className="absolute inset-y-0 w-20 bg-gradient-to-r from-[#0A2857] via-[#0B5CAB] to-[#14B8E6] rounded-full animate-loader-shimmer" />
      </div>
    </div>
  );
}
