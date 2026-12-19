import './globals.css';
import { Analytics } from '@vercel/analytics/next';

export const metadata = {
  title: 'STRIKEZONE 3D — Next-Gen Tactical FPS',
  description: 'Next-generation 3D browser FPS powered by Three.js, GLSL shaders, and Team Deathmatch AI.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
