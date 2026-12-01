import { useId } from 'react';

/**
 * La marca de TrophyCase: el mismo dibujo que el icono de la app (está en
 * public/icons/icon.svg), para que lo que ves dentro y lo que tienes en la
 * pantalla de inicio del móvil sean lo mismo.
 */
export function Logo({ className, size = 30 }: { className?: string; size?: number }) {
  // Un id por logo: si dos compartieran el del degradado y el primero
  // estuviera oculto (la barra lateral en el móvil), el segundo se quedaría
  // sin color.
  const fondo = `logo-${useId().replace(/:/g, '')}`;
  return (
    <svg className={className} viewBox="0 0 100 100" width={size} height={size} aria-hidden focusable="false">
      <defs>
        <linearGradient id={fondo} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6e6bf8" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#${fondo})`} />
      <g fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round">
        <path d="M34 31.5H29.8C26.9 31.5 25 33.4 25 36.3C25 41.6 28.9 45.4 34.6 45.9" />
        <path d="M66 31.5H70.2C73.1 31.5 75 33.4 75 36.3C75 41.6 71.1 45.4 65.4 45.9" />
      </g>
      <path
        d="M35.5 25H64.5C65.9 25 67 26.1 67 27.5V41C67 51 59.5 58.5 50 58.5S33 51 33 41V27.5C33 26.1 34.1 25 35.5 25Z"
        fill="#fff"
      />
      <path d="M47.6 57.5H52.4L53 66H47Z" fill="#fff" />
      <rect x="37" y="66" width="26" height="8" rx="4" fill="#fff" />
      <path d="M50 32.5L51.9 38.6L58 40.5L51.9 42.4L50 48.5L48.1 42.4L42 40.5L48.1 38.6Z" fill="#5855ea" />
    </svg>
  );
}
