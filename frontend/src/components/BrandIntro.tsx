import { useEffect, useState } from 'react';
import { Loading } from './ui.tsx';

export function BrandIntro({ persistent = false, inline = false }: { persistent?: boolean; inline?: boolean }) {
  const [visible, setVisible] = useState(
    () => persistent || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (!visible || persistent) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dismiss = () => setVisible(false);
    const handleMotionChange = () => {
      if (motionPreference.matches) dismiss();
    };
    const timeout = window.setTimeout(dismiss, 1400);

    window.addEventListener('pointerdown', dismiss, { capture: true, passive: true });
    window.addEventListener('keydown', dismiss, true);
    motionPreference.addEventListener('change', handleMotionChange);
    handleMotionChange();

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', dismiss, true);
      motionPreference.removeEventListener('change', handleMotionChange);
    };
  }, [visible, persistent]);

  if (!visible) return null;

  return (
    <div
      className={`brand-intro${persistent ? ' brand-intro-persistent' : ''}${inline ? ' brand-intro-inline' : ''}`}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.animationName === 'brand-intro-fade') {
          setVisible(false);
        }
      }}
    >
      <Loading fullscreen={!inline} inline={inline} />
    </div>
  );
}
