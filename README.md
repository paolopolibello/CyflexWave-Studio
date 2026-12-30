# CyflexWave Studio

Simulatore fisico 3D WebGL2 & generatore Xilog (`.XXL` / `.PGM`) calibrato per **SCM Cyflex F900** (lama integrata macro `LONG` / `T=182`, `def.tlg T=82`, Ø120 × 3.2 mm + forature 5 facce `F=1..5`).

**Demo Web Online:** https://paolopolibello.github.io/CyflexWave-Studio/

## Funzionalità principali
- **Visualizzatore 3D WebGL2 interattivo** con taglio progressivo reale da pannello nuovo piano e animazione lineare continua della lama / punta.
- **Lavorazioni lama `LONG` / `T=182`:** onde parametriche, rotazione `-90°..+90°`, editor curva 2D interattivo, pannelli dogati, kerf bending e sedi LED, controllo anticollisione pinza (`Y >= 125 mm`), export anti-specchio (`norm`/`mirror_x`/`mirror_y`/`mirror_xy`) e download `.ZIP` offline per Xilog Plus.
- **Ritratti Halftone da foto:** proporzioni reali 1:1, spostamento/zoom sul pannello, maschera fori 1024×1024, calcolo ponte minimo anti-rottura e **Test Piano LED Retroilluminato / Fori Neri su Legno Chiaro**.
- **Forature 5 facce (`F=1..5`) & Area di lavoro reale:** visualizzazione pianetti `80 mm`, battute `X=0/Y=0`, limite corsa `Y = 923 mm` e zona pinza `153 × 64 mm`.
- **Unità `mm` / `cm`** commutabili in tempo reale.

## Uso in locale con compilazione `.PGM` (Windows + Xilog Plus)
1. Avvia `AVVIA_CYFLEX_WAVE.bat` su un PC Windows con `Python 3` e `Xilog Plus` (`C:\Scm Group\Xilog Plus\Bin\WinXiso.exe`).
2. Clicca **Esporta .PGM + .XXL** per generare automaticamente i file in `export/` (suddivisi sotto il limite `64 KB` di Xilog se necessario).
