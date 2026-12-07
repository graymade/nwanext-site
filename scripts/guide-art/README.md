# Guide art (cut paper)

Category illustrations for guide bands, in media/guides/<name>.png (600px square, transparent, same visual weight).
Illustrations only: never a real place, landmark, storefront, logo or person.

1. In an empty folder: `codex exec --skip-git-repo-check --sandbox workspace-write "$(cat style-prompt.txt with the Subject filled in)"` writes out.png.
2. `python3 -I scripts/guide-art/make.py out.png media/guides/<name>.png` keys out the paper background and scales it to the shared weight.
3. Check it on a band tint next to two existing pieces. Anything the background colour could swallow (glass, cream, white) needs white paper with a thin ink outline.
4. `npm run build` makes the 240 and 480 WebP copies (scripts/images.mjs).
