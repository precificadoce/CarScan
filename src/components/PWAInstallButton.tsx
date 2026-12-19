import { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] border border-amber-500/50 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Instalar no celular
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] border border-[#2E394C] text-[#CBD5E1] text-xs font-medium hover:bg-[#171E2A] hover:border-[#415069] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Instalar no iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm bg-[#11161F] border border-[#2E394C] p-6 flex flex-col gap-4">
              <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
                Instalar CarScan no iPhone
              </h3>
              <ol className="text-sm text-[#CBD5E1] space-y-2 leading-relaxed">
                <li>1. Toque no botão <strong className="text-[#E6EBF2]">Compartilhar</strong> na barra do Safari.</li>
                <li>2. Role para baixo e toque em <strong className="text-[#E6EBF2]">Adicionar à Tela de Início</strong>.</li>
                <li>3. Confirme tocando em <strong className="text-[#E6EBF2]">Adicionar</strong>.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 min-h-[44px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 bg-[#171E2A] border border-amber-500/50 text-amber-300 px-4 py-2.5 text-xs font-medium">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Modo offline — histórico e dicionário local disponíveis.</span>
    </div>
  );
}
