import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "EditNova — Universal AI Video Editor",
  description: "Edit long-form YouTube videos, Shorts, memes, and audio with AI.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, backgroundColor: "#080b12", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}

