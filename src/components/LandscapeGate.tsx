import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

function isPortraitPhone(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  // Trigger on portrait touch devices or narrow portrait mobile screens (< 720px wide)
  return h > w && (coarse || w < 720);
}

export async function enterLandscapeFullscreen(): Promise<boolean> {
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
    }
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (orient?.lock) {
      await orient.lock('landscape');
    }
    return true;
  } catch {
    return false;
  }
}

export async function toggleFullscreenLandscape(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await enterLandscapeFullscreen();
    }
  } catch {
    // Ignore when blocked by iframe permissions
  }
}

export const LandscapeGate: React.FC = () => {
  const [portrait, setPortrait] = useState<boolean>(() => isPortraitPhone());
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  useEffect(() => {
    const check = () => {
      const nowPortrait = isPortraitPhone();
      setPortrait(nowPortrait);
      if (!nowPortrait) {
        setDismissed(false);
        setLockNotice(null);
      }
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!portrait || dismissed) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#060913]/96 flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="dark-panel panel-gold-edge rounded-2xl p-6 max-w-xs w-full flex flex-col items-center gap-4">
        <div className="relative w-20 h-20 rounded-2xl bg-amber-500/10 border border-amber-400/40 flex items-center justify-center">
          <Smartphone className="w-10 h-10 text-amber-300 animate-phone-rotate" />
          <RotateCw className="w-4 h-4 text-amber-200 absolute -top-2 -right-2 bg-[#0b1222] rounded-full p-0.5 border border-amber-400/50" />
        </div>

        <div>
          <h2 className="font-display text-xl font-extrabold gold-text tracking-wide">
            TELEFONNI YOTQIZING
          </h2>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            Milliy Kurash <strong className="text-amber-200">gorizontal (landscape)</strong> rejimda — xuddi PUBG va Free Fire kabi ikki qo‘l boshqaruvi bilan o‘ynaladi.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            const ok = await enterLandscapeFullscreen();
            if (!ok && isPortraitPhone()) {
              setLockNotice('Brauzer avtomatik burishga ruxsat bermadi — telefoningizni qo‘lda yotqizing.');
            }
          }}
          className="gold-btn w-full h-11 rounded-xl font-extrabold text-sm text-[#1a1103] flex items-center justify-center gap-2 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4 shrink-0" />
          <span>To‘liq ekran va Yotqizish</span>
        </button>

        {lockNotice && (
          <p className="text-[11px] text-amber-200/90 leading-snug">{lockNotice}</p>
        )}

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            setDismissed(true);
          }}
          className="text-[11px] text-slate-400 hover:text-amber-200 underline underline-offset-4 py-1 cursor-pointer"
        >
          Hozircha tik holda davom etish
        </button>
      </div>
    </div>
  );
};
