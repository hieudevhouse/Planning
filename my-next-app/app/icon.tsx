import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%',
      background: '#65f0cd', borderRadius: 14, color: '#061c1b', fontSize: 44, fontWeight: 700,
    }}>P</div>,
    size,
  );
}
