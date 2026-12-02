import type { Metadata, Viewport } from "next";
import "./globals.css";
import Feedback from '@/components/layout/Feedback';

export const metadata: Metadata = {
  title: "Planning",
  description: "Lên lịch công việc, theo dõi mục tiêu và quản lý chi tiêu.",
  icons: {
    icon: { url: "/favicon.ico?v=calendar-mint", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
    apple: { url: "/planning-mark.png?v=calendar-mint", sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = { themeColor: '#080d16' };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- The root App Router layout loads this font on every page. */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
      </head>
      <body>
        {children}
        <Feedback />
      </body>
    </html>
  );
}
