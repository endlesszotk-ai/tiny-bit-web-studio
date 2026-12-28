# Paperbit Thai Pixel — provenance

## Prototype source

The initial WOFF2 study is derived from Noto Looped Thai Regular, distributed as part of the Noto project.

- Upstream: https://github.com/notofonts/thai
- Source font family: Noto Looped Thai
- Copyright: Google Inc. / Google LLC
- License: SIL Open Font License 1.1
- Modified family name: Paperbit Thai Pixel
- Transformation: glyphs were rasterized to a 16-pixel em grid and rebuilt from crisp pixel blocks.

## License conditions

The OFL permits use, modification, embedding, and redistribution, including commercial use, provided the font software remains under OFL 1.1 and reserved font names are not used for modified versions. The font must not be sold by itself. Review the upstream OFL text and package the full license with any distributed font binary.

License reference: https://openfontlicense.org/

## Important limitations

- This is a derivative study, not a wholly original Thai typeface.
- The generated WOFF2 is a prototype and has not passed browser-based Thai shaping QA.
- The prototype currently focuses on Thai glyphs; Latin text and Arabic numerals should use the existing Latin pixel face or readable fallback.
- Do not use it for long paragraphs or form controls.
- Do not wire it into production until Chromium desktop and Android tests confirm vowel and tone-mark placement.

## Prototype package

The WOFF2 prototype is committed at `web/src/app/fonts/PaperbitThaiPixel-Regular-v1.1-spacing.woff2` and loaded only in the Font Foundry sandbox via `next/font/local`. It is not applied globally or used for long-form content. Browser shaping QA remains required.
