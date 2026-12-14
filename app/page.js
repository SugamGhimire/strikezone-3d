'use client';
import dynamic from 'next/dynamic';

const GameClient = dynamic(() => import('../components/GameClient.jsx'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#060911', color: '#38bdf8', fontWeight: 800, letterSpacing: 2 }}>
      INITIALIZING STRIKEZONE 3D ENGINE...
    </div>
  ),
});

export default function HomePage() {
  return <GameClient autoStart={false} />;
}
