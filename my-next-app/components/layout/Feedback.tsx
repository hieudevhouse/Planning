'use client';

import { Toaster } from 'react-hot-toast';

export default function Feedback() {
  return <Toaster position="top-right" toastOptions={{
    style: { background: 'var(--raised)', color: 'var(--foreground)', border: '1px solid var(--line)' },
    success: { duration: 2200, iconTheme: { primary: 'var(--success)', secondary: 'var(--background)' } },
    error: { iconTheme: { primary: 'var(--danger)', secondary: 'var(--background)' } },
  }} />;
}
