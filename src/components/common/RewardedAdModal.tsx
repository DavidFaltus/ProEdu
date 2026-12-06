import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Play, X, Clock, ShieldCheck,
  ArrowRight, Volume2, VolumeX
} from 'lucide-react';
import {
  CorrectCyanIcon,
  HeartPinkIcon,
  StarYellowIcon,
  TeamBlueIcon,
} from './CustomIcon';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../ui/dialog';
import { Button } from '../ui/button';
import { useAuth } from '../../context/AuthContext';
import { GUEST_MAX_VIDEOS, startVideoSessionApi } from '../../services/jokerService';
import { trackRewardedVideoStart, trackRewardedVideoComplete } from '../../services/analyticsService';
import { toast } from 'sonner';

interface RewardedAdModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRewardEarned: (videoToken?: string) => void | Promise<void>;
  isGuest?: boolean;
  guestVideosWatched?: number;
  rewardAmount?: number;
  isLimitReached?: boolean;
}

const TOTAL_SECONDS = 15;
const REWARDED_VIDEO_SRC = `${import.meta.env.BASE_URL}video/joker-recharge.mp4`;

export default function RewardedAdModal({
  open,
  onOpenChange,
  onRewardEarned,
  isGuest = false,
  guestVideosWatched = 0,
  rewardAmount = 5,
  isLimitReached = false,
}: RewardedAdModalProps) {
  const { openAuthModal } = useAuth();
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isClaimed, setIsClaimed] = useState(false);
  const [videoToken, setVideoToken] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Spuštění, získání serverového videoTokenu a reset odpočítávání při otevření
  useEffect(() => {
    if (!open || isLimitReached) {
      setSecondsLeft(TOTAL_SECONDS);
      setIsCompleted(false);
      setIsClaimed(false);
      setVideoToken(null);
      setSessionError(null);
      setNeedsTapToPlay(false);
      setVideoError(false);
      return;
    }

    let cancelled = false;
    setSecondsLeft(TOTAL_SECONDS);
    setIsCompleted(false);
    setIsClaimed(false);
    setVideoToken(null);
    setSessionError(null);
    setNeedsTapToPlay(false);
    setVideoError(false);
    trackRewardedVideoStart(isGuest ? 'guest_joker' : 'user_joker');

    if (!isGuest) {
      startVideoSessionApi()
        .then((res) => {
          if (!cancelled) {
            setVideoToken(res.videoToken);
          }
        })
        .catch((err: any) => {
          if (!cancelled) {
            const msg = err?.message || 'Nepodařilo se zahájit přehrávání videa.';
            setSessionError(msg);
            toast.error(msg);
          }
        });
    }

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setIsCompleted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [open, isGuest, isLimitReached]);

  // Spuštění přehrávání videa po mountu v Radix Dialog portálu (nejprve se zvukem, při blokaci autoplay ztlumeně)
  useEffect(() => {
    if (!videoEl) return;

    if (!open || isLimitReached || isCompleted || videoError) {
      videoEl.pause();
      if (!open) {
        try {
          videoEl.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      return;
    }

    let cancelled = false;
    try {
      videoEl.currentTime = 0;
    } catch {
      // Ignore seek errors before metadata loads
    }

    const startPlayback = async () => {
      try {
        videoEl.muted = false;
        await videoEl.play();
        if (!cancelled) {
          setIsMuted(false);
          setNeedsTapToPlay(false);
        }
      } catch {
        // Prohlížeč zablokoval autoplay se zvukem — spustíme ztlumeně s viditelným tlačítkem pro zvuk
        try {
          videoEl.muted = true;
          await videoEl.play();
          if (!cancelled) {
            setIsMuted(true);
            setNeedsTapToPlay(false);
          }
        } catch {
          if (!cancelled) {
            setIsMuted(true);
            setNeedsTapToPlay(true);
          }
        }
      }
    };

    void startPlayback();

    return () => {
      cancelled = true;
      videoEl.pause();
    };
  }, [videoEl, open, isLimitReached, isCompleted, videoError]);

  const handleToggleMute = () => {
    if (!videoEl) return;
    const nextMuted = !isMuted;
    videoEl.muted = nextMuted;
    setIsMuted(nextMuted);
    if (videoEl.paused && !isCompleted) {
      videoEl.play().then(() => setNeedsTapToPlay(false)).catch(() => {});
    }
  };

  const handleManualPlay = () => {
    if (!videoEl) return;
    videoEl.muted = false;
    videoEl
      .play()
      .then(() => {
        setIsMuted(false);
        setNeedsTapToPlay(false);
      })
      .catch(() => {
        videoEl.muted = true;
        videoEl
          .play()
          .then(() => {
            setIsMuted(true);
            setNeedsTapToPlay(false);
          })
          .catch(() => {});
      });
  };

  const handleClaimReward = async () => {
    if (isClaimed) return;
    setIsClaimed(true);
    try {
      trackRewardedVideoComplete(isGuest ? 'guest_joker' : 'user_joker');
      await onRewardEarned(videoToken || undefined);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || 'Nepodařilo se připsat žolíky.');
      setIsClaimed(false);
    }
  };

  const progressPercent = Math.min(100, Math.round(((TOTAL_SECONDS - secondsLeft) / TOTAL_SECONDS) * 100));
  const guestReachedLimit = isGuest && guestVideosWatched >= GUEST_MAX_VIDEOS;

  if (isLimitReached) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent 
          className="w-full max-w-md sm:max-w-md max-h-[90dvh] overflow-y-auto p-6 bg-white text-[#1E1B18] border border-gray-100 shadow-2xl rounded-3xl text-center space-y-4"
        >
          <DialogTitle className="sr-only">Limit videí vyčerpán</DialogTitle>
          <DialogDescription className="sr-only">
            Dnes jsi již zhlédl/a maximální počet 3 videí pro dobití žolíků. Další videa budou k dispozici zítra o půlnoci.
          </DialogDescription>
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
            <Clock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-[#0F2942]">Limit videí vyčerpán</h3>
            <p className="text-xs text-gray-500 font-medium leading-relaxed">
              Dnes jsi již zhlédl/a maximální počet 3 videí pro dobití žolíků. Další videa budou k dispozici zítra o půlnoci!
            </p>
          </div>
          <Button
            onClick={() => onOpenChange(false)}
            className="w-full h-11 bg-[#0F2942] hover:bg-[#1E1B18] text-white font-bold text-xs rounded-xl cursor-pointer"
          >
            Rozumím
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(val) => {
      // Během běžícího videa nepovolit zavření klikem mimo
      if (!isCompleted && open) return;
      onOpenChange(val);
    }}>
      <DialogContent 
        className="w-full max-w-md sm:max-w-md max-h-[92dvh] overflow-y-auto p-0 bg-white text-[#1E1B18] border-2 border-[#B9D8FC] shadow-2xl rounded-3xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Sledování videa pro dobití žolíků</DialogTitle>
        <DialogDescription className="sr-only">
          15sekundové video pro získání +{rewardAmount} žolíků na procvičování.
        </DialogDescription>

        {/* Horní lišta s odpočtem a stavem */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#FAF6EE] border-b border-gray-100 text-xs font-bold">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#B9D8FC] text-[#0F2942] font-black text-[11px] uppercase tracking-wider border border-blue-200/60">
              <Play className="w-3 h-3 fill-current" />
              Sponzorováno
            </span>
            <span className="text-gray-500 font-semibold hidden sm:inline">ProEdu Příprava</span>
          </div>

          <div className="flex items-center gap-2">
            {!isCompleted ? (
              <div className="flex items-center gap-1.5 text-[#0F2942] font-mono font-bold bg-[#B9D8FC]/30 px-2.5 py-1 rounded-full border border-[#B9D8FC]">
                <Clock className="w-3.5 h-3.5 animate-spin text-[#2B44B8]" style={{ animationDuration: '3s' }} />
                <span>Odměna za {secondsLeft}s</span>
              </div>
            ) : (
              <span className="flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <CorrectCyanIcon size={15} />
                Dokončeno
              </span>
            )}

            {isCompleted && (
              <button
                onClick={() => onOpenChange(false)}
                className="text-gray-400 hover:text-[#1E1B18] p-1 rounded-lg transition-colors ml-1 cursor-pointer"
                aria-label="Zavřít"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Video přehrávač / Dokončení */}
        <div
          className={`relative w-full flex flex-col items-center justify-center select-none overflow-hidden border-b border-blue-100 ${
            !isCompleted && !videoError
              ? 'h-[min(56dvh,460px)] sm:h-[min(60dvh,500px)] bg-[#0F1E36]'
              : 'min-h-[250px] sm:aspect-video bg-gradient-to-br from-blue-50/90 via-sky-50/60 to-blue-50/90 p-6 text-center'
          }`}
        >
          {!isCompleted && !videoError ? (
            <>
              <video
                ref={setVideoEl}
                src={REWARDED_VIDEO_SRC}
                autoPlay
                playsInline
                muted={isMuted}
                preload="auto"
                controls={false}
                disablePictureInPicture
                controlsList="nodownload noplaybackrate noremoteplayback"
                onContextMenu={(e) => e.preventDefault()}
                onError={() => setVideoError(true)}
                className="w-full h-full object-contain"
              />

              {needsTapToPlay && (
                <button
                  type="button"
                  onClick={handleManualPlay}
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0F1E36]/60 backdrop-blur-[2px] text-white cursor-pointer"
                  aria-label="Spustit video"
                >
                  <span className="w-14 h-14 rounded-full bg-[#FACC15] text-[#0F2942] flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                  <span className="text-xs font-bold bg-black/50 px-3 py-1 rounded-full">
                    Klepni pro spuštění videa
                  </span>
                </button>
              )}

              {/* Přepínač zvuku */}
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
                className="absolute bottom-3.5 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white text-[11px] font-bold backdrop-blur-sm border border-white/15 transition-colors cursor-pointer"
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Zapnout zvuk</span>
                  </>
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </>
          ) : !isCompleted ? (
            <>
              {/* Záložní obrazovka při chybě načtení videa */}
              <div className="absolute -top-12 -left-12 w-48 h-48 bg-[#B9D8FC]/40 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-blue-200/30 rounded-full blur-2xl pointer-events-none" />

              <motion.div
                key="fallback"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-3 z-10 max-w-xs"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-white border-2 border-[#B9D8FC] flex items-center justify-center text-[#2B44B8] shadow-md">
                  <HeartPinkIcon className="w-9 h-9 animate-pulse" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-[#0F2942] tracking-tight">
                    ProEdu Premium
                  </h4>
                  <p className="text-xs text-gray-600 mt-1 leading-relaxed font-medium">
                    Neomezené procvičování bez žolíků a čekání, podrobné statistiky a doporučení, studijní plánovač v kalendáři, přehledné grafické listy, 100% bez reklam i všechny budoucí funkce v ceně 99 Kč.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs text-[#0F2942] font-semibold bg-white/80 px-3 py-1 rounded-full border border-blue-100 shadow-2xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Za zhlédnutí získáš +{rewardAmount} žolíků</span>
                </div>
              </motion.div>
            </>
          ) : (
            <>
              {/* Pozadí - jemné kruhy */}
              <div className="absolute -top-12 -left-12 w-48 h-48 bg-[#B9D8FC]/40 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-blue-200/30 rounded-full blur-2xl pointer-events-none" />

              <motion.div
                key="done"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 15 }}
                className="space-y-3 z-10 max-w-xs"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex items-center justify-center text-emerald-600 shadow-md">
                  <StarYellowIcon className="w-9 h-9" />
                </div>
                <div>
                  <h4 className="text-xl font-black text-[#0F2942]">
                    +{rewardAmount} žolíků připraveno! 🎉
                  </h4>
                  <p className="text-xs text-gray-600 mt-1 font-medium">
                    {isGuest
                      ? `Zhlédnuto ${guestVideosWatched + 1} ze ${GUEST_MAX_VIDEOS} videí pro hosty.`
                      : 'Skvělá práce! Můžeš pokračovat v dalším procvičování.'}
                  </p>
                </div>
              </motion.div>
            </>
          )}

          {/* Spodní progress bar */}
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#B9D8FC]/30 z-20">
            <motion.div
              className="h-full bg-[#2B44B8]"
              style={{ width: `${progressPercent}%` }}
              transition={{ ease: 'linear' }}
            />
          </div>
        </div>

        {/* Spodní panel s akcemi */}
        <div className="p-5 bg-white space-y-3">
          {!isCompleted ? (
            <div className="text-center py-2">
              <p className="text-xs text-gray-600 font-medium flex items-center justify-center gap-2">
                <span>Počkej ještě </span>
                <span className="font-mono font-black text-[#0F2942] text-sm bg-[#B9D8FC]/30 px-2 py-0.5 rounded-md border border-[#B9D8FC]">{secondsLeft}s</span>
                <span> pro připsání žolíků</span>
              </p>
            </div>
          ) : sessionError && !isGuest ? (
            <div className="space-y-2 text-center">
              <p className="text-xs text-rose-700 font-bold">{sessionError}</p>
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="w-full h-11 rounded-2xl font-bold text-xs cursor-pointer"
              >
                Zavřít
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Button
                onClick={handleClaimReward}
                disabled={isClaimed || (!isGuest && !videoToken)}
                className="w-full min-h-12 h-auto py-2.5 px-4 bg-[#B9D8FC] hover:bg-[#A3CCFA] text-[#0F2942] font-black text-sm sm:text-base rounded-2xl border border-blue-200/80 shadow-sm transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer whitespace-normal text-center"
              >
                <span>Vyzvednout +{rewardAmount} žolíků a pokračovat</span>
                <ArrowRight className="w-5 h-5 ml-1.5" />
              </Button>

              {isGuest && (
                <div className="pt-2 text-center border-t border-gray-100">
                  <p className="text-xs text-gray-500 mb-2 font-medium">
                    Chceš mít 10 žolíků denně a ukládat si postup?
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                      openAuthModal();
                    }}
                    className="w-full text-xs font-bold border-gray-200 hover:bg-gray-50 text-[#0F2942] rounded-xl cursor-pointer"
                  >
                    <TeamBlueIcon size={15} className="mr-1.5" />
                    Zaregistrovat se zdarma
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
