import './globals.css'
import { Providers } from './providers'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'

export const metadata = {
  metadataBase: new URL(BASE_URL),
  title: 'Gusto Restaurant — Ulaanbaatar',
  description: 'An Italian-leaning restaurant group in Ulaanbaatar — three branches, six languages. Your choice will be delicious.',
  openGraph: {
    title: 'Gusto Restaurant — Ulaanbaatar',
    description: 'Three branches, six languages. Your choice will be delicious.',
    type: 'website',
  },
}

export default function RootLayout({ children }) {
  return (
    <html lang="mn" data-locale="mn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Inter:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@500;700&family=Noto+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@500;700&family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@500;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: 'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);' }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
