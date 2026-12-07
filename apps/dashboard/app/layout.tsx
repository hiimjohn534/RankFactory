import "./globals.css";
export const metadata = {
  title: "RankFactory · Local studio",
  description: "Research, build and review independent resource websites.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
