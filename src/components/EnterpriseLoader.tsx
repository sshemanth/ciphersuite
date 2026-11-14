import { CipherLogo } from './CipherLogo';

export function EnterpriseLoader() {
  return (
    <div className="min-h-screen bg-[#070F1E] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden">
      {/* Dynamic ambient background depth */}
      <div className="absolute w-[500px] h-[500px] bg-[#0284C7]/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute w-72 h-72 bg-[#38BDF8]/10 rounded-full blur-[90px] pointer-events-none -top-12 -right-12" />
      <div className="absolute w-60 h-60 bg-[#0F2A4A]/40 rounded-full blur-[80px] pointer-events-none -bottom-10 -left-10" />

      {/* Center animated cipher core */}
      <div className="relative flex items-center justify-center">
        {/* Outer orbital precision ring */}
        <div className="absolute w-28 h-28 rounded-full border border-dashed border-[#38BDF8]/30 animate-spin [animation-duration:10s]" />

        {/* Radar radar pulse effect */}
        <div className="absolute w-24 h-24 rounded-full border border-[#38BDF8]/20 animate-ping [animation-duration:3s]" />

        {/* Central emblem enclosure */}
        <div className="relative z-10 p-4 rounded-2xl bg-[#0B192C]/80 backdrop-blur-xl border border-[#38BDF8]/30 shadow-2xl shadow-[#0284C7]/30">
          <CipherLogo className="w-12 h-12" />
        </div>
      </div>

      {/* Sleek luminous telemetry progress track (No statements or text) */}
      <div className="w-36 h-1 bg-[#132238] rounded-full mt-10 overflow-hidden relative border border-white/5">
        <div className="absolute inset-y-0 w-20 bg-gradient-to-r from-transparent via-[#38BDF8] to-[#0284C7] rounded-full animate-loader-shimmer" />
      </div>
    </div>
  );
}
