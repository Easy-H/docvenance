# PDF, audio, video

A paragraph containing only a link to a file lets readers read, listen or watch right there. On GitHub it shows as an ordinary link.

```markdown
[1920 survey report](sources/report.pdf#page=12)

[Oral recording](sources/interview.mp3)

[Batting stance](videos/swing.mp4)
```

| What to show | Files |
| --- | --- |
| PDF | `.pdf` |
| Audio | `.mp3`, `.m4a`, `.ogg`, `.opus`, `.wav`, `.flac` |
| Video | `.mp4`, `.m4v`, `.webm` |

- The link text becomes the caption. As these are material rather than figures, no number such as "Figure 1" is added. To refer to one, link it like `[report](#1920-survey-report)`, or write `{#name}` at the end and use `[@name]`. The cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- A PDF shows one page at a time; move with "Previous" and "Next". Adding `#page=12` to the address starts at page 12. To select or find text, use "Open PDF". Password-protected PDFs are not shown.
- Audio and video are downloaded in full only after you press play. Formats the browser can't read won't play, so `.mp3` for audio and `.mp4` made with H.264 for video are safe. On iPhones the first frame of a video is not visible before playing.
- On paper, a PDF prints the page first shown; audio and video print only the file name.
- The library (PDF.js) is loaded from a CDN (jsDelivr) only on pages with PDFs. If it fails to load, the static image made at build time remains. Audio and video use no library.

## File size

GitHub does not accept files over 100MB, and a GitHub Pages site is limited to 1GB. When an [edition](../citation/archive.en.md) is released, files are archived with it and the site grows by that much. PDFs and images grow only when they change, but video, audio and 3D models grow with every edition. Expanding a file over 50MB is reported in the build log. It is better to put long videos elsewhere and write an ordinary link.

Files in Git LFS are not accepted. They stay links and are reported in the build log.

---

[← Feature list](../README.en.md#documents)
