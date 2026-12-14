import { ImageResponse } from 'next/og';

export const alt = 'JEE Main 2027 Practice — Chapter Tests & PYQ Papers';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          color: '#0f172a',
          fontFamily: 'sans-serif',
          padding: '64px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 28, color: '#0284c7', fontWeight: 700, letterSpacing: '0.08em' }}>
          JEE MAIN 2027
        </div>
        <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.1, marginTop: 18 }}>
          Chapter Tests & PYQ Papers
        </div>
        <div style={{ fontSize: 28, color: '#475569', marginTop: 22 }}>
          Physics · Chemistry · Mathematics — with mistake notebook
        </div>
        <div style={{ fontSize: 22, color: '#0284c7', marginTop: 28 }}>
          jee-practice.jee2027.workers.dev
        </div>
      </div>
    ),
    { ...size },
  );
}
