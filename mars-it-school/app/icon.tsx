import { ImageResponse } from 'next/og';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
      width: '100%', height: '100%', borderRadius: 7, background: '#ffc300',
      color: '#172440', fontSize: 22, fontWeight: 700 }}>M</div>,
    size,
  );
}
