# Model Mondays S3 E15: social kit

A promo kit for [Building Microsoft Foundry Agents Within VS Code](https://www.youtube.com/watch?v=Qxq-vB44nUk),
the Season 3 finale, in the `model-mondays` theme. Three silent posts, each in landscape (1920×1080) and
vertical (1080×1920), with LinkedIn, X/Bluesky and alt-text captions.

| Post | Shows | Built from |
| --- | --- | --- |
| `01-replay` | Title, replay link, host and guest photos | `episode.yaml`, `people/` |
| `02-quote` | Transcript lines typed in the editor, then a pull-quote card | `transcript.md` lines 1159–1177 (checked word for word) |
| `03-learn` | Chapter list typed in the editor, then four takeaways | `episode.yaml` chapters and takeaways |

Render it from the repo root:

```bash
node skills/social-video-posts/engine/cli.mjs render --project examples/social-video-posts/model-mondays/s3-e15/social
```

Open `social/output/index.html` for the videos, captions and checks.

## Files

| File | What it is |
| --- | --- |
| `episode.yaml` | **Proposed per-episode format** (`model-mondays-episode/v1`): metadata, people, links, assets, chapters, curated takeaways, quotes and clips, and social settings. Everything the kit needs, in one place |
| `transcript.md` | Copied from `nitya/model-mondays-hub` (`data/transcripts/s3-e15-2026-04-21.md`) |
| `people/` | Speaker photos: Junjie Li and Filisha Shah from their Reactor speaker images; Carlotta Castelluccio cropped from `microsoft/model-mondays` `docs/assets/people/S2-Carlotta.png` |
| `social/` | Config, posts and captions for the skill |

## Notes

- The hub lists different speakers for this episode than the recording (Korey Stegared-Pace, Srikumar
  Nair and Jeff Boudier). `episode.yaml` uses the people introduced in the recording: Carlotta
  Castelluccio (host), Junjie Li and Filisha Shah. The hub's avatar for Carlotta is a GitHub default
  image, so her photo came from the main repo instead.
- The transcript is auto-generated and names "Felicia Sha" and "John Gili"; the posts use the speakers'
  real names.
- The quote card's cleaned text (fillers removed, `…` for cuts) is curated; only the typed transcript
  lines are checked automatically today.
- These posts reuse the code-editor layout. A dedicated episode layout, `yaml:`/`tx:` references and
  `init --kit model-mondays --episode <id>` are planned for the kit build.
