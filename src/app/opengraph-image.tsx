import { ImageResponse } from 'next/og';

import { siteName, tagline } from '@/lib/seo';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = `${siteName}: ${tagline}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: '#0a0e16',
          backgroundImage: 'radial-gradient(80% 60% at 50% 0%, #16233d 0%, #0a0e16 70%)',
          color: '#eef2fa',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 26, color: '#7a8699', letterSpacing: 4 }}>
          EXPO UPDATES PROTOCOL V1
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 82, fontWeight: 700, letterSpacing: -2 }}>
            {siteName}
          </div>
          <div style={{ display: 'flex', marginTop: 24, fontSize: 34, color: '#aeb9cc', maxWidth: 920 }}>
            {tagline}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', fontSize: 28, color: '#7a8699' }}>
          <span>Made by the</span>
          <span style={{ marginLeft: 12, color: '#eef2fa', fontWeight: 700 }}>xprem</span>
          <span
            style={{
              width: 12,
              height: 12,
              marginLeft: 5,
              marginTop: 12,
              borderRadius: 999,
              background: '#4e97f2',
            }}
          />
          <span style={{ marginLeft: 12 }}>team</span>
        </div>
      </div>
    ),
    size
  );
}
