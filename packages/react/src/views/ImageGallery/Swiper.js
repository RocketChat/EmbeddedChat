import React, { useEffect, useRef } from 'react';
/* eslint-disable import/no-unresolved */
import { register } from 'swiper/element/bundle';

export function Swiper(props) {
  const swiperRef = useRef(null);
  const { children, initialSlide, ...rest } = props;

  useEffect(() => {
    register();
    const el = swiperRef.current;
    if (!el) {
      return undefined;
    }

    const params = {
      ...rest,
      ...(typeof initialSlide === 'number' && initialSlide >= 0
        ? { initialSlide }
        : {}),
    };

    Object.assign(el, params);
    el.initialize();
    return () => {
      el.swiper?.destroy?.(true, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const swiperInstance = swiperRef.current?.swiper;
    if (!swiperInstance) {
      return;
    }
    swiperInstance.update();
  }, [children]);

  useEffect(() => {
    const swiperInstance = swiperRef.current?.swiper;
    if (!swiperInstance) {
      return;
    }
    if (typeof initialSlide === 'number' && initialSlide >= 0) {
      swiperInstance.slideTo(initialSlide, 0, false);
    }
  }, [initialSlide]);

  return (
    <swiper-container init="false" ref={swiperRef}>
      {children}
    </swiper-container>
  );
}
export function SwiperSlide(props) {
  const { children, ...rest } = props;

  return <swiper-slide {...rest}>{children}</swiper-slide>;
}
