import React, { useEffect, useRef } from 'react';

type GlassSpotlightElement = 'div' | 'button' | 'nav' | 'section';

interface GlassSpotlightBaseProps<T extends GlassSpotlightElement = 'div'> {
  as?: T;
  liteMode?: boolean;
  disabledRim?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export type GlassSpotlightCardProps<T extends GlassSpotlightElement = 'div'> =
  GlassSpotlightBaseProps<T> &
    Omit<React.ComponentPropsWithoutRef<T>, keyof GlassSpotlightBaseProps<T>>;

export function GlassSpotlightCard<T extends GlassSpotlightElement = 'div'>({
  as,
  liteMode = false,
  disabledRim = false,
  className = '',
  children,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  ...rest
}: GlassSpotlightCardProps<T>) {
  const Tag = (as ?? 'div') as React.ElementType;
  const hostRef = useRef<HTMLElement | null>(null);
  const touchFadeTimerRef = useRef<number | null>(null);

  const rimEnabled = !liteMode && !disabledRim;

  useEffect(() => {
    return () => {
      if (touchFadeTimerRef.current !== null) {
        window.clearTimeout(touchFadeTimerRef.current);
      }
    };
  }, []);

  const updateRimCoordinates = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--rim-x', `${clientX - rect.left}px`);
    el.style.setProperty('--rim-y', `${clientY - rect.top}px`);
    el.setAttribute('data-rim-active', 'true');
  };

  const clearRimDelayed = (el: HTMLElement, delayMs: number) => {
    if (touchFadeTimerRef.current !== null) {
      window.clearTimeout(touchFadeTimerRef.current);
    }
    if (delayMs <= 0) {
      el.removeAttribute('data-rim-active');
      return;
    }
    touchFadeTimerRef.current = window.setTimeout(() => {
      el.removeAttribute('data-rim-active');
      touchFadeTimerRef.current = null;
    }, delayMs);
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (rimEnabled && e.pointerType !== 'touch') {
      if (touchFadeTimerRef.current !== null) {
        window.clearTimeout(touchFadeTimerRef.current);
        touchFadeTimerRef.current = null;
      }
      updateRimCoordinates(e.currentTarget, e.clientX, e.clientY);
    }
    (onPointerEnter as React.PointerEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (rimEnabled && e.pointerType !== 'touch') {
      updateRimCoordinates(e.currentTarget, e.clientX, e.clientY);
    }
    (onPointerMove as React.PointerEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    if (rimEnabled && e.pointerType !== 'touch') {
      clearRimDelayed(e.currentTarget, 0);
    }
    (onPointerLeave as React.PointerEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (rimEnabled && e.touches.length > 0) {
      if (touchFadeTimerRef.current !== null) {
        window.clearTimeout(touchFadeTimerRef.current);
        touchFadeTimerRef.current = null;
      }
      const touch = e.touches[0];
      updateRimCoordinates(e.currentTarget, touch.clientX, touch.clientY);
    }
    (onTouchStart as React.TouchEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (rimEnabled && e.touches.length > 0) {
      const touch = e.touches[0];
      updateRimCoordinates(e.currentTarget, touch.clientX, touch.clientY);
    }
    (onTouchMove as React.TouchEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (rimEnabled) {
      clearRimDelayed(e.currentTarget, 220);
    }
    (onTouchEnd as React.TouchEventHandler<HTMLElement> | undefined)?.(e);
  };

  const handleTouchCancel = (e: React.TouchEvent<HTMLElement>) => {
    if (rimEnabled) {
      clearRimDelayed(e.currentTarget, 120);
    }
    (onTouchCancel as React.TouchEventHandler<HTMLElement> | undefined)?.(e);
  };

  return (
    <Tag
      ref={hostRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className={`kagoj-rim-card ${className}`.trim()}
      {...rest}
    >
      {rimEnabled && (
        <>
          <span aria-hidden="true" className="kagoj-rim-tint" />
          <span aria-hidden="true" className="kagoj-rim-glow" />
        </>
      )}
      {children}
    </Tag>
  );
}
