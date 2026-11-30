# my-skills
Repository of reusable AI skills for use in software and content development

## Skills

| Skill | What it does |
| --- | --- |
| [social-video-posts](skills/social-video-posts/README.md) | Turns a repo's notebooks (and other saved files) into themed MP4 social posts, landscape and vertical, with captions, alt text and a review page. Uses only saved outputs; never calls a model. |

## Install a skill

- **For you, in every repo:** symlink (or copy) the skill folder into `~/.copilot/skills/`, for example
  `ln -s "$PWD/skills/social-video-posts" ~/.copilot/skills/social-video-posts`.
- **For one repo:** copy the folder into that repo's `.github/skills/`.

Each skill's README lists its prerequisites, setup and usage. Generated copy defaults to American English;
for example, set `"language": "en-GB"` in `social/social.config.json` to override it for social-video-posts.

## Dev container

Open the repo in a Codespace or VS Code dev container to get Node.js (LTS), Python 3, ffmpeg, and
the social-video-posts engine's npm packages, Playwright Chromium and fonts, installed by
[`.devcontainer/post-create.sh`](.devcontainer/post-create.sh). Then check with
`node skills/social-video-posts/engine/cli.mjs doctor`.
