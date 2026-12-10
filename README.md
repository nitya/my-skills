# my-skills
Repository of reusable AI skills for use in software and content development

## Skills

| Skill | What it does |
| --- | --- |
| [social-video-posts](skills/social-video-posts/README.md) | Turns a repo's notebooks (and other saved files) into themed MP4 social posts, landscape and vertical, with captions, alt text and a review page. Uses only saved outputs; never calls a model. |

## Get started

The easiest way to use these skills is a **GitHub Codespace** on this repo: it installs everything for
you, in your browser.

1. Select **Code** → **Codespaces** → **…** → **New with options**, choose a **4-core** machine, and
   create the Codespace.
2. Follow the [social-video-posts tutorial](skills/social-video-posts/TUTORIAL.md).
3. To use your own content, clone the repo into [`workspace/`](workspace/), which Git ignores.

Runnable examples are in [`examples/`](examples/).

## Install a skill on your own machine

For developers who'd rather run locally:

- **For you, in every repo:** symlink the skill folder into `~/.copilot/skills/`, for example
  `ln -s "$PWD/skills/social-video-posts" ~/.copilot/skills/social-video-posts`.
- **For one repo:** copy the folder into that repo's `.github/skills/`.

Each skill's README lists its prerequisites and setup.

## Dev container

The Codespace and VS Code dev container provide Node.js (LTS), Python 3 and ffmpeg.
[`.devcontainer/post-create.sh`](.devcontainer/post-create.sh) also installs the social-video-posts
engine's packages, Chromium and fonts, and registers the skills with Copilot in `~/.copilot/skills/`.
Check the setup with `node skills/social-video-posts/engine/cli.mjs doctor`.
