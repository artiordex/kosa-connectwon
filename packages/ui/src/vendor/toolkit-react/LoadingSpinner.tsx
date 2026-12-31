// Generated from Toolkit packages/react-ts/src/primitives/LoadingSpinner.tsx sha256=053e6ad9b3b5685f048450cb48145f1303b5c22ce7284b8e2d2903eb10274e4b
/*
파일명: LoadingSpinner.tsx
경로: packages/react-ts/src/primitives/LoadingSpinner.tsx
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
import React from 'react';
import { type LoadingSpinnerProps } from './ui-types.js';

// 로딩 스피너 컴포넌트
export function LoadingSpinner({
  size = 'medium',
  color = 'blue',
  className = '',
}: LoadingSpinnerProps) {
  const sizeClasses = {
    small: 'h-4 w-4',
    medium: 'h-8 w-8',
    large: 'h-12 w-12',
  };
  const colorClasses = {
    blue: 'border-blue-600',
    gray: 'border-gray-600',
    white: 'border-white',
  };
  const sizeClass =
    typeof size === 'number'
      ? `h-[${size}px] w-[${size}px]`
      : sizeClasses[size as keyof typeof sizeClasses] || sizeClasses['medium'];
  const colorClass = colorClasses[color as keyof typeof colorClasses] || `border-t-[${color}]`;

  return (
    <div
      className={`inline-block animate-spin rounded-full border-b-2 ${sizeClass} ${colorClass} ${className}`}
    />
  );
}
