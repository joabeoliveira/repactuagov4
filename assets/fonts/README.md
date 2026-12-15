# Fontes embutidas no relatório PDF

- `DejaVuSans.ttf` e `DejaVuSans-Bold.ttf` — DejaVu Fonts (derivadas de Bitstream Vera).
- Licença: Bitstream Vera / DejaVu (livre para redistribuição e incorporação; texto completo em `LICENSE-DejaVu.txt`).
- Origem no host de build: `/usr/share/fonts/truetype/dejavu/` (pacote Debian `fonts-dejavu-core`).

Os arquivos são incorporados como `FontFile2` (CIDFontType2 / Identity-H) no PDF gerado por `src/server/pdf-report.ts`.
